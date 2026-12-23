import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { render } from 'ink';
import { App } from './App.tsx';
import type { Inbox } from './github.ts';
import type { PullRequest } from './pull-request.ts';

const KEYS = { enter: '\r', esc: '\x1b', backspace: '\x7f', up: '\x1b[A', down: '\x1b[B', ctrlC: '\x03' };

const pr = (number: number, overrides: Partial<PullRequest> = {}): PullRequest => ({
  url: `https://example.test/acme/web/pull/${number}`,
  repo: 'web',
  number,
  title: `変更 ${number}`,
  author: 'alice',
  status: 'review_required',
  reasons: ['requested'],
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const PULL_REQUESTS = [
  pr(1),
  pr(2, { author: 'jsqr-bob', status: 'approved', reasons: ['reviewed', 'mentioned'] }),
  pr(3, { status: 'approved' }),
  pr(4, { author: 'carol', status: 'draft' }),
];

let unmount = () => {};
afterEach(() => unmount());

const start = async (
  inbox: Partial<Inbox> = {},
  size: { columns?: number; rows?: number } = {},
  onRefresh: () => Promise<Inbox> = () => assert.fail('更新は呼ばれないはず'),
) => {
  const noop = () => {};
  const stdin = Object.assign(new PassThrough(), { isTTY: true, setRawMode: noop, ref: noop, unref: noop });
  const stdout = Object.assign(new PassThrough(), { columns: 100, rows: 24, ...size });
  let frame = '';
  stdout.on('data', (chunk) => {
    frame = String(chunk);
  });
  const opened: string[] = [];
  const app = render(
    <App
      initialInbox={{ pullRequests: PULL_REQUESTS, truncated: false, ...inbox }}
      onOpen={(url) => opened.push(url)}
      onRefresh={onRefresh}
    />,
    { stdin, stdout, debug: true, patchConsole: false },
  );
  unmount = app.unmount;
  let exited = false;
  void app.waitUntilExit().then(() => {
    exited = true;
  });
  // Ink は単独の Esc を確定するまで 20ms 待つ。
  const settle = () => sleep(40);
  await settle();
  return {
    opened,
    settle,
    frame: () => frame,
    exited: () => exited,
    numbers: () => [...frame.matchAll(/web#(\d+)/g)].map((match) => Number(match[1])),
    selected: () => Number(/❯.*web#(\d+)/.exec(frame)?.[1]),
    press: async (...keys: string[]) => {
      for (const key of keys) {
        stdin.write(key);
        await settle();
      }
    },
  };
};

test('各行に状態、番号、作者、タイトルと、依頼以外の理由を出す', async () => {
  const app = await start();
  assert.match(app.frame(), /Approved +Reviewed, Mentioned +web#2 +jsqr-bob +変更 2/);
  assert.match(app.frame(), /❯ Review requested +web#1 +alice +変更 1/);
  assert.match(app.frame(), /4\/4/);
});

test('作者を入力するたびに絞り込み、Enter で確定する', async () => {
  const app = await start();
  await app.press('/', 'A', 'l');
  assert.deepEqual(app.numbers(), [1, 3]);
  assert.match(app.frame(), /Author: Al█.*2\/4/);
  await app.press(KEYS.enter, 'j');
  assert.deepEqual(app.numbers(), [1, 3]);
  assert.equal(app.selected(), 3);
  assert.deepEqual(app.opened, []);
});

test('改行つきで貼り付けた作者名でも絞り込める', async () => {
  const app = await start();
  await app.press('/', 'carol\n');
  assert.deepEqual(app.numbers(), [4]);
});

test('検索中の j、s、q、r は文字として扱う', async () => {
  const app = await start();
  await app.press('/', 'j', 's', 'q', 'r');
  assert.deepEqual(app.numbers(), [2]);
  assert.match(app.frame(), /Author: jsqr█ +Status: All/);
  assert.equal(app.exited(), false);
});

test('検索中は Backspace で 1 文字消し、Esc で絞り込みを解除する', async () => {
  const app = await start();
  await app.press('/', 'c', 'x');
  assert.match(app.frame(), /No matching pull requests/);
  await app.press(KEYS.backspace);
  assert.deepEqual(app.numbers(), [1, 3, 4]);
  await app.press(KEYS.esc);
  assert.deepEqual(app.numbers(), [1, 2, 3, 4]);
  assert.match(app.frame(), /Author: All/);
});

test('s で状態を順に切り替え、一周すると全件に戻る', async () => {
  const app = await start();
  const seen: number[][] = [];
  for (let step = 0; step < 6; step += 1) {
    await app.press('s');
    seen.push(app.numbers());
  }
  assert.deepEqual(seen, [[1], [], [2, 3], [], [4], [1, 2, 3, 4]]);
});

test('作者と状態を両方絞り、先頭に戻った選択行を Enter で開く', async () => {
  const app = await start();
  await app.press('j', 'j', 'j', '/', 'alice', KEYS.enter, 's', 's', 's');
  assert.deepEqual(app.numbers(), [3]);
  await app.press(KEYS.enter);
  assert.deepEqual(app.opened, ['https://example.test/acme/web/pull/3']);
});

test('どちらの絞り込みを変えても、選択は先頭の行に戻る', async () => {
  const app = await start({ pullRequests: [pr(1), pr(2), pr(3)] });
  await app.press('j', 'j', '/', 'a');
  assert.equal(app.selected(), 1);
  await app.press(KEYS.esc, 'j', 'j', 's');
  assert.equal(app.selected(), 1);
});

test('該当なしのときは Enter で何も開かない', async () => {
  const app = await start({ pullRequests: [] });
  await app.press('j', KEYS.enter);
  assert.match(app.frame(), /No matching pull requests/);
  assert.deepEqual(app.opened, []);
});

test('画面に収まる行だけを出し、選択行を追いかける', async () => {
  const pullRequests = Array.from({ length: 10 }, (_, index) => pr(index + 1));
  const app = await start({ pullRequests, truncated: true }, { rows: 7 });
  assert.deepEqual(app.numbers(), [1, 2, 3, 4]);
  await app.press(KEYS.up);
  assert.equal(app.selected(), 1);
  await app.press(...Array.from({ length: 12 }, () => KEYS.down));
  assert.equal(app.selected(), 10);
  assert.deepEqual(app.numbers(), [7, 8, 9, 10]);
  assert.equal(app.frame().trimEnd().split('\n').length, 7);
});

test('長い日本語のタイトルは 1 行に切り詰める', async () => {
  const app = await start({ pullRequests: [pr(1, { title: '長い題名'.repeat(30) })] }, { columns: 60 });
  assert.match(app.frame(), /❯ Review requested +web#1 .*長い題名.*…/);
  assert.equal(app.frame().trimEnd().split('\n').length, 3);
});

test('検索の上限を超えたときだけ、一部だと知らせる', async () => {
  assert.doesNotMatch((await start()).frame(), /Search limit reached/);
  unmount();
  assert.match((await start({ truncated: true })).frame(), /Search limit reached/);
});

test('一覧では q、検索中でも Ctrl+C で終了する', async () => {
  const byQ = await start();
  await byQ.press('q');
  assert.equal(byQ.exited(), true);
  const byCtrlC = await start();
  await byCtrlC.press('/', KEYS.ctrlC);
  assert.equal(byCtrlC.exited(), true);
});

test('r で取り直し、終わるまでは今の一覧を操作できる', async () => {
  const requests: PromiseWithResolvers<Inbox>[] = [];
  const app = await start({ pullRequests: [pr(1), pr(2), pr(3)] }, {}, () => {
    const request = Promise.withResolvers<Inbox>();
    requests.push(request);
    return request.promise;
  });
  await app.press('r', 'r', 'j');
  assert.equal(requests.length, 1);
  assert.match(app.frame(), /Refreshing…/);
  assert.equal(app.selected(), 2);

  requests[0]?.resolve({ pullRequests: [pr(4), pr(3), pr(2)], truncated: false });
  await app.settle();
  assert.doesNotMatch(app.frame(), /Refreshing…/);
  assert.deepEqual(app.numbers(), [4, 3, 2]);
  assert.equal(app.selected(), 2);
});

test('更新しても絞り込みは残り、選択中の PR が消えたら一覧の中に収める', async () => {
  const app = await start({ pullRequests: [pr(1), pr(2), pr(3)] }, {}, async () => ({
    pullRequests: [pr(9, { author: 'bob' }), pr(1)],
    truncated: false,
  }));
  await app.press('/', 'alice', KEYS.enter, 'j', 'j', 'r');
  assert.deepEqual(app.numbers(), [1]);
  assert.equal(app.selected(), 1);
});

test('更新に失敗したら理由を出して一覧を残し、もう一度更新できる', async () => {
  const results = [
    () => Promise.reject(Object.assign(new Error('Command failed'), { stderr: 'gh: Bad credentials (HTTP 401)\n' })),
    () => Promise.resolve({ pullRequests: [pr(7)], truncated: false }),
  ];
  const app = await start({ pullRequests: [pr(1)] }, {}, () => results.shift()?.() ?? assert.fail('3 回目は無い'));
  await app.press('r');
  assert.match(app.frame(), /Refresh failed: gh: Bad credentials \(HTTP 401\)/);
  assert.deepEqual(app.numbers(), [1]);
  await app.press('r');
  assert.doesNotMatch(app.frame(), /Refresh failed/);
  assert.deepEqual(app.numbers(), [7]);
});
