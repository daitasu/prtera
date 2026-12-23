import { PR_STATUSES, type PrStatus, type PullRequest } from './pull-request.ts';

export type ListState = {
  mode: 'list' | 'search';
  author: string;
  status: PrStatus | 'all';
  cursor: number;
};

export type ListAction =
  | { type: 'move'; by: 1 | -1; count: number }
  | { type: 'startSearch' }
  | { type: 'typeAuthor'; text: string }
  | { type: 'eraseAuthor' }
  | { type: 'keepSearch' }
  | { type: 'clearSearch' }
  | { type: 'cycleStatus' };

export const initialListState: ListState = { mode: 'list', author: '', status: 'all', cursor: 0 };

const STATUS_CYCLE = ['all', ...PR_STATUSES] as const;

export const listReducer = (state: ListState, action: ListAction): ListState => {
  switch (action.type) {
    case 'move':
      return { ...state, cursor: Math.max(0, Math.min(state.cursor + action.by, action.count - 1)) };
    case 'startSearch':
      return { ...state, mode: 'search' };
    case 'typeAuthor':
      return { ...state, author: state.author + action.text, cursor: 0 };
    case 'eraseAuthor':
      return { ...state, author: state.author.slice(0, -1), cursor: 0 };
    case 'keepSearch':
      return { ...state, mode: 'list' };
    case 'clearSearch':
      return { ...state, mode: 'list', author: '', cursor: 0 };
    case 'cycleStatus':
      return { ...state, status: STATUS_CYCLE[STATUS_CYCLE.indexOf(state.status) + 1] ?? 'all', cursor: 0 };
  }
};

export const filterPullRequests = (
  pullRequests: PullRequest[],
  { author, status }: Pick<ListState, 'author' | 'status'>,
): PullRequest[] =>
  pullRequests.filter(
    (pr) => pr.author.toLowerCase().includes(author.toLowerCase()) && (status === 'all' || pr.status === status),
  );
