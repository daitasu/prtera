import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { PrStatus, PullRequest, Reason } from './pull-request.ts';

// 最新 50 件より前のコメントにしかないメンションは拾えない。
const QUERY = `
query($requested: String!, $reviewed: String!, $mentioned: String!) {
  viewer { login }
  requested: search(query: $requested, type: ISSUE, first: 100) { issueCount nodes { ...Summary } }
  reviewed: search(query: $reviewed, type: ISSUE, first: 100) { issueCount nodes { ...Summary } }
  mentioned: search(query: $mentioned, type: ISSUE, first: 50) { issueCount nodes { ...Summary ...Conversation } }
}
fragment Summary on PullRequest {
  number title url isDraft reviewDecision updatedAt author { login __typename } repository { name }
}
fragment Conversation on PullRequest {
  body
  comments(last: 50) { nodes { ...Remark } }
  reviews(last: 30) { nodes { ...Remark comments(first: 30) { nodes { ...Remark } } } }
}
fragment Remark on Comment { body author { login __typename } }
`;

type Nodes<T> = { nodes: T[] };
type SearchResult<T> = Nodes<T> & { issueCount: number };
type Remark = { body: string; author: { login: string; __typename: string } | null };

export type SummaryNode = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  reviewDecision: 'REVIEW_REQUIRED' | 'CHANGES_REQUESTED' | 'APPROVED' | null;
  updatedAt: string;
  author: Remark['author'];
  repository: { name: string };
};

export type MentionedNode = SummaryNode &
  Remark & { comments: Nodes<Remark>; reviews: Nodes<Remark & { comments: Nodes<Remark> }> };

export type InboxResponse = {
  viewer: { login: string };
  requested: SearchResult<SummaryNode>;
  reviewed: SearchResult<SummaryNode>;
  mentioned: SearchResult<MentionedNode>;
};

export type Inbox = { pullRequests: PullRequest[]; truncated: boolean };

const DECISION_STATUS = {
  REVIEW_REQUIRED: 'review_required',
  CHANGES_REQUESTED: 'changes_requested',
  APPROVED: 'approved',
} satisfies Record<NonNullable<SummaryNode['reviewDecision']>, PrStatus>;

const toPullRequest = (node: SummaryNode, reason: Reason): PullRequest => {
  const reviewStatus = node.reviewDecision ? DECISION_STATUS[node.reviewDecision] : 'no_decision';
  return {
    url: node.url,
    repo: node.repository.name,
    number: node.number,
    title: node.title,
    author: node.author ? node.author.login : 'ghost',
    status: node.isDraft ? 'draft' : reviewStatus,
    reasons: [reason],
    updatedAt: node.updatedAt,
  };
};

const isMentionedByPerson = (node: MentionedNode, viewer: string): boolean => {
  const mention = new RegExp(`@${viewer}(?![\\w-])`, 'i');
  const remarks = [node, ...node.comments.nodes, ...node.reviews.nodes.flatMap((review) => [review, ...review.comments.nodes])];
  return remarks.some(
    ({ body, author }) => mention.test(body) && author?.login !== viewer && author?.__typename !== 'Bot',
  );
};

export const parseInbox = ({ viewer, requested, reviewed, mentioned }: InboxResponse): Inbox => {
  const byUrl = new Map<string, PullRequest>();
  const collect = (reason: Reason, nodes: SummaryNode[]) => {
    for (const node of nodes) {
      const known = byUrl.get(node.url);
      byUrl.set(node.url, known ? { ...known, reasons: [...known.reasons, reason] } : toPullRequest(node, reason));
    }
  };

  collect('requested', requested.nodes);
  // reviewed-by は未送信の下書きにも一致する。依頼が残っていれば（下書き、再依頼）まだ自分の番として扱う。
  collect('reviewed', reviewed.nodes.filter((node) => !byUrl.has(node.url)));
  // mentions: 検索は bot や自分のコメントも拾うので、本文を見て人からのものだけ残す。
  collect('mentioned', mentioned.nodes.filter((node) => isMentionedByPerson(node, viewer.login)));

  return {
    pullRequests: [...byUrl.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    truncated: [requested, reviewed, mentioned].some(({ issueCount, nodes }) => issueCount > nodes.length),
  };
};

// gh の失敗理由は、例外の message ではなく stderr に入る。
export const errorMessage = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);
  return 'stderr' in error && error.stderr ? String(error.stderr).trim() : error.message;
};

export const fetchInbox = async (org?: string): Promise<Inbox> => {
  const scope = `${org ? `org:${org} ` : ''}is:pr is:open archived:false`;
  const { stdout } = await promisify(execFile)(
    'gh',
    [
      'api', 'graphql',
      '-f', `query=${QUERY}`,
      '-f', `requested=${scope} review-requested:@me`,
      // レビューを出すと review-requested から外れるので、reviewed-by で拾う。
      '-f', `reviewed=${scope} reviewed-by:@me -author:@me`,
      '-f', `mentioned=${scope} mentions:@me`,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const { data }: { data: InboxResponse } = JSON.parse(stdout);
  return parseInbox(data);
};
