import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { PrStatus, PullRequest } from './pull-request.ts';

// 最新 50 件より前のコメントにしかないメンションは拾えない。
const QUERY = `
query($requested: String!, $reviewed: String!, $created: String!, $mentioned: String!) {
  viewer { login }
  requested: search(query: $requested, type: ISSUE, first: 100) { issueCount nodes { ...Summary } }
  reviewed: search(query: $reviewed, type: ISSUE, first: 100) { issueCount nodes { ...Summary } }
  created: search(query: $created, type: ISSUE, first: 100) { issueCount nodes { ...Summary } }
  mentioned: search(query: $mentioned, type: ISSUE, first: 50) { issueCount nodes { ...Summary ...Conversation } }
}
fragment Summary on PullRequest {
  number title url isDraft reviewDecision createdAt updatedAt author { login __typename } repository { nameWithOwner }
  reviewRequests(first: 100) { nodes { requestedReviewer { __typename } } }
  latestReviews(first: 100) { nodes { author { __typename } } }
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

type Reviewer = { __typename: string } | null;

export type SummaryNode = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  reviewDecision: 'REVIEW_REQUIRED' | 'CHANGES_REQUESTED' | 'APPROVED' | null;
  createdAt: string;
  updatedAt: string;
  author: Remark['author'];
  repository: { nameWithOwner: string };
  reviewRequests: Nodes<{ requestedReviewer: Reviewer }>;
  latestReviews: Nodes<{ author: Reviewer }>;
};

export type MentionedNode = SummaryNode &
  Remark & { comments: Nodes<Remark>; reviews: Nodes<Remark & { comments: Nodes<Remark> }> };

export type InboxResponse = {
  viewer: { login: string };
  requested: SearchResult<SummaryNode>;
  reviewed: SearchResult<SummaryNode>;
  created: SearchResult<SummaryNode>;
  mentioned: SearchResult<MentionedNode>;
};

export type PrList = { pullRequests: PullRequest[]; truncated: boolean };
export type Inbox = { review: PrList; created: PrList; mentioned: PrList };

const DECISION_STATUS = {
  REVIEW_REQUIRED: 'review_required',
  CHANGES_REQUESTED: 'changes_requested',
  APPROVED: 'approved',
} satisfies Record<NonNullable<SummaryNode['reviewDecision']>, PrStatus>;

// 相手を取得できないとき（null）は、見落とさないよう人とみなす。
const isBot = (reviewer: Reviewer): boolean => reviewer?.__typename === 'Bot';

// 必須レビューのあるリポジトリでは、誰にも依頼していない PR も REVIEW_REQUIRED になる。
const toReviewStatus = ({ reviewDecision, reviewRequests, latestReviews }: SummaryNode): PrStatus => {
  const requested = reviewRequests.nodes.map(({ requestedReviewer }) => requestedReviewer);
  if (reviewDecision && (reviewDecision !== 'REVIEW_REQUIRED' || !requested.every(isBot))) {
    return DECISION_STATUS[reviewDecision];
  }
  // レビューを出すと依頼から外れるので、出した側も合わせて見る。PR の作者は latestReviews に入らない。
  const reviewers = [...requested, ...latestReviews.nodes.map(({ author }) => author)];
  return reviewers.length > 0 && reviewers.every(isBot) ? 'bot_only' : 'no_decision';
};

// 題名は誰でも自由に書ける。制御文字を残すと、端末に偽のリンク（OSC 8）などを出せてしまう。
const CONTROL_CHARACTERS = /\p{Cc}/gu;

const toPullRequest = (node: SummaryNode, reviewed: boolean): PullRequest => {
  const reviewStatus = toReviewStatus(node);
  return {
    url: node.url,
    repo: node.repository.nameWithOwner,
    number: node.number,
    title: node.title.replace(CONTROL_CHARACTERS, ''),
    author: node.author ? node.author.login : 'ghost',
    status: node.isDraft ? 'draft' : reviewStatus,
    reviewed,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  };
};

// 自分の PR に bot が付ける定型コメントは除く。本文は、リリース PR のように bot が書いて確認を頼むものがあるので残す。
const isMentioned = (node: MentionedNode, viewer: string): boolean => {
  const mention = new RegExp(`@${viewer}(?![\\w-])`, 'i');
  const calls = ({ body, author }: Remark) => mention.test(body) && author?.login !== viewer;
  const remarks = [...node.comments.nodes, ...node.reviews.nodes.flatMap((review) => [review, ...review.comments.nodes])];
  return calls(node) || remarks.some((remark) => calls(remark) && !isBot(remark.author));
};

export const parseInbox = ({ viewer, requested, reviewed, created, mentioned }: InboxResponse): Inbox => {
  // reviewed-by は未送信の下書きにも一致する。依頼が残っていれば（下書き、再依頼）まだ自分の番として扱う。
  const requestedUrls = new Set(requested.nodes.map((node) => node.url));
  const done = reviewed.nodes.filter((node) => !requestedUrls.has(node.url));
  const doneUrls = new Set(done.map((node) => node.url));

  const toList = (nodes: SummaryNode[], searches: SearchResult<SummaryNode>[]): PrList => ({
    pullRequests: nodes
      .map((node) => toPullRequest(node, doneUrls.has(node.url)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    truncated: searches.some((search) => search.issueCount > search.nodes.length),
  });

  return {
    review: toList([...requested.nodes, ...done], [requested, reviewed]),
    created: toList(created.nodes, [created]),
    mentioned: toList(mentioned.nodes.filter((node) => isMentioned(node, viewer.login)), [mentioned]),
  };
};

// gh の失敗理由は、例外の message ではなく stderr に入る。
export const errorMessage = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);
  if (error.message === 'spawn gh ENOENT') {
    return 'GitHub CLI (gh) not found. Install it from https://cli.github.com/, then run: gh auth login';
  }
  return 'stderr' in error && error.stderr ? String(error.stderr).trim() : error.message;
};

// org: は個人アカウントの名前でも絞れる。@me は gh でログイン中のアカウントを指す。
export const searchScope = (org?: string): string =>
  `${org ? `org:${org === 'me' ? '@me' : org} ` : ''}is:pr is:open archived:false`;

export const fetchInbox = async (org?: string): Promise<Inbox> => {
  const scope = searchScope(org);
  const { stdout } = await promisify(execFile)(
    'gh',
    [
      'api', 'graphql',
      '-f', `query=${QUERY}`,
      '-f', `requested=${scope} review-requested:@me`,
      // レビューを出すと review-requested から外れるので、reviewed-by で拾う。
      '-f', `reviewed=${scope} reviewed-by:@me -author:@me`,
      '-f', `created=${scope} author:@me`,
      '-f', `mentioned=${scope} mentions:@me`,
    ],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const { data }: { data: InboxResponse } = JSON.parse(stdout);
  return parseInbox(data);
};
