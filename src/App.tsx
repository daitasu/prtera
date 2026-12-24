import { Box, Text, useApp, useInput, useWindowSize } from 'ink';
import { useReducer } from 'react';
import { errorMessage, type Inbox } from './github.ts';
import { currentList, initialListState, listReducer, type ListState, shownPullRequests, TABS } from './list.ts';
import { type PullRequest, STATUS } from './pull-request.ts';
import { timeAgo } from './time-ago.ts';

const TAB_LABEL = {
  review: 'Review requests',
  created: 'Created',
  mentioned: 'Mentioned',
} satisfies Record<ListState['tab'], string>;

const TAB_COLOR = {
  review: 'cyan',
  created: 'green',
  mentioned: 'magenta',
} satisfies Record<ListState['tab'], string>;

const KEY_HELP = {
  list: 'Tab switch list  ↑↓/jk move  / filter author  s status  Enter open in browser  r refresh  q quit',
  search: 'Type to filter by author  Enter apply  Esc clear',
} satisfies Record<ListState['mode'], string>;

type Column = { header: string; text: (pr: PullRequest, now: number) => string; color?: (pr: PullRequest) => string };

const COLUMNS: Column[] = [
  { header: 'Status', text: (pr) => STATUS[pr.status].label, color: (pr) => STATUS[pr.status].color },
  { header: '', text: (pr) => (pr.reviewed ? 'Reviewed' : ''), color: () => 'gray' },
  { header: 'PR', text: (pr) => `${pr.repo}#${pr.number}` },
  { header: 'Author', text: (pr) => pr.author },
  { header: 'Created', text: (pr, now) => timeAgo(pr.createdAt, now) },
  { header: 'Updated', text: (pr, now) => timeAgo(pr.updatedAt, now) },
];

type Cell = { text: string; width: number; color?: string | undefined };
type LineProps = { cells: Cell[]; title: string; accent?: string; selected?: boolean; dimColor?: boolean };

const Line = ({ cells, title, accent = 'cyan', selected = false, dimColor = false }: LineProps) => (
  <Box columnGap={1} overflow="hidden">
    <Box flexShrink={0}>
      <Text color={accent}>{selected ? '❯' : ' '}</Text>
    </Box>
    {cells.map(({ text, width, color }, index) =>
      width > 0 ? (
        <Box key={index} width={width} flexShrink={0}>
          <Text dimColor={dimColor} {...(color ? { color } : {})}>
            {text}
          </Text>
        </Box>
      ) : null,
    )}
    <Text wrap="truncate" bold={selected} dimColor={dimColor} {...(selected ? { color: accent } : {})}>
      {title}
    </Text>
  </Box>
);

type AppProps = { initialInbox: Inbox; onOpen: (url: string) => Promise<void>; onRefresh: () => Promise<Inbox> };

export const App = ({ initialInbox, onOpen, onRefresh }: AppProps) => {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [state, dispatch] = useReducer(listReducer, initialInbox, initialListState);

  const { inbox, refresh, openError } = state;
  const { pullRequests, truncated } = currentList(state);
  const shown = shownPullRequests(state);
  const selected = shown[state.cursor];

  const headerAndFooterRows = truncated ? 5 : 4;
  const capacity = Math.max(1, rows - headerAndFooterRows);
  const first = Math.max(0, Math.min(state.cursor - Math.floor(capacity / 2), shown.length - capacity));

  const now = Date.now();
  const columns = COLUMNS.map((column) => ({
    ...column,
    width: Math.max(column.header.length, ...pullRequests.map((pr) => column.text(pr, now).length)),
  }));

  const move = (by: 1 | -1) => dispatch({ type: 'move', by });

  const startRefresh = () => {
    if (refresh.kind === 'running') return;
    dispatch({ type: 'startRefresh' });
    onRefresh().then(
      (latest) => dispatch({ type: 'finishRefresh', inbox: latest }),
      (error: unknown) => dispatch({ type: 'failRefresh', message: errorMessage(error) }),
    );
  };

  const open = (url: string) => {
    onOpen(url).then(
      () => dispatch({ type: 'finishOpen', error: '' }),
      (error: unknown) => dispatch({ type: 'finishOpen', error: errorMessage(error) }),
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

    if (key.return) return selected ? open(selected.url) : undefined;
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
              {/* 色の出ない端末でも選択中が分かるよう、括弧は残す。 */}
              {tab === state.tab ? (
                <Text bold color="black" backgroundColor={TAB_COLOR[tab]}>[{label}]</Text>
              ) : (
                <Text color={TAB_COLOR[tab]}>{label}</Text>
              )}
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
        {openError ? <Text color="red">{'  '}Open failed: {openError.split('\n')[0]}</Text> : null}
      </Text>
      {selected ? (
        <>
          <Line cells={columns.map(({ header, width }) => ({ text: header, width }))} title="Title" dimColor />
          {shown.slice(first, first + capacity).map((pr) => (
            <Line
              key={pr.url}
              cells={columns.map(({ text, width, color }) => ({ text: text(pr, now), width, color: color?.(pr) }))}
              title={pr.title}
              accent={TAB_COLOR[state.tab]}
              selected={pr === selected}
            />
          ))}
        </>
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
