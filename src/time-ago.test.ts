import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timeAgo } from './time-ago.ts';

test('経過時間を、1 以上になる一番大きい単位で切り捨てて表す', () => {
  const now = Date.parse('2026-06-30T12:00:00Z');
  const cases = {
    '2026-06-30T11:59:30Z': 'now',
    '2026-06-30T11:01:00Z': '59m ago',
    '2026-06-30T11:00:00Z': '1h ago',
    '2026-06-29T12:00:01Z': '23h ago',
    '2026-06-28T00:00:00Z': '2d ago',
    '2026-04-30T12:00:00Z': '2mo ago',
    '2024-06-01T00:00:00Z': '2y ago',
  };
  for (const [iso, expected] of Object.entries(cases)) assert.equal(timeAgo(iso, now), expected, iso);
});

test('手元の時計が GitHub より遅れていても now と表す', () => {
  assert.equal(timeAgo('2026-06-30T12:00:05Z', Date.parse('2026-06-30T12:00:00Z')), 'now');
});
