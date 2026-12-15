import assert from 'node:assert/strict';
import { parsePage } from './src/url/parse-page.ts';

assert.equal(parsePage(null), 1);
assert.equal(parsePage('  '), 1);
assert.equal(parsePage('3'), 3);
assert.equal(parsePage('0'), 1);
assert.equal(parsePage('-2', 5), 5);
assert.equal(parsePage('2.5'), 1);
assert.equal(parsePage('abc'), 1);
assert.equal(parsePage('2', 4), 2);
