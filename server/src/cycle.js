export function completeMatchCycle(db, matchId, cycle, result, restartAt) {
  db.transaction(() => {
    db.prepare('INSERT OR REPLACE INTO match_history(match_id,cycle_id,result) VALUES(?,?,?)')
      .run(matchId, cycle, JSON.stringify(result));
    db.prepare('UPDATE matches SET status=?,result=?,restart_at=? WHERE id=? AND cycle=?')
      .run('COMPLETED', JSON.stringify(result), restartAt, matchId, cycle);
  })();
}

export function startNextMatchCycle(db, matchId, cycle) {
  const update = db.prepare(`UPDATE matches
    SET status='LIVE',result=NULL,restart_at=NULL,cycle=cycle+1
    WHERE id=? AND cycle=? AND status='COMPLETED'`);
  return update.run(matchId, cycle).changes === 1;
}

export function isCycleRestartDue(match, now = Date.now()) {
  const restartAt = Date.parse(match?.restart_at);
  return match?.status === 'COMPLETED' && Number.isFinite(restartAt) && restartAt <= now;
}
