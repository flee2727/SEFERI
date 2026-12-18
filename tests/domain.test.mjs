import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripDurationSeconds } from '../src/lib/tripTiming.ts';
import { calculateDrivingScore, getRiskLevel, calculateRisk } from '../src/services/risk.ts';

test('trip duration freezes at stop time', () => {
  assert.equal(tripDurationSeconds(1000, 61000), 60);
  assert.equal(tripDurationSeconds(1000, 1000), 1);
  assert.throws(() => tripDurationSeconds(NaN, 1000));
});
test('driving risk has valid boundaries', () => {
  assert.equal(calculateDrivingScore([]), 100);
  const event = { type: 'collision_suspected', timestamp: 1, severity: 10 };
  assert.equal(calculateDrivingScore(Array(50).fill(event)), 0);
  assert.equal(getRiskLevel(85), 'low');
  assert.equal(getRiskLevel(70), 'medium');
  assert.equal(getRiskLevel(50), 'high');
  assert.equal(getRiskLevel(49), 'critical');
  assert.equal(calculateRisk([event]).score, 90);
});
