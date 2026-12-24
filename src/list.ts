import type { Inbox, PrList } from './github.ts';
import { PR_STATUSES, type PrStatus, type PullRequest } from './pull-request.ts';

export const TABS = ['review', 'created', 'mentioned'] as const satisfies (keyof Inbox)[];

export type ListState = {
  inbox: Inbox;
  tab: (typeof TABS)[number];
  refresh: { kind: 'idle' } | { kind: 'running' } | { kind: 'failed'; message: string };
  openError: string;
  mode: 'list' | 'search';
  author: string;
  status: PrStatus | 'all';
  cursor: number;
};

export type ListAction =
  | { type: 'nextTab' }
  | { type: 'move'; by: 1 | -1 }
  | { type: 'startSearch' }
  | { type: 'typeAuthor'; text: string }
  | { type: 'eraseAuthor' }
  | { type: 'keepSearch' }
  | { type: 'clearSearch' }
  | { type: 'cycleStatus' }
  | { type: 'startRefresh' }
  | { type: 'finishRefresh'; inbox: Inbox }
  | { type: 'failRefresh'; message: string }
  | { type: 'finishOpen'; error: string };

export const initialListState = (inbox: Inbox): ListState => ({
  inbox,
  tab: 'review',
  refresh: { kind: 'idle' },
  openError: '',
  mode: 'list',
  author: '',
  status: 'all',
  cursor: 0,
});

const STATUS_CYCLE = ['all', ...PR_STATUSES] as const;

export const currentList = ({ inbox, tab }: ListState): PrList => inbox[tab];

export const shownPullRequests = (state: ListState): PullRequest[] =>
  currentList(state).pullRequests.filter(
    (pr) =>
      pr.author.toLowerCase().includes(state.author.toLowerCase()) &&
      (state.status === 'all' || pr.status === state.status),
  );

const moveTo = (state: ListState, cursor: number): ListState => ({
  ...state,
  cursor: Math.max(0, Math.min(cursor, shownPullRequests(state).length - 1)),
});

export const listReducer = (state: ListState, action: ListAction): ListState => {
  switch (action.type) {
    case 'nextTab': {
      const tab = TABS[TABS.indexOf(state.tab) + 1] ?? TABS[0];
      // Created は作者が自分だけなので、絞り込みを持ち越すと 0 件になりやすい。
      return { ...state, tab, author: '', status: 'all', cursor: 0 };
    }
    case 'move':
      return moveTo(state, state.cursor + action.by);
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
    case 'startRefresh':
      return { ...state, refresh: { kind: 'running' } };
    case 'finishRefresh': {
      // 更新で並びが変わるので、行の位置ではなく PR で選択を引き継ぐ。
      const selectedUrl = shownPullRequests(state)[state.cursor]?.url;
      const next: ListState = { ...state, inbox: action.inbox, refresh: { kind: 'idle' } };
      const index = shownPullRequests(next).findIndex((pr) => pr.url === selectedUrl);
      return moveTo(next, index >= 0 ? index : state.cursor);
    }
    case 'failRefresh':
      return { ...state, refresh: { kind: 'failed', message: action.message } };
    case 'finishOpen':
      return { ...state, openError: action.error };
  }
};
