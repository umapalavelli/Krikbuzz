import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { completeMatchCycle, isCycleRestartDue, startNextMatchCycle } from '../src/cycle.js';

test('completed result stays available during the pause and the next cycle resets cleanly', () => {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE matches(id TEXT PRIMARY KEY,status TEXT,result TEXT,restart_at TEXT,cycle INTEGER);
    CREATE TABLE match_history(match_id TEXT,cycle_id INTEGER,result TEXT,PRIMARY KEY(match_id,cycle_id));
    INSERT INTO matches VALUES('demo','LIVE',NULL,NULL,4);
  `);
  const result = { winner: 'India', margin: '12 runs', innings: [] };
  const restartAt = new Date(Date.now() + 15000).toISOString();

  completeMatchCycle(db, 'demo', 4, result, restartAt);

  const completed = db.prepare('SELECT * FROM matches').get();
  assert.equal(completed.status, 'COMPLETED');
  assert.deepEqual(JSON.parse(completed.result), result);
  assert.equal(completed.restart_at, restartAt);
  assert.equal(completed.cycle, 4);
  assert.equal(isCycleRestartDue(completed, Date.parse(restartAt) - 1), false);
  assert.equal(isCycleRestartDue(completed, Date.parse(restartAt)), true);
  assert.deepEqual(JSON.parse(db.prepare('SELECT result FROM match_history').get().result), result);

  assert.equal(startNextMatchCycle(db, 'demo', 4), true);
  assert.deepEqual(db.prepare('SELECT status,result,restart_at,cycle FROM matches').get(), {
    status: 'LIVE', result: null, restart_at: null, cycle: 5
  });
  assert.deepEqual(JSON.parse(db.prepare('SELECT result FROM match_history').get().result), result);
  db.close();
});
