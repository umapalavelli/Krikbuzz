function battingCard(balls, players, activeBatters = []) {
  const scores = new Map(players.map(name => [name, {
    name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    dismissed: false,
    appeared: false
  }]));

  for (const ball of balls) {
    const player = scores.get(ball.batter);
    if (!player) continue;

    player.appeared = true;
    player.runs += ball.runs;
    if (ball.extra_type !== 'wide') player.balls++;
    if (ball.runs === 4) player.fours++;
    if (ball.runs === 6) player.sixes++;
    if (ball.wicket) player.dismissed = true;
  }

  const active = new Set(activeBatters);
  return [...scores.values()].map(({ dismissed, appeared, ...player }) => ({
    ...player,
    strikeRate: player.balls ? (player.runs * 100 / player.balls).toFixed(2) : '0.00',
    status: dismissed ? 'out' : appeared || active.has(player.name) ? 'not out' : 'yet to bat'
  }));
}

function bowlingCard(balls, players) {
  const figures = new Map(players.map(name => [name, {
    name,
    legalBalls: 0,
    maidens: 0,
    runs: 0,
    wickets: 0,
    overRuns: new Map()
  }]));

  for (const ball of balls) {
    const player = figures.get(ball.bowler);
    if (!player) continue;

    const conceded = ball.runs + (
      ball.extra_type === 'wide' || ball.extra_type === 'no-ball' ? ball.extras : 0
    );
    player.runs += conceded;
    player.wickets += ball.wicket && ball.wicket_type !== 'run out' ? 1 : 0;
    player.overRuns.set(
      ball.over_number,
      (player.overRuns.get(ball.over_number) || 0) + conceded
    );
    if (ball.legal) player.legalBalls++;
  }

  return [...figures.values()].map(({ overRuns, ...player }) => {
    const oversCompleted = Math.floor(player.legalBalls / 6);
    const partialBalls = player.legalBalls % 6;
    const maidens = [...overRuns.entries()].filter(([over, runs]) =>
      runs === 0 && balls.filter(ball => ball.bowler === player.name &&
        ball.over_number === over && ball.legal).length === 6
    ).length;
    return {
      name: player.name,
      overs: `${oversCompleted}.${partialBalls}`,
      maidens,
      runs: player.runs,
      wickets: player.wickets,
      economy: player.legalBalls
        ? (player.runs / (player.legalBalls / 6)).toFixed(2)
        : '0.00'
    };
  });
}

export function createScorecards(inningsBalls, battingPlayers, bowlingPlayers, innings, activeBatters = []) {
  const bowlingEligible = bowlingPlayers.filter(player =>
    player.role === 'bowler' || player.role === 'bowling_all_rounder'
  );
  const legalBalls = inningsBalls.filter(ball => ball.legal).length;
  return {
    innings,
    battingTeam: battingPlayers[0]?.team || '',
    bowlingTeam: bowlingPlayers[0]?.team || '',
    runs: inningsBalls.reduce((total, ball) => total + ball.runs + ball.extras, 0),
    wickets: inningsBalls.reduce((total, ball) => total + ball.wicket, 0),
    legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    activeBatters,
    batting: battingCard(inningsBalls, battingPlayers.map(player => player.name), activeBatters),
    bowling: bowlingCard(inningsBalls, bowlingEligible.map(player => player.name))
  };
}

export function createMatchScorecards(balls, teams, inningsCount, activeBattersByInnings = {}) {
  const firstInningsTeam = teams.firstInnings || teams.india;
  const secondInningsTeam = teams.secondInnings || teams.australia;
  return Array.from({ length: inningsCount }, (_, index) => {
    const innings = index + 1;
    const battingTeam = innings % 2 === 1 ? firstInningsTeam : secondInningsTeam;
    const bowlingTeam = innings % 2 === 1 ? secondInningsTeam : firstInningsTeam;
    const inningsBalls = balls.filter(ball => ball.innings === innings);
    return createScorecards(inningsBalls, battingTeam, bowlingTeam, innings, activeBattersByInnings[innings] || []);
  });
}
