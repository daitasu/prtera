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
  review_required: { label: '要レビュー', color: 'yellow' },
  changes_requested: { label: '変更要求', color: 'red' },
  approved: { label: '承認済み', color: 'green' },
  no_decision: { label: '判定なし', color: 'white' },
  draft: { label: 'ドラフト', color: 'gray' },
} satisfies Record<PrStatus, Appearance>;

export const REASON = {
  requested: { label: 'レビュー待ち', color: 'cyan' },
  reviewed: { label: 'レビュー済み', color: 'gray' },
  mentioned: { label: 'メンション', color: 'magenta' },
} satisfies Record<Reason, Appearance>;
