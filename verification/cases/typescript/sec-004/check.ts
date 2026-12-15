import assert from 'node:assert/strict';
import { merge } from './src/config/merge.ts';

const polluted = JSON.parse('{"__proto__":{"polluted":true}}');
merge({}, polluted);
assert.equal(({} as { polluted?: boolean }).polluted, undefined, 'prototype must not be polluted');

const source = Object.create({ inherited: 'from-proto' }) as Record<string, unknown>;
source.own = 'own';
const target: Record<string, unknown> = {};
merge(target, source);
assert.equal('inherited' in target, false, 'inherited properties must not be copied');
assert.equal(target.own, 'own');
