import { Box, Text, useApp, useInput, useWindowSize } from 'ink';
import { useReducer } from 'react';
import type { Inbox } from './github.ts';
import { filterPullRequests, initialListState, listReducer, type ListState } from './list.ts';
import { type PullRequest, REASON, STATUS } from './pull-request.ts';

const KEY_HELP = {
  list: '↑↓/jk 移動  / 作者検索  s 状態切替  Enter ブラウザで開く  q 終了',
  search: '文字を入力して作者を絞り込み  Enter 確定  Esc 解除  Backspace 1 文字削除',
} satisfies Record<ListState['mode'], string>;

const refOf = (pr: PullRequest) => `${pr.repo}#${pr.number}`;

const widest = (texts: string[]) => Math.max(0, ...texts.map((text) => text.length));

// ラベルと区切りは全角だけなので、表示幅は文字数の 2 倍になる。
const STATUS_WIDTH = 2 * widest(Object.values(STATUS).map(({ label }) => label));
const reasonsWidth = (prs: PullRequest[]) =>
  2 * widest(prs.map((pr) => pr.reasons.map((reason) => REASON[reason].label).join('・')));

type RowProps = { pr: PullRequest; selected: boolean; widths: { reasons: number; ref: number; author: number } };

const Row = ({ pr, selected, widths }: RowProps) => (
  <Box columnGap={1} overflow="hidden">
    <Box flexShrink={0}>
      <Text color="cyan">{selected ? '❯' : ' '}</Text>
    </Box>
    <Box width={widths.reasons} flexShrink={0}>
      <Text>
        {pr.reasons.map((reason, index) => (
          <Text key={reason} color={REASON[reason].color}>
            {index > 0 ? '・' : ''}
            {REASON[reason].label}
          </Text>
        ))}
      </Text>
    </Box>
    <Box width={STATUS_WIDTH} flexShrink={0}>
      <Text color={STATUS[pr.status].color}>{STATUS[pr.status].label}</Text>
    </Box>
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

type AppProps = { inbox: Inbox; onOpen: (url: string) => void };

export const App = ({ inbox, onOpen }: AppProps) => {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [state, dispatch] = useReducer(listReducer, initialListState);

  const shown = filterPullRequests(inbox.pullRequests, state);
  const selected = shown[state.cursor];

  const headerAndFooterRows = inbox.truncated ? 3 : 2;
  const capacity = Math.max(1, rows - headerAndFooterRows);
  const first = Math.max(0, Math.min(state.cursor - Math.floor(capacity / 2), shown.length - capacity));

  const widths = {
    reasons: reasonsWidth(inbox.pullRequests),
    ref: widest(inbox.pullRequests.map(refOf)),
    author: widest(inbox.pullRequests.map((pr) => pr.author)),
  };

  const move = (by: 1 | -1) => dispatch({ type: 'move', by, count: shown.length });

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
    if (input === 'q') return exit();
  });

  return (
    <Box flexDirection="column">
      <Text wrap="truncate">
        作者: <Text color="cyan">{state.mode === 'search' ? `${state.author}█` : state.author || 'すべて'}</Text>
        {'  '}状態: <Text color="cyan">{state.status === 'all' ? 'すべて' : STATUS[state.status].label}</Text>
        {'  '}
        {shown.length}/{inbox.pullRequests.length} 件
      </Text>
      {selected ? (
        shown
          .slice(first, first + capacity)
          .map((pr) => <Row key={pr.url} pr={pr} selected={pr === selected} widths={widths} />)
      ) : (
        <Text color="yellow">該当する PR はありません</Text>
      )}
      {inbox.truncated ? (
        <Text color="yellow" wrap="truncate">
          検索の上限を超えたため、一部の PR は表示していません
        </Text>
      ) : null}
      <Text dimColor wrap="truncate">
        {KEY_HELP[state.mode]}
      </Text>
    </Box>
  );
};
