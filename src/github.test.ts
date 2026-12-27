import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { errorMessage, type InboxResponse, type MentionedNode, parseInbox, type PrList, searchScope } from './github.ts';

const person = (login: string) => ({ login, __typename: 'User' });
const bot = { login: 'ci-helper', __typename: 'Bot' };

const requests = (...types: string[]) => ({
  reviewRequests: { nodes: types.map((__typename) => ({ requestedReviewer: { __typename } })) },
});

const reviews = (...types: string[]) => ({
  latestReviews: { nodes: types.map((__typename) => ({ author: { __typename } })) },
});

const node = (number: number, overrides: Partial<MentionedNode> = {}): MentionedNode => ({
  number,
  title: `PR ${number}`,
  url: `https://example.test/acme/web/pull/${number}`,
  isDraft: false,
  reviewDecision: 'REVIEW_REQUIRED',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  author: person('alice'),
  repository: { nameWithOwner: 'acme/web' },
  ...requests('User'),
  ...reviews(),
  body: '',
  comments: { nodes: [] },
  reviews: { nodes: [] },
  ...overrides,
});

const search = <T>(...nodes: T[]) => ({ issueCount: nodes.length, nodes });

const parse = (searches: Partial<InboxResponse>) =>
  parseInbox({ viewer: { login: 'daitasu' }, requested: search(), reviewed: search(), created: search(), mentioned: search(), ...searches });

const mentionedNumbers = (...nodes: MentionedNode[]) =>
  parse({ mentioned: search(...nodes) }).mentioned.pullRequests.map((pr) => pr.number);

const comment = (body: string, author: MentionedNode['author']) => ({ comments: { nodes: [{ body, author }] } });

const numbers = ({ pullRequests }: PrList) => pullRequests.map((pr) => pr.number);

test('依頼、作成、メンションを別の一覧に分け、両方に当てはまる PR は両方に出す', () => {
  const both = node(1, comment('@daitasu 見てほしい', person('bob')));
  const inbox = parse({ requested: search(both), created: search(node(2)), mentioned: search(both) });
  assert.deepEqual([numbers(inbox.review), numbers(inbox.created), numbers(inbox.mentioned)], [[1], [2], [1]]);
});

test('レビュー済みの印は、再依頼が来ていない PR にだけ付ける', () => {
  const { review } = parse({
    requested: search(node(1)),
    reviewed: search(node(1), node(2, { updatedAt: '2025-01-01T00:00:00Z' })),
  });
  assert.deepEqual(review.pullRequests.map(({ number, reviewed }) => [number, reviewed]), [[1, false], [2, true]]);
});

test('bot のコメントか自分しかメンションしていない PR は出さない', () => {
  assert.deepEqual(
    mentionedNumbers(
      node(1, comment('@daitasu デプロイしました', bot)),
      node(2, comment('@daitasu 自分用メモ', person('daitasu'))),
      node(3, { author: person('daitasu'), body: '@daitasu が対応する' }),
    ),
    [],
  );
});

test('bot が作った PR の本文でメンションされていれば出す', () => {
  assert.deepEqual(mentionedNumbers(node(1, { author: bot, body: '- [ ] #12 @daitasu' })), [1]);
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
  const { review } = parse({
    requested: search(
      node(1, { isDraft: true, reviewDecision: 'APPROVED' }),
      node(2, { reviewDecision: 'APPROVED' }),
      node(3, { reviewDecision: 'CHANGES_REQUESTED' }),
      node(4, { reviewDecision: null }),
    ),
  });
  assert.deepEqual(review.pullRequests.map((pr) => pr.status), ['draft', 'approved', 'changes_requested', 'no_decision']);
});

test('承認が必須でも、人やチームに依頼していなければ review_required にしない', () => {
  const { created } = parse({
    created: search(
      node(1, requests()),
      node(2, requests('Bot')),
      node(3, requests('Bot', 'User')),
      node(4, requests('Team')),
      node(5, { ...requests(), reviewDecision: 'APPROVED' }),
      node(6, { ...requests(), reviewDecision: 'CHANGES_REQUESTED' }),
      node(7, { reviewRequests: { nodes: [{ requestedReviewer: null }] } }),
    ),
  });
  assert.deepEqual(
    created.pullRequests.map((pr) => pr.status),
    ['no_decision', 'bot_only', 'review_required', 'review_required', 'approved', 'changes_requested', 'review_required'],
  );
});

test('レビュー結果が無く、依頼した相手とレビューを出した相手が bot だけなら bot_only にする', () => {
  const { created } = parse({
    created: search(
      node(1, { ...requests(), ...reviews('Bot') }),
      node(2, { ...requests(), ...reviews('Bot'), reviewDecision: null }),
      node(3, { ...requests(), ...reviews('Bot', 'User') }),
      node(4, { ...requests('User'), ...reviews('Bot') }),
      node(5, { ...requests('User'), ...reviews('Bot'), reviewDecision: null }),
      node(6, { ...requests(), ...reviews('Bot'), isDraft: true }),
      node(7, { ...requests('Bot'), ...reviews('User') }),
      node(8, { ...requests(), latestReviews: { nodes: [{ author: null }, { author: { __typename: 'Bot' } }] } }),
    ),
  });
  assert.deepEqual(
    created.pullRequests.map((pr) => pr.status),
    ['bot_only', 'bot_only', 'no_decision', 'review_required', 'no_decision', 'draft', 'no_decision', 'no_decision'],
  );
});

test('削除済みアカウントの作者は ghost と表示する', () => {
  assert.equal(parse({ requested: search(node(1, { author: null })) }).review.pullRequests[0]?.author, 'ghost');
});

test('更新が新しい順に並べる', () => {
  const { review } = parse({
    requested: search(node(1, { updatedAt: '2026-01-01T00:00:00Z' }), node(2, { updatedAt: '2026-01-03T00:00:00Z' })),
    reviewed: search(node(3, { updatedAt: '2026-01-02T00:00:00Z' })),
  });
  assert.deepEqual(numbers(review), [2, 3, 1]);
});

test('検索の上限を超えたら一部だけだと伝える', () => {
  const { review, created, mentioned } = parse({ mentioned: { issueCount: 51, nodes: [node(1)] } });
  assert.deepEqual([review.truncated, created.truncated, mentioned.truncated], [false, false, true]);
});

test('--org me は自分のアカウントに絞り、省略時は絞らない', () => {
  assert.deepEqual(
    [searchScope('me'), searchScope('acme'), searchScope()],
    ['org:@me is:pr is:open archived:false', 'org:acme is:pr is:open archived:false', 'is:pr is:open archived:false'],
  );
});

test('同名リポジトリを見分けられるよう owner 付きで出す', () => {
  assert.equal(parse({ created: search(node(1)) }).created.pullRequests[0]?.repo, 'acme/web');
});

test('題名の制御文字は落とし、端末に偽のリンクを出させない', () => {
  const title = 'fix\x1b]8;;https://evil.test\x1b\\click\x1b]8;;\x1b\\ \x9b2J\r\nbug';
  assert.equal(
    parse({ mentioned: search(node(1, { title, body: '@daitasu' })) }).mentioned.pullRequests[0]?.title,
    'fix]8;;https://evil.test\\click]8;;\\ 2Jbug',
  );
});

test('gh が入っていなければ、入れ方を案内する', async () => {
  const error = await promisify(execFile)('gh', { env: { PATH: '' } }).catch((reason: unknown) => reason);
  assert.match(errorMessage(error), /Install it from https:\/\/cli\.github\.com\//);
});
