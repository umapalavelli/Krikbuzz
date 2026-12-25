function battingCard(balls, players) {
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

  return [...scores.values()].map(({ dismissed, appeared, ...player }) => ({
    ...player,
    strikeRate: player.balls ? (player.runs * 100 / player.balls).toFixed(2) : '0.00',
    status: dismissed ? 'out' : appeared ? 'not out' : 'yet to bat'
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

export function createScorecards(inningsBalls, battingPlayers, bowlingPlayers, innings) {
  return {
    innings,
    battingTeam: battingPlayers[0]?.team || '',
    bowlingTeam: bowlingPlayers[0]?.team || '',
    batting: battingCard(inningsBalls, battingPlayers.map(player => player.name)),
    bowling: bowlingCard(inningsBalls, bowlingPlayers.map(player => player.name))
  };
}

export function createMatchScorecards(balls, teams, inningsCount) {
  return Array.from({ length: inningsCount }, (_, index) => {
    const innings = index + 1;
    const battingTeam = innings % 2 === 1 ? teams.india : teams.australia;
    const bowlingTeam = innings % 2 === 1 ? teams.australia : teams.india;
    const inningsBalls = balls.filter(ball => ball.innings === innings);
    return createScorecards(inningsBalls, battingTeam, bowlingTeam, innings);
  });
}
