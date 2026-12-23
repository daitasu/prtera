import { Box, Text, useApp, useInput, useWindowSize } from 'ink';
import { useReducer } from 'react';
import { errorMessage, type Inbox } from './github.ts';
import { initialListState, listReducer, type ListState, shownPullRequests } from './list.ts';
import { type PullRequest, REASON, STATUS } from './pull-request.ts';

const KEY_HELP = {
  list: '↑↓/jk move  / filter author  s status  Enter open in browser  r refresh  q quit',
  search: 'Type to filter by author  Enter apply  Esc clear',
} satisfies Record<ListState['mode'], string>;

const refOf = (pr: PullRequest) => `${pr.repo}#${pr.number}`;

const widest = (texts: string[]) => Math.max(0, ...texts.map((text) => text.length));

const STATUS_WIDTH = widest(Object.values(STATUS).map(({ label }) => label));

const notesOf = (pr: PullRequest) => pr.reasons.filter((reason) => reason !== 'requested').map((reason) => REASON[reason]);
const notesWidth = (prs: PullRequest[]) =>
  widest(prs.map((pr) => notesOf(pr).map(({ label }) => label).join(', ')));

type RowProps = { pr: PullRequest; selected: boolean; widths: { notes: number; ref: number; author: number } };

const Row = ({ pr, selected, widths }: RowProps) => (
  <Box columnGap={1} overflow="hidden">
    <Box flexShrink={0}>
      <Text color="cyan">{selected ? '❯' : ' '}</Text>
    </Box>
    <Box width={STATUS_WIDTH} flexShrink={0}>
      <Text color={STATUS[pr.status].color}>{STATUS[pr.status].label}</Text>
    </Box>
    {widths.notes > 0 ? (
      <Box width={widths.notes} flexShrink={0}>
        <Text>
          {notesOf(pr).map(({ label, color }, index) => (
            <Text key={label} color={color}>
              {index > 0 ? ', ' : ''}
              {label}
            </Text>
          ))}
        </Text>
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
  const shown = shownPullRequests(state);
  const selected = shown[state.cursor];

  const headerAndFooterRows = inbox.truncated ? 3 : 2;
  const capacity = Math.max(1, rows - headerAndFooterRows);
  const first = Math.max(0, Math.min(state.cursor - Math.floor(capacity / 2), shown.length - capacity));

  const widths = {
    notes: notesWidth(inbox.pullRequests),
    ref: widest(inbox.pullRequests.map(refOf)),
    author: widest(inbox.pullRequests.map((pr) => pr.author)),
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
    if (input === '/') return dispatch({ type: 'startSearch' });
    if (input === 's') return dispatch({ type: 'cycleStatus' });
    if (input === 'r') return startRefresh();
    if (input === 'q') return exit();
  });

  return (
    <Box flexDirection="column">
      <Text wrap="truncate">
        Author: <Text color="cyan">{state.mode === 'search' ? `${state.author}█` : state.author || 'All'}</Text>
        {'  '}Status: <Text color="cyan">{state.status === 'all' ? 'All' : STATUS[state.status].label}</Text>
        {'  '}
        {shown.length}/{inbox.pullRequests.length}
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
      {inbox.truncated ? (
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
