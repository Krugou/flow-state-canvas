import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayWarmth, lastReset, nextReset } from '../src/clock.ts';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 5, day, hour, minute).getTime();

test('resets fall on either side of now', () => {
  assert.equal(lastReset(at(10, 9), 5), at(10, 5));
  assert.equal(nextReset(at(10, 9), 5), at(11, 5));
  assert.equal(lastReset(at(10, 3), 5), at(9, 5));
  assert.equal(nextReset(at(10, 3), 5), at(10, 5));
});

test('the reset minute itself starts the new day', () => {
  assert.equal(lastReset(at(10, 5), 5), at(10, 5));
  assert.equal(nextReset(at(10, 5), 5), at(11, 5));
});

test('warmth rises through the day', () => {
  const values = [6, 10, 14, 18, 22].map((hour) => dayWarmth(at(10, hour), 5));
  assert.equal(values[0], 0);
  assert.equal(values.at(-1), 1);
  assert.deepEqual(values, [...values].sort((a, b) => a - b));
});
