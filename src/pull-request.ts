export const PR_STATUSES = ['review_required', 'changes_requested', 'approved', 'no_decision', 'draft'] as const;
export type PrStatus = (typeof PR_STATUSES)[number];

export type Reason = 'requested' | 'reviewed' | 'mentioned';

export type PullRequest = {
  url: string;
  repo: string;
  number: number;
  title: string;
  author: string;
  status: PrStatus;
  reasons: readonly [Reason, ...Reason[]];
  updatedAt: string;
};

type Appearance = { label: string; color: string };

export const STATUS = {
  review_required: { label: 'Review requested', color: 'yellow' },
  changes_requested: { label: 'Changes requested', color: 'red' },
  approved: { label: 'Approved', color: 'green' },
  no_decision: { label: 'Open', color: 'white' },
  draft: { label: 'Draft', color: 'gray' },
} satisfies Record<PrStatus, Appearance>;

// レビュー依頼は status の Review requested と重なるので、行には出さない。
export const REASON = {
  reviewed: { label: 'Reviewed', color: 'gray' },
  mentioned: { label: 'Mentioned', color: 'magenta' },
} satisfies Record<Exclude<Reason, 'requested'>, Appearance>;
