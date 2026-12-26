import test from 'node:test';
import assert from 'node:assert/strict';
import { canSimulateMatch, createMatchResult, isMatchComplete, isValidWicketDelivery, nextInnings } from '../src/match.js';
import { demoFixtures, teams, teamsForMatch } from '../src/teams.js';

test('innings advance after 20 overs or all-out and matches stop after innings two', () => {
  assert.equal(nextInnings(1, 119, 9), 1);
  assert.equal(nextInnings(1, 120, 0), 2);
  assert.equal(nextInnings(1, 70, 10), 2);
  assert.equal(nextInnings(2, 119, 9), 2);
  assert.equal(nextInnings(2, 120, 0), null);
  assert.equal(nextInnings(2, 70, 10), null);
});

test('a successful chase completes as soon as the target is passed', () => {
  const scorecards = [
    { battingTeam: 'India', runs: 142, wickets: 5 },
    { battingTeam: 'Australia', runs: 143, wickets: 4 }
  ];
  assert.equal(isMatchComplete(scorecards, 2, 73, 4), true);
  assert.equal(isMatchComplete(scorecards, 1, 120, 10), false);
  assert.equal(isMatchComplete([
    scorecards[0],
    { battingTeam: 'Australia', runs: 142, wickets: 8 }
  ], 2, 119, 8), false);
});

test('match results compare both innings and report a tie explicitly', () => {
  const scorecards = [
    { battingTeam: 'India', runs: 142, wickets: 5 },
    { battingTeam: 'Australia', runs: 130, wickets: 8 }
  ];
  assert.deepEqual(createMatchResult(scorecards), {
    winner: 'India',
    margin: '12 runs',
    innings: [
      { team: 'India', runs: 142, wickets: 5 },
      { team: 'Australia', runs: 130, wickets: 8 }
    ]
  });

  assert.equal(createMatchResult([
    { battingTeam: 'England', runs: 100, wickets: 9 },
    { battingTeam: 'Pakistan', runs: 100, wickets: 8 }
  ]).margin, 'Match tied');
  assert.equal(createMatchResult([
    { battingTeam: 'India', runs: 120, wickets: 8 },
    { battingTeam: 'Australia', runs: 121, wickets: 4 }
  ]).margin, '6 wickets');
});

test('only the live demo fixture can be simulated', () => {
  assert.equal(canSimulateMatch({ id: 'demo', status: 'LIVE' }), true);
  assert.equal(canSimulateMatch({ id: 'eng-pak', status: 'LIVE' }), false);
  assert.equal(canSimulateMatch({ id: 'demo', status: 'UPCOMING' }), false);
  assert.equal(canSimulateMatch({ id: 'demo', status: 'COMPLETED' }), false);
});

test('illegal wides and no-balls cannot dismiss a batter', () => {
  assert.equal(isValidWicketDelivery({ legal: 0, extraType: 'wide' }), false);
  assert.equal(isValidWicketDelivery({ legal: 0, extraType: 'no-ball' }), false);
  assert.equal(isValidWicketDelivery({ legal: 1, extraType: null }), true);
});

test('seeded fixtures resolve their own full team lineups', () => {
  assert.equal(new Set(demoFixtures.map(fixture => fixture.id)).size, demoFixtures.length);
  for (const fixture of demoFixtures) {
    const matchTeams = teamsForMatch(fixture);
    assert.equal(matchTeams.firstInnings.length, 11);
    assert.equal(matchTeams.secondInnings.length, 11);
    assert.equal(matchTeams.firstInnings[0].team, fixture.team_a);
    assert.equal(matchTeams.secondInnings[0].team, fixture.team_b);
    assert.ok(teams[fixture.team_a]);
    assert.ok(teams[fixture.team_b]);
  }
});
