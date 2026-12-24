import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Field } from '../src/field.ts';

const peak = (values: Float32Array) => values.reduce((a, b) => Math.max(a, b), 0);

test('rings build up but never pass the density limit', () => {
  const field = new Field(16 / 9, 1, 1);
  const before = peak(field.heights(24));
  for (let i = 0; i < 2000; i++) field.deposit(0.8, 0.5, 0.1, 0.06, 0.5);
  const after = peak(field.heights(24));
  assert.ok(before < 5);
  assert.ok(after > 20 && after <= 24);
});

test('a saved print comes back the same', () => {
  const field = new Field(1.6, 1, 3);
  field.deposit(0.4, 0.4, 0.1, 9, 0.7);
  const copy = new Field(1.6, 1, 3);
  copy.restore(field.save());
  const [a, b] = [field.heights(24), copy.heights(24)];
  assert.ok(a.every((value, i) => Math.abs(value - b[i]!) < 0.01));
});

test('a landscape print can be restored on a portrait screen', () => {
  const field = new Field(16 / 9, 1, 3);
  field.deposit(0.9, 0.5, 0.1, 9, 0.7);
  const portrait = new Field(1, 16 / 9, 3);
  portrait.restore(field.save());
  assert.ok(peak(portrait.heights(24)) > 6);
});

test('a damaged print is refused', () => {
  const field = new Field(1, 1, 3);
  assert.throws(() => field.restore({ ...field.save(), cols: 7 }));
});
