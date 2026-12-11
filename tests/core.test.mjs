import test from 'node:test';
import assert from 'node:assert/strict';

const hours = (start, end, breakMinutes = 0) => Math.max(0, (new Date(end) - new Date(start)) / 3600000 - breakMinutes / 60);
const tripMiles = (start, end) => Number(end) - Number(start);
const estimated = (miles, rate) => Number((miles * rate).toFixed(2));

test('shift duration subtracts only the break explicitly entered', () => {
  assert.equal(hours('2026-12-11T08:00:00Z', '2026-12-11T16:30:00Z', 30), 8);
  assert.equal(hours('2026-12-11T08:00:00Z', '2026-12-11T16:30:00Z', 0), 8.5);
});

test('invalid negative shifts clamp to zero', () => {
  assert.equal(hours('2026-12-11T09:00:00Z', '2026-12-11T08:00:00Z'), 0);
});

test('odometer trip distance and reimbursement estimate', () => {
  assert.equal(Number(tripMiles('24001.2', '24019.6').toFixed(1)), 18.4);
  assert.equal(estimated(18.4, 0.67), 12.33);
});

test('zero or reversed odometer entries are rejected by the form rule', () => {
  assert.equal(tripMiles('201', '201') <= 0, true);
  assert.equal(tripMiles('202', '201') <= 0, true);
});
