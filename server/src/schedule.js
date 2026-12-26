import { demoFixtures } from './teams.js';

export const completedDemoResult = {
  winner: 'England',
  margin: '18 runs',
  innings: [
    { team: 'England', runs: 162, wickets: 6 },
    { team: 'Pakistan', runs: 144, wickets: 9 }
  ],
  scorecards: [
    {
      innings: 1,
      battingTeam: 'England',
      bowlingTeam: 'Pakistan',
      runs: 162,
      wickets: 6,
      overs: '20.0',
      extras: { total: 13, wides: 8, noBalls: 5, byes: 0, legByes: 0 },
      batting: [
        { name: 'Jos Buttler', runs: 42, balls: 28, fours: 4, sixes: 2, strikeRate: '150.00', status: 'out' },
        { name: 'Phil Salt', runs: 25, balls: 17, fours: 3, sixes: 1, strikeRate: '147.06', status: 'out' },
        { name: 'Harry Brook', runs: 31, balls: 22, fours: 2, sixes: 1, strikeRate: '140.91', status: 'out' },
        { name: 'Liam Livingstone', runs: 18, balls: 11, fours: 1, sixes: 1, strikeRate: '163.64', status: 'out' },
        { name: 'Ben Stokes', runs: 9, balls: 7, fours: 1, sixes: 0, strikeRate: '128.57', status: 'out' },
        { name: 'Moeen Ali', runs: 12, balls: 6, fours: 0, sixes: 1, strikeRate: '200.00', status: 'out' },
        { name: 'Sam Curran', runs: 8, balls: 4, fours: 0, sixes: 1, strikeRate: '200.00', status: 'not out' },
        { name: 'Jofra Archer', runs: 4, balls: 3, fours: 0, sixes: 0, strikeRate: '133.33', status: 'not out' },
        { name: 'Adil Rashid', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: '0.00', status: 'yet to bat' },
        { name: 'Mark Wood', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: '0.00', status: 'yet to bat' },
        { name: 'Reece Topley', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: '0.00', status: 'yet to bat' }
      ],
      bowling: [
        { name: 'Iftikhar Ahmed', overs: '4.0', maidens: 0, runs: 38, wickets: 1, economy: '9.50' },
        { name: 'Shadab Khan', overs: '4.0', maidens: 0, runs: 29, wickets: 2, economy: '7.25' },
        { name: 'Imad Wasim', overs: '4.0', maidens: 0, runs: 32, wickets: 1, economy: '8.00' },
        { name: 'Shaheen Afridi', overs: '4.0', maidens: 0, runs: 31, wickets: 1, economy: '7.75' },
        { name: 'Naseem Shah', overs: '4.0', maidens: 0, runs: 32, wickets: 1, economy: '8.00' }
      ]
    },
    {
      innings: 2,
      battingTeam: 'Pakistan',
      bowlingTeam: 'England',
      runs: 144,
      wickets: 9,
      overs: '20.0',
      extras: { total: 14, wides: 9, noBalls: 5, byes: 0, legByes: 0 },
      batting: [
        { name: 'Babar Azam', runs: 35, balls: 27, fours: 3, sixes: 1, strikeRate: '129.63', status: 'out' },
        { name: 'Mohammad Rizwan', runs: 28, balls: 22, fours: 2, sixes: 1, strikeRate: '127.27', status: 'out' },
        { name: 'Fakhar Zaman', runs: 19, balls: 14, fours: 1, sixes: 1, strikeRate: '135.71', status: 'out' },
        { name: 'Iftikhar Ahmed', runs: 16, balls: 11, fours: 1, sixes: 1, strikeRate: '145.45', status: 'out' },
        { name: 'Shadab Khan', runs: 8, balls: 7, fours: 0, sixes: 0, strikeRate: '114.29', status: 'out' },
        { name: 'Imad Wasim', runs: 4, balls: 5, fours: 0, sixes: 0, strikeRate: '80.00', status: 'out' },
        { name: 'Shaheen Afridi', runs: 7, balls: 5, fours: 0, sixes: 0, strikeRate: '140.00', status: 'out' },
        { name: 'Naseem Shah', runs: 5, balls: 4, fours: 0, sixes: 0, strikeRate: '125.00', status: 'out' },
        { name: 'Haris Rauf', runs: 3, balls: 3, fours: 0, sixes: 0, strikeRate: '100.00', status: 'out' },
        { name: 'Abrar Ahmed', runs: 0, balls: 1, fours: 0, sixes: 0, strikeRate: '0.00', status: 'not out' },
        { name: 'Saim Ayub', runs: 5, balls: 3, fours: 0, sixes: 0, strikeRate: '166.67', status: 'not out' }
      ],
      bowling: [
        { name: 'Liam Livingstone', overs: '4.0', maidens: 0, runs: 28, wickets: 2, economy: '7.00' },
        { name: 'Sam Curran', overs: '4.0', maidens: 0, runs: 31, wickets: 2, economy: '7.75' },
        { name: 'Adil Rashid', overs: '4.0', maidens: 0, runs: 25, wickets: 2, economy: '6.25' },
        { name: 'Jofra Archer', overs: '4.0', maidens: 0, runs: 30, wickets: 1, economy: '7.50' },
        { name: 'Mark Wood', overs: '4.0', maidens: 0, runs: 30, wickets: 2, economy: '7.50' }
      ]
    }
  ]
};

function utcSlot(date, hour, minute = 0) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute)).toISOString();
}

export function createDailyFixtures(now = new Date()) {
  const slots = {
    'demo': { status: 'LIVE', hour: 12, minute: 0, result: null },
    'eng-pak': { status: 'COMPLETED', hour: 9, minute: 30, result: completedDemoResult },
    'coast-highland': { status: 'UPCOMING', hour: 17, minute: 0, result: null },
    'desert-forest': { status: 'UPCOMING', hour: 20, minute: 0, result: null }
  };

  return demoFixtures.map(fixture => ({
    ...fixture,
    status: slots[fixture.id].status,
    scheduled_at: utcSlot(now, slots[fixture.id].hour, slots[fixture.id].minute),
    data_source: 'synthetic',
    result: slots[fixture.id].result
  }));
}

export function isValidScheduleDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function fixturesForDate(fixtures, date) {
  if (!isValidScheduleDate(date)) {
    throw new TypeError('Date must use YYYY-MM-DD format.');
  }
  return fixtures.filter(fixture => fixture.scheduled_at?.slice(0, 10) === date);
}

export function archiveObsoleteFixtures(db, fixtures) {
  const activeIds = new Set(fixtures.map(fixture => fixture.id));
  const archive = db.prepare("UPDATE matches SET status='ARCHIVED',scheduled_at=NULL WHERE id=?");
  db.transaction(() => {
    for (const row of db.prepare('SELECT id FROM matches').all()) {
      if (!activeIds.has(row.id)) archive.run(row.id);
    }
  })();
}
