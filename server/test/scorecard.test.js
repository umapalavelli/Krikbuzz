import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchScorecards } from '../src/scorecard.js';
import { teams, teamsForMatch, demoFixtures } from '../src/teams.js';

test('batting includes all 11; bowling includes eligible players only, including inactive bowlers', () => {
  const india = Array.from({ length: 11 }, (_, i) => ({
    name: `India ${i}`,
    team: 'India',
    role: i === 0 ? 'bowler' : i < 3 ? 'bowling_all_rounder' : 'batter'
  }));
  const australia = Array.from({ length: 11 }, (_, i) => ({
    name: `Australia ${i}`,
    team: 'Australia',
    role: i === 0 ? 'bowler' : i < 3 ? 'bowling_all_rounder' : 'batter'
  }));
  const teams = { india, australia };
  const balls = [
    { innings: 1, batter: 'India 0', bowler: 'Australia 0', runs: 4, extras: 0, extra_type: null, wicket: 0, wicket_type: null, legal: 1, over_number: 0 },
    { innings: 1, batter: 'India 0', bowler: 'Australia 0', runs: 1, extras: 0, extra_type: null, wicket: 0, wicket_type: null, legal: 1, over_number: 0 },
    { innings: 1, batter: 'India 1', bowler: 'Australia 0', runs: 0, extras: 1, extra_type: 'wide', wicket: 0, wicket_type: null, legal: 0, over_number: 0 },
    { innings: 1, batter: 'India 1', bowler: 'Australia 0', runs: 6, extras: 0, extra_type: null, wicket: 1, wicket_type: 'caught', legal: 1, over_number: 0 }
  ];

  const [first, second] = createMatchScorecards(balls, teams, 2);
  assert.equal(first.batting.length, 11);
  assert.equal(first.bowling.length, 3);
  assert.deepEqual(first.bowling.map(player => player.name), [
    'Australia 0', 'Australia 1', 'Australia 2'
  ]);
  assert.deepEqual(first.batting.slice(0, 3), [
    { name: 'India 0', runs: 5, balls: 2, fours: 1, sixes: 0, strikeRate: '250.00', status: 'not out' },
    { name: 'India 1', runs: 6, balls: 1, fours: 0, sixes: 1, strikeRate: '600.00', status: 'out' },
    { name: 'India 2', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: '0.00', status: 'yet to bat' }
  ]);
  assert.equal(first.bowling[0].name, 'Australia 0');
  assert.deepEqual(first.bowling[0], {
    name: 'Australia 0', overs: '0.3', maidens: 0, runs: 12, wickets: 1, economy: '24.00'
  });
  assert.deepEqual(second.batting[0], {
    name: 'Australia 0', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: '0.00', status: 'yet to bat'
  });
  assert.equal(second.bowling.length, 3);
  assert.equal(second.bowling[1].economy, '0.00');
  assert.equal(second.bowling[1].overs, '0.0');
});

test('no-ball counts as a batter ball faced, while a wide does not', () => {
  const teams = {
    india: [{ name: 'A Batter', team: 'India', role: 'batter' }],
    australia: [{ name: 'Bowler', team: 'Australia', role: 'bowler' }]
  };
  const scorecards = createMatchScorecards([
    { innings: 1, batter: 'A Batter', bowler: 'Bowler', runs: 0, extras: 1, extra_type: 'wide', wicket: 0, legal: 0, over_number: 0 },
    { innings: 1, batter: 'A Batter', bowler: 'Bowler', runs: 0, extras: 1, extra_type: 'no-ball', wicket: 0, legal: 0, over_number: 0 }
  ], teams, 1);

  assert.equal(scorecards[0].batting[0].balls, 1);
});

test('active incoming batter is not out before facing a delivery and innings overs are shown', () => {
  const batting = teams.India;
  const bowling = teams.Australia;
  const scorecards = createMatchScorecards([{
    innings: 1,
    batter: batting[0].name,
    bowler: bowling.find(player => player.role === 'bowler').name,
    runs: 0,
    extras: 0,
    extra_type: null,
    wicket: 1,
    wicket_type: 'caught',
    legal: 1,
    over_number: 0
  }], { firstInnings: batting, secondInnings: bowling }, 1, {
    1: [batting[2].name, batting[1].name]
  });
  const firstInnings = scorecards[0];

  assert.equal(firstInnings.overs, '0.1');
  assert.equal(firstInnings.batting.find(player => player.name === batting[0].name).status, 'out');
  assert.equal(firstInnings.batting.find(player => player.name === batting[2].name).status, 'not out');
  assert.equal(firstInnings.batting.find(player => player.name === batting[2].name).balls, 0);
});

test('a different fixture keeps its own batting XI and bowling team in both innings', () => {
  const selected = teamsForMatch(demoFixtures.find(fixture => fixture.id === 'eng-pak'));
  const scorecards = createMatchScorecards([], selected, 2);
  assert.equal(scorecards[0].battingTeam, 'England');
  assert.equal(scorecards[0].bowlingTeam, 'Pakistan');
  assert.equal(scorecards[0].batting.length, 11);
  assert.equal(scorecards[0].bowling.length, teams.Pakistan.filter(player =>
    player.role === 'bowler' || player.role === 'bowling_all_rounder'
  ).length);
  assert.equal(scorecards[1].battingTeam, 'Pakistan');
  assert.equal(scorecards[1].bowlingTeam, 'England');
  assert.equal(scorecards[1].batting.length, 11);
});
