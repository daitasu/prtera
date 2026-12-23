import { Box, Text, useApp, useInput, useWindowSize } from 'ink';
import { useReducer } from 'react';
import { errorMessage, type Inbox } from './github.ts';
import { currentList, initialListState, listReducer, type ListState, shownPullRequests, TABS } from './list.ts';
import { type PullRequest, STATUS } from './pull-request.ts';

const TAB_LABEL = {
  review: 'Review requests',
  created: 'Created',
  mentioned: 'Mentioned',
} satisfies Record<ListState['tab'], string>;

const KEY_HELP = {
  list: 'Tab switch list  ↑↓/jk move  / filter author  s status  Enter open in browser  r refresh  q quit',
  search: 'Type to filter by author  Enter apply  Esc clear',
} satisfies Record<ListState['mode'], string>;

const refOf = (pr: PullRequest) => `${pr.repo}#${pr.number}`;

const widest = (texts: string[]) => Math.max(0, ...texts.map((text) => text.length));

const STATUS_WIDTH = widest(Object.values(STATUS).map(({ label }) => label));

const reviewedMark = (pr: PullRequest) => (pr.reviewed ? 'Reviewed' : '');

type RowProps = { pr: PullRequest; selected: boolean; widths: { mark: number; ref: number; author: number } };

const Row = ({ pr, selected, widths }: RowProps) => (
  <Box columnGap={1} overflow="hidden">
    <Box flexShrink={0}>
      <Text color="cyan">{selected ? '❯' : ' '}</Text>
    </Box>
    <Box width={STATUS_WIDTH} flexShrink={0}>
      <Text color={STATUS[pr.status].color}>{STATUS[pr.status].label}</Text>
    </Box>
    {widths.mark > 0 ? (
      <Box width={widths.mark} flexShrink={0}>
        <Text color="gray">{reviewedMark(pr)}</Text>
      </Box>
    ) : null}
    <Box width={widths.ref} flexShrink={0}>
      <Text>{refOf(pr)}</Text>
    </Box>
    <Box width={widths.author} flexShrink={0}>
      <Text>{pr.author}</Text>
    </Box>
    <Text wrap="truncate" bold={selected}>
      {pr.title}
    </Text>
  </Box>
);

type AppProps = { initialInbox: Inbox; onOpen: (url: string) => void; onRefresh: () => Promise<Inbox> };

export const App = ({ initialInbox, onOpen, onRefresh }: AppProps) => {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [state, dispatch] = useReducer(listReducer, initialInbox, initialListState);

  const { inbox, refresh } = state;
  const { pullRequests, truncated } = currentList(state);
  const shown = shownPullRequests(state);
  const selected = shown[state.cursor];

  const headerAndFooterRows = truncated ? 4 : 3;
  const capacity = Math.max(1, rows - headerAndFooterRows);
  const first = Math.max(0, Math.min(state.cursor - Math.floor(capacity / 2), shown.length - capacity));

  const widths = {
    mark: widest(pullRequests.map(reviewedMark)),
    ref: widest(pullRequests.map(refOf)),
    author: widest(pullRequests.map((pr) => pr.author)),
  };

  const move = (by: 1 | -1) => dispatch({ type: 'move', by });

  const startRefresh = () => {
    if (refresh.kind === 'running') return;
    dispatch({ type: 'startRefresh' });
    onRefresh().then(
      (latest) => dispatch({ type: 'finishRefresh', inbox: latest }),
      (error: unknown) => dispatch({ type: 'failRefresh', message: errorMessage(error) }),
    );
  };

  useInput((input, key) => {
    if (key.ctrl || key.meta) return;
    if (key.upArrow) return move(-1);
    if (key.downArrow) return move(1);

    if (state.mode === 'search') {
      if (key.return) return dispatch({ type: 'keepSearch' });
      if (key.escape) return dispatch({ type: 'clearSearch' });
      if (key.backspace || key.delete) return dispatch({ type: 'eraseAuthor' });
      // 貼り付けた文字列は末尾の改行ごと届く。
      return dispatch({ type: 'typeAuthor', text: input.trim() });
    }

    if (key.return) return selected ? onOpen(selected.url) : undefined;
    if (input === 'k') return move(-1);
    if (input === 'j') return move(1);
    if (key.tab) return dispatch({ type: 'nextTab' });
    if (input === '/') return dispatch({ type: 'startSearch' });
    if (input === 's') return dispatch({ type: 'cycleStatus' });
    if (input === 'r') return startRefresh();
    if (input === 'q') return exit();
  });

  return (
    <Box flexDirection="column">
      <Box columnGap={2} overflow="hidden">
        {TABS.map((tab) => {
          const label = `${TAB_LABEL[tab]} ${inbox[tab].pullRequests.length}`;
          return (
            <Box key={tab} flexShrink={0}>
              {tab === state.tab ? <Text bold color="cyan">[{label}]</Text> : <Text dimColor>{label}</Text>}
            </Box>
          );
        })}
      </Box>
      <Text wrap="truncate">
        Author: <Text color="cyan">{state.mode === 'search' ? `${state.author}█` : state.author || 'All'}</Text>
        {'  '}Status: <Text color="cyan">{state.status === 'all' ? 'All' : STATUS[state.status].label}</Text>
        {'  '}
        {shown.length}/{pullRequests.length}
        {refresh.kind === 'running' ? <Text color="cyan">{'  '}Refreshing…</Text> : null}
        {refresh.kind === 'failed' ? <Text color="red">{'  '}Refresh failed: {refresh.message.split('\n')[0]}</Text> : null}
      </Text>
      {selected ? (
        shown
          .slice(first, first + capacity)
          .map((pr) => <Row key={pr.url} pr={pr} selected={pr === selected} widths={widths} />)
      ) : (
        <Text color="yellow">No matching pull requests</Text>
      )}
      {truncated ? (
        <Text color="yellow" wrap="truncate">
          Search limit reached. Some pull requests are not shown.
        </Text>
      ) : null}
      <Text dimColor wrap="truncate">
        {KEY_HELP[state.mode]}
      </Text>
    </Box>
  );
};
