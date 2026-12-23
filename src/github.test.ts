import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type InboxResponse, type MentionedNode, parseInbox } from './github.ts';

const person = (login: string) => ({ login, __typename: 'User' });
const bot = { login: 'ci-helper', __typename: 'Bot' };

const node = (number: number, overrides: Partial<MentionedNode> = {}): MentionedNode => ({
  number,
  title: `PR ${number}`,
  url: `https://example.test/acme/web/pull/${number}`,
  isDraft: false,
  reviewDecision: 'REVIEW_REQUIRED',
  updatedAt: '2026-01-01T00:00:00Z',
  author: person('alice'),
  repository: { name: 'web' },
  body: '',
  comments: { nodes: [] },
  reviews: { nodes: [] },
  ...overrides,
});

const search = <T>(...nodes: T[]) => ({ issueCount: nodes.length, nodes });

const parse = (searches: Partial<InboxResponse>) =>
  parseInbox({ viewer: { login: 'daitasu' }, requested: search(), reviewed: search(), mentioned: search(), ...searches });

const mentionedNumbers = (...nodes: MentionedNode[]) =>
  parse({ mentioned: search(...nodes) }).pullRequests.map((pr) => pr.number);

const comment = (body: string, author: MentionedNode['author']) => ({ comments: { nodes: [{ body, author }] } });

test('複数の検索に出た PR は 1 件にまとめ、理由を並べる', () => {
  const pr = node(1, comment('@daitasu 見てほしい', person('bob')));
  const { pullRequests } = parse({ requested: search(pr), mentioned: search(pr) });
  assert.deepEqual(
    pullRequests.map(({ number, reasons }) => ({ number, reasons })),
    [{ number: 1, reasons: ['requested', 'mentioned'] }],
  );
});

test('レビュー済みでも再依頼が来ていればレビュー待ちだけにする', () => {
  const { pullRequests } = parse({
    requested: search(node(1)),
    reviewed: search(node(1), node(2, { updatedAt: '2025-01-01T00:00:00Z' })),
  });
  assert.deepEqual(pullRequests.map((pr) => pr.reasons), [['requested'], ['reviewed']]);
});

test('bot か自分しかメンションしていない PR は出さない', () => {
  assert.deepEqual(
    mentionedNumbers(
      node(1, comment('@daitasu デプロイしました', bot)),
      node(2, comment('@daitasu 自分用メモ', person('daitasu'))),
      node(3, { author: person('daitasu'), body: '@daitasu が対応する' }),
      node(4, { author: bot, body: 'cc @daitasu' }),
    ),
    [],
  );
});

test('自分の PR でも人からのメンションがあれば残す', () => {
  const own = { author: person('daitasu') };
  assert.deepEqual(mentionedNumbers(node(1, { ...own, ...comment('@Daitasu, どう思う?', person('bob')) })), [1]);
});

test('本文、レビュー、レビューコメントのメンションも拾う', () => {
  const review = (body: string, inline: string) => ({
    reviews: { nodes: [{ body, author: person('bob'), comments: { nodes: [{ body: inline, author: person('bob') }] } }] },
  });
  assert.deepEqual(
    mentionedNumbers(node(1, { body: 'cc @daitasu' }), node(2, review('@daitasu', '')), node(3, review('', '@daitasu'))),
    [1, 2, 3],
  );
});

test('自分の名前で始まる別のログイン名には反応しない', () => {
  assert.deepEqual(
    mentionedNumbers(
      node(1, comment('@daitasu-x お願いします', person('bob'))),
      node(2, comment('@daitasu2 お願いします', person('bob'))),
    ),
    [],
  );
});

test('ドラフトはレビュー結果より優先し、結果が無ければ no_decision にする', () => {
  const { pullRequests } = parse({
    requested: search(
      node(1, { isDraft: true, reviewDecision: 'APPROVED' }),
      node(2, { reviewDecision: 'APPROVED' }),
      node(3, { reviewDecision: 'CHANGES_REQUESTED' }),
      node(4, { reviewDecision: null }),
    ),
  });
  assert.deepEqual(pullRequests.map((pr) => pr.status), ['draft', 'approved', 'changes_requested', 'no_decision']);
});

test('削除済みアカウントの作者は ghost と表示する', () => {
  assert.equal(parse({ requested: search(node(1, { author: null })) }).pullRequests[0]?.author, 'ghost');
});

test('更新が新しい順に並べる', () => {
  const { pullRequests } = parse({
    requested: search(node(1, { updatedAt: '2026-01-01T00:00:00Z' }), node(2, { updatedAt: '2026-01-03T00:00:00Z' })),
    reviewed: search(node(3, { updatedAt: '2026-01-02T00:00:00Z' })),
  });
  assert.deepEqual(pullRequests.map((pr) => pr.number), [2, 3, 1]);
});

test('検索の上限を超えたら一部だけだと伝える', () => {
  assert.equal(parse({ requested: search(node(1)) }).truncated, false);
  assert.equal(parse({ mentioned: { issueCount: 51, nodes: [node(1)] } }).truncated, true);
});
