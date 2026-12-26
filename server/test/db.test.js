import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_FILE = ':memory:';
const { db } = await import('../src/db.js');

test('database seeds synthetic fixtures and supports a persisted demo restart deadline', () => {
  const fixtures = db.prepare('SELECT id,status,data_source,restart_at FROM matches ORDER BY id').all();
  assert.equal(fixtures.length, 4);
  assert.equal(fixtures.find(match => match.id === 'demo').status, 'LIVE');
  assert.ok(fixtures.every(match => match.data_source === 'synthetic'));
  assert.ok(fixtures.some(match => match.status === 'UPCOMING'));
  assert.ok(fixtures.some(match => match.status === 'COMPLETED'));
  assert.ok(db.prepare('PRAGMA table_info(matches)').all().some(column => column.name === 'restart_at'));
});

test.after(() => db.close());
