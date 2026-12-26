export function nextInnings(currentInnings, legalBalls, wickets) {
  if (legalBalls < 120 && wickets < 10) return currentInnings;
  return currentInnings === 1 ? 2 : null;
}

export function isMatchComplete(scorecards, currentInnings, legalBalls, wickets) {
  if (currentInnings !== 2 || scorecards.length < 2) return false;
  return scorecards[1].runs > scorecards[0].runs || nextInnings(2, legalBalls, wickets) === null;
}

export function isValidWicketDelivery({ legal, extraType }) {
  return legal === 1 && extraType === null;
}

export function createMatchResult(scorecards) {
  if (scorecards.length < 2) return null;
  const [first, second] = scorecards;
  const innings = scorecards.map(({ battingTeam, runs, wickets }) => ({
    team: battingTeam,
    runs,
    wickets
  }));
  if (first.runs === second.runs) {
    return { winner: null, margin: 'Match tied', innings };
  }

  const winner = first.runs > second.runs ? first : second;
  const secondInningsWon = winner === second;
  return {
    winner: winner.battingTeam,
    margin: secondInningsWon ? `${10 - second.wickets} wickets` : `${first.runs - second.runs} runs`,
    innings
  };
}

export function canSimulateMatch(match) {
  return match?.id === 'demo' && match.status === 'LIVE';
}
