import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchScorecards } from '../src/scorecard.js';

test('both innings include all 11 batters and bowlers, including players with no figures', () => {
  const india = Array.from({ length: 11 }, (_, i) => ({ name: `India ${i}`, team: 'India' }));
  const australia = Array.from({ length: 11 }, (_, i) => ({ name: `Australia ${i}`, team: 'Australia' }));
  const teams = { india, australia };
  const balls = [
    { innings: 1, batter: 'India 0', bowler: 'Australia 0', runs: 4, extras: 0, extra_type: null, wicket: 0, wicket_type: null, legal: 1, over_number: 0 },
    { innings: 1, batter: 'India 0', bowler: 'Australia 0', runs: 1, extras: 0, extra_type: null, wicket: 0, wicket_type: null, legal: 1, over_number: 0 },
    { innings: 1, batter: 'India 1', bowler: 'Australia 0', runs: 0, extras: 1, extra_type: 'wide', wicket: 0, wicket_type: null, legal: 0, over_number: 0 },
    { innings: 1, batter: 'India 1', bowler: 'Australia 0', runs: 6, extras: 0, extra_type: null, wicket: 1, wicket_type: 'caught', legal: 1, over_number: 0 }
  ];

  const [first, second] = createMatchScorecards(balls, teams, 2);
  assert.equal(first.batting.length, 11);
  assert.equal(first.bowling.length, 11);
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
  assert.equal(second.bowling.length, 11);
});

test('no-ball counts as a batter ball faced, while a wide does not', () => {
  const teams = {
    india: [{ name: 'A Batter', team: 'India' }],
    australia: [{ name: 'Bowler', team: 'Australia' }]
  };
  const scorecards = createMatchScorecards([
    { innings: 1, batter: 'A Batter', bowler: 'Bowler', runs: 0, extras: 1, extra_type: 'wide', wicket: 0, legal: 0, over_number: 0 },
    { innings: 1, batter: 'A Batter', bowler: 'Bowler', runs: 0, extras: 1, extra_type: 'no-ball', wicket: 0, legal: 0, over_number: 0 }
  ], teams, 1);

  assert.equal(scorecards[0].batting[0].balls, 1);
});
