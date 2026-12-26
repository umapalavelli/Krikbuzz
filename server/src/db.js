import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { archiveObsoleteFixtures, createDailyFixtures } from './schedule.js';

export const db = new Database(process.env.DB_FILE || 'krikbuzz.db');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'fan',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY,title TEXT NOT NULL,team_a TEXT NOT NULL,team_b TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'UPCOMING',result TEXT,restart_at TEXT,scheduled_at TEXT,data_source TEXT NOT NULL DEFAULT 'synthetic',cycle INTEGER NOT NULL DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS balls(id INTEGER PRIMARY KEY AUTOINCREMENT,match_id TEXT NOT NULL,seq INTEGER NOT NULL,cycle_id INTEGER NOT NULL DEFAULT 1,innings INTEGER NOT NULL,over_number INTEGER NOT NULL,ball_in_over INTEGER NOT NULL,batter TEXT NOT NULL,bowler TEXT NOT NULL,runs INTEGER NOT NULL,extras INTEGER NOT NULL DEFAULT 0,extra_type TEXT, wicket INTEGER NOT NULL DEFAULT 0,wicket_type TEXT,legal INTEGER NOT NULL DEFAULT 1,commentary TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(match_id,seq),FOREIGN KEY(match_id) REFERENCES matches(id));
CREATE TABLE IF NOT EXISTS predictions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,match_id TEXT NOT NULL,cycle_id INTEGER NOT NULL DEFAULT 1,innings INTEGER NOT NULL,over_number INTEGER NOT NULL,bucket TEXT NOT NULL,points INTEGER NOT NULL DEFAULT 0,locked INTEGER NOT NULL DEFAULT 0,UNIQUE(user_id,match_id,cycle_id,innings,over_number),FOREIGN KEY(user_id) REFERENCES users(id));
CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL,match_id TEXT NOT NULL,text TEXT NOT NULL,created_at TEXT DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id));
CREATE TABLE IF NOT EXISTS match_history(match_id TEXT NOT NULL,cycle_id INTEGER NOT NULL,result TEXT NOT NULL,completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(match_id,cycle_id));
`);
const addColumn = (table, name, definition) => {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(column => column.name === name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
};
addColumn('matches', 'result', 'TEXT');
addColumn('matches', 'restart_at', 'TEXT');
addColumn('matches', 'scheduled_at', 'TEXT');
addColumn('matches', 'data_source', "TEXT NOT NULL DEFAULT 'synthetic'");
addColumn('matches', 'cycle', 'INTEGER NOT NULL DEFAULT 1');
addColumn('balls', 'cycle_id', 'INTEGER NOT NULL DEFAULT 1');
if (!db.prepare('PRAGMA table_info(predictions)').all().some(column => column.name === 'cycle_id')) {
  db.transaction(() => {
    db.exec(`CREATE TABLE predictions_new(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      match_id TEXT NOT NULL,
      cycle_id INTEGER NOT NULL DEFAULT 1,
      innings INTEGER NOT NULL,
      over_number INTEGER NOT NULL,
      bucket TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      locked INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id,match_id,cycle_id,innings,over_number),
      FOREIGN KEY(user_id) REFERENCES users(id)
    )`);
    db.exec(`INSERT INTO predictions_new(id,user_id,match_id,cycle_id,innings,over_number,bucket,points,locked)
      SELECT id,user_id,match_id,1,innings,over_number,bucket,points,locked FROM predictions`);
    db.exec('DROP TABLE predictions');
    db.exec('ALTER TABLE predictions_new RENAME TO predictions');
  })();
}
const adminEmail=(process.env.ADMIN_EMAIL||'admin@krikbuzz.local').toLowerCase();
if(!db.prepare('SELECT id FROM users WHERE email=?').get(adminEmail)) db.prepare('INSERT INTO users(id,email,password_hash,name,role) VALUES(?,?,?,?,?)').run(crypto.randomUUID(),adminEmail,bcrypt.hashSync(process.env.ADMIN_PASSWORD||'ChangeMe123!',10),'Krikbuzz Admin','admin');
const insertFixture = db.prepare(`INSERT INTO matches(id,title,team_a,team_b,status,result,scheduled_at,data_source)
  VALUES(@id,@title,@team_a,@team_b,@status,@result,@scheduled_at,@data_source)
  ON CONFLICT(id) DO UPDATE SET title=excluded.title,team_a=excluded.team_a,team_b=excluded.team_b,
  status=CASE WHEN matches.id='demo' AND matches.status='COMPLETED' THEN matches.status ELSE excluded.status END,
  result=CASE WHEN matches.id='demo' AND matches.status='COMPLETED' THEN matches.result ELSE excluded.result END,
  scheduled_at=excluded.scheduled_at,data_source=excluded.data_source`);
archiveObsoleteFixtures(db, createDailyFixtures());
for (const fixture of createDailyFixtures()) {
  if (fixture.id !== 'demo') {
    db.prepare(`UPDATE matches SET cycle=cycle+1
      WHERE id=? AND status='LIVE'
      AND EXISTS(SELECT 1 FROM balls WHERE balls.match_id=matches.id AND balls.cycle_id=matches.cycle)`).run(fixture.id);
  } else {
    const previousDemo = db.prepare('SELECT cycle,status,result FROM matches WHERE id=?').get('demo');
    if (previousDemo?.status === 'COMPLETED' && previousDemo.result) {
      db.prepare('INSERT OR IGNORE INTO match_history(match_id,cycle_id,result) VALUES(?,?,?)')
        .run('demo', previousDemo.cycle, previousDemo.result);
      db.prepare('UPDATE matches SET restart_at=COALESCE(restart_at,?) WHERE id=?')
        .run(new Date(Date.now() + 15000).toISOString(), 'demo');
    } else if (db.prepare("SELECT 1 FROM balls WHERE match_id='demo' AND cycle_id=? AND innings>2 LIMIT 1").get(previousDemo?.cycle ?? 1)) {
      db.prepare('UPDATE matches SET cycle=cycle+1 WHERE id=?').run('demo');
    }
  }
  insertFixture.run({ ...fixture, result: fixture.result ? JSON.stringify(fixture.result) : null });
}
