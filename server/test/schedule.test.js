import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { archiveObsoleteFixtures, createDailyFixtures, fixturesForDate, isValidScheduleDate } from '../src/schedule.js';
import { demoFixtures, teamsForMatch } from '../src/teams.js';

test('daily synthetic schedule has one live demo, upcoming fixtures and a completed sample', () => {
  const fixtures = createDailyFixtures(new Date('2026-12-26T19:00:00.000Z'));
  assert.deepEqual(fixtures.map(fixture => fixture.status), [
    'LIVE', 'COMPLETED', 'UPCOMING', 'UPCOMING'
  ]);
  assert.equal(fixtures.filter(fixture => fixture.status === 'LIVE').length, 1);
  assert.equal(fixtures[0].id, 'demo');
  assert.ok(fixtures.every(fixture => fixture.data_source === 'synthetic'));
  assert.ok(fixtures.every(fixture => fixture.title.includes('Demo')));
  assert.equal(fixtures[1].result.winner, 'England');
  for (const [index, innings] of fixtures[1].result.scorecards.entries()) {
    const resultInnings = fixtures[1].result.innings[index];
    assert.equal(innings.runs, resultInnings.runs);
    assert.equal(innings.wickets, resultInnings.wickets);
    assert.equal(innings.batting.length, 11);
    assert.equal(innings.batting.reduce((total, player) => total + player.runs, 0) + innings.extras.total, innings.runs);
    assert.equal(innings.extras.wides + innings.extras.noBalls + innings.extras.byes + innings.extras.legByes, innings.extras.total);
    assert.equal(innings.bowling.reduce((total, player) => total + player.runs, 0), innings.runs);
    assert.equal(innings.bowling.reduce((total, player) => total + player.wickets, 0), innings.wickets);
    for (const bowler of innings.bowling) {
      const legalBalls = Number(bowler.overs.split('.')[0]) * 6 + Number(bowler.overs.split('.')[1]);
      assert.equal(Number(bowler.economy), Number((bowler.runs / (legalBalls / 6)).toFixed(2)));
    }
  }
  assert.ok(fixtures.filter(fixture => fixture.status === 'UPCOMING')
    .every(fixture => fixture.result === null));
  assert.ok(fixtures.every(fixture => fixture.scheduled_at.startsWith('2026-12-26')));
  assert.equal(fixturesForDate(fixtures, '2026-12-26').length, 4);
  assert.equal(fixturesForDate(fixtures, '2026-12-27').length, 0);
});

test('daily fixtures use eight different teams and unique player names', () => {
  const teamNames = demoFixtures.flatMap(fixture => [fixture.team_a, fixture.team_b]);
  const playerNames = demoFixtures.flatMap(fixture => {
    const squads = teamsForMatch(fixture);
    return [...squads.firstInnings, ...squads.secondInnings].map(player => player.name);
  });
  assert.equal(new Set(demoFixtures.map(fixture => fixture.id)).size, 4);
  assert.equal(new Set(teamNames).size, 8);
  assert.equal(new Set(playerNames).size, 8 * 11);
});

test('retiring old fixtures hides them without deleting stored balls or history', () => {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE matches(id TEXT PRIMARY KEY,status TEXT,scheduled_at TEXT);
    CREATE TABLE balls(match_id TEXT,seq INTEGER);
    CREATE TABLE match_history(match_id TEXT,cycle_id INTEGER,result TEXT);
    INSERT INTO matches VALUES('ind-eng','LIVE','2026-12-26T17:00:00.000Z');
    INSERT INTO balls VALUES('ind-eng',4);
    INSERT INTO match_history VALUES('ind-eng',2,'{"winner":"India"}');
  `);
  archiveObsoleteFixtures(db, demoFixtures);

  assert.deepEqual(db.prepare('SELECT status,scheduled_at FROM matches WHERE id=?').get('ind-eng'), {
    status: 'ARCHIVED',
    scheduled_at: null
  });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM balls WHERE match_id=?').get('ind-eng').n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM match_history WHERE match_id=?').get('ind-eng').n, 1);
  assert.equal(fixturesForDate(db.prepare('SELECT * FROM matches').all(), '2026-12-26').length, 0);
  db.close();
});

test('schedule date validation rejects invalid and impossible calendar dates', () => {
  assert.equal(isValidScheduleDate('2026-12-26'), true);
  assert.equal(isValidScheduleDate('2026-02-30'), false);
  assert.equal(isValidScheduleDate('today'), false);
});
