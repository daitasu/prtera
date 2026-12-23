export const PR_STATUSES = ['review_required', 'changes_requested', 'approved', 'no_decision', 'draft'] as const;
export type PrStatus = (typeof PR_STATUSES)[number];

export type PullRequest = {
  url: string;
  repo: string;
  number: number;
  title: string;
  author: string;
  status: PrStatus;
  reviewed: boolean;
  createdAt: string;
  updatedAt: string;
};

export const STATUS = {
  review_required: { label: 'Review requested', color: 'yellow' },
  changes_requested: { label: 'Changes requested', color: 'red' },
  approved: { label: 'Approved', color: 'green' },
  no_decision: { label: 'Open', color: 'white' },
  draft: { label: 'Draft', color: 'gray' },
} satisfies Record<PrStatus, { label: string; color: string }>;
