import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { WebSocketServer, WebSocket } from 'ws';
import crypto from 'node:crypto';
import { createServer } from 'node:http';
import { db } from './db.js';
import { commentary, moderate, answerQuestion } from './ai.js';
import { createMatchScorecards } from './scorecard.js';
import { teamsForMatch } from './teams.js';
import { canSimulateMatch, createMatchResult, isMatchComplete, isValidWicketDelivery, nextInnings } from './match.js';
import { fixturesForDate, isValidScheduleDate } from './schedule.js';
import { completeMatchCycle, isCycleRestartDue, startNextMatchCycle } from './cycle.js';

const app=express(), server=createServer(app), PORT=Number(process.env.PORT||4000), SECRET=process.env.JWT_SECRET||'dev-only-change-this-secret';
app.use(helmet({crossOriginResourcePolicy:false})); app.use(cors({origin:process.env.CLIENT_ORIGIN?.split(',')||true})); app.use(express.json({limit:'20kb'}));
const authLimiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false});
const chatLimiter=rateLimit({windowMs:10*1000,limit:5,standardHeaders:true,legacyHeaders:false,keyGenerator:(req)=>req.user?.id||req.ip});
const signToken=u=>jwt.sign({sub:u.id,role:u.role},SECRET,{expiresIn:'7d'});
function requireAuth(req,res,next){const token=req.headers.authorization?.replace(/^Bearer\s+/i,'');if(!token)return res.status(401).json({error:'Authentication required'});try{const p=jwt.verify(token,SECRET);const u=db.prepare('SELECT id,email,name,role FROM users WHERE id=?').get(p.sub);if(!u)return res.status(401).json({error:'Invalid session'});req.user=u;next();}catch{return res.status(401).json({error:'Invalid or expired token'});}}
const requireAdmin=(req,res,next)=>req.user?.role==='admin'?next():res.status(403).json({error:'Admin access required'});
const matchById = matchId => db.prepare('SELECT * FROM matches WHERE id=?').get(matchId);
const simulatorStates=new Map();
const getStats = matchId => {
 const match=matchById(matchId);
 if(!match)return null;
 const persistedResult=match.result?JSON.parse(match.result):null;
 const ballInnings=db.prepare('SELECT COALESCE(MAX(innings),1) innings FROM balls WHERE match_id=? AND cycle_id=?').get(matchId,match.cycle).innings;
 const allBalls=db.prepare('SELECT * FROM balls WHERE match_id=? AND cycle_id=? ORDER BY seq').all(matchId,match.cycle);
 const matchTeams=teamsForMatch(match);
 const state=simulatorStates.get(matchId);
 const battingTeam=ballInnings%2===1?matchTeams.firstInnings:matchTeams.secondInnings;
 const activeBatters=state?.innings===ballInnings
  ?[battingTeam[state.striker]?.name,battingTeam[state.nonStriker]?.name].filter(Boolean)
  :[];
 const generatedScorecards=createMatchScorecards(allBalls,matchTeams,ballInnings,{[ballInnings]:activeBatters});
 const scorecards=persistedResult?.scorecards?.length?persistedResult.scorecards:generatedScorecards;
 const innings=scorecards.length;
 const rows=allBalls.filter(b=>b.innings===innings);
 const rowRuns=rows.reduce((s,b)=>s+b.runs+b.extras,0),rowWickets=rows.reduce((s,b)=>s+b.wicket,0),rowLegal=rows.filter(b=>b.legal).length;
 const bat={};for(const b of rows)bat[b.batter]=(bat[b.batter]||0)+b.runs;
 const top=Object.entries(bat).sort((a,b)=>b[1]-a[1])[0];
 const finalInnings=scorecards.find(card=>card.innings===innings);
 const completedFixture=match.status==='COMPLETED'&&persistedResult?.scorecards?.length;
 const runs=completedFixture?finalInnings.runs:rowRuns;
 const wickets=completedFixture?finalInnings.wickets:rowWickets;
 const legal=completedFixture?Number(finalInnings.overs.split('.')[0])*6+Number(finalInnings.overs.split('.')[1]):rowLegal;
 const overs=completedFixture?finalInnings.overs:`${Math.floor(legal/6)}.${legal%6}`;
 const runRate=legal?(runs/(legal/6)).toFixed(2):'0.00';
 const history=db.prepare('SELECT cycle_id,result,completed_at FROM match_history WHERE match_id=? ORDER BY cycle_id DESC').all(matchId).map(row=>({...row,result:JSON.parse(row.result)}));
 const topScorer=completedFixture
  ?[...finalInnings.batting].sort((a,b)=>b.runs-a.runs)[0]
  :top?{name:top[0],runs:top[1]}:null;
 return {cycle:match.cycle,innings,runs,wickets,legalBalls:legal,overs,runRate,topScorer:topScorer?.name?{name:topScorer.name,runs:topScorer.runs}:topScorer,scorecards,result:persistedResult,restartAt:match.restart_at,history};
};
const clients=new Map();
function send(ws,payload){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(payload));}
function broadcast(matchId,payload){for(const ws of clients.get(matchId)||[])send(ws,payload);}
function addClient(matchId,ws){if(!clients.has(matchId))clients.set(matchId,new Set());clients.get(matchId).add(ws);}
function removeClient(matchId,ws){clients.get(matchId)?.delete(ws);if(!clients.get(matchId)?.size)clients.delete(matchId);}
function ballDTO(b,dataSource){return {...b,data_source:dataSource,score:{...getStats(b.match_id)}};}

app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',authLimiter,async(req,res)=>{const {email,password,name}=req.body||{};if(!email||!password||!name||!/^\S+@\S+\.\S+$/.test(email)||String(password).length<8||String(name).trim().length<2)return res.status(400).json({error:'Enter a valid name, email and password (8+ characters).'});try{const user={id:crypto.randomUUID(),email:String(email).trim().toLowerCase(),name:String(name).trim(),role:'fan'};db.prepare('INSERT INTO users(id,email,password_hash,name,role) VALUES(?,?,?,?,?)').run(user.id,user.email,await bcrypt.hash(password,10),user.name,user.role);res.status(201).json({token:signToken(user),user});}catch(e){res.status(409).json({error:'An account with this email already exists.'});}});
app.post('/api/auth/login',authLimiter,async(req,res)=>{const {email,password}=req.body||{};const u=db.prepare('SELECT * FROM users WHERE email=?').get(String(email||'').trim().toLowerCase());if(!u||!await bcrypt.compare(password||'',u.password_hash))return res.status(401).json({error:'Incorrect email or password.'});const user={id:u.id,email:u.email,name:u.name,role:u.role};res.json({token:signToken(user),user});});
app.get('/api/auth/me',requireAuth,(req,res)=>res.json({user:req.user}));
app.get('/api/matches',(req,res)=>{const date=String(req.query.date||new Date().toISOString().slice(0,10));if(!isValidScheduleDate(date))return res.status(400).json({error:'Date must use YYYY-MM-DD format.'});const matches=fixturesForDate(db.prepare('SELECT * FROM matches ORDER BY scheduled_at,id').all(),date).sort((a,b)=>({LIVE:0,UPCOMING:1,COMPLETED:2}[a.status]??3)-({LIVE:0,UPCOMING:1,COMPLETED:2}[b.status]??3)||a.scheduled_at.localeCompare(b.scheduled_at)||a.id.localeCompare(b.id)).map(m=>({...m,score:getStats(m.id)}));res.json({date,matches});});
app.get('/api/matches/:id', (req,res)=>{const m=db.prepare('SELECT * FROM matches WHERE id=?').get(req.params.id);if(!m)return res.status(404).json({error:'Match not found'});res.json({match:{...m,score:getStats(m.id)}});});
app.get('/api/matches/:id/balls',(req,res)=>{const m=matchById(req.params.id);if(!m)return res.status(404).json({error:'Match not found'});const since=Math.max(0,Number(req.query.since)||0);const balls=db.prepare('SELECT * FROM balls WHERE match_id=? AND cycle_id=? AND seq>? ORDER BY seq ASC LIMIT 500').all(req.params.id,m.cycle,since);res.json({balls:balls.map(b=>ballDTO(b,m.data_source))});});
app.post('/api/matches/:id/predictions',requireAuth,(req,res)=>{const body=req.body||{};const match=matchById(req.params.id);if(!match)return res.status(404).json({error:'Match not found'});if(match.id!=='demo'||match.status!=='LIVE')return res.status(409).json({error:'Predictions are available for the live demo match only.'});const innings=Number(body.innings??getStats(req.params.id).innings);const {over,bucket}=body;if(!Number.isInteger(innings)||innings<1||!Number.isInteger(Number(over))||Number(over)<0||!['0-5','6-10','11+'].includes(bucket))return res.status(400).json({error:'Choose a valid over and runs bucket.'});const current=db.prepare('SELECT COUNT(*) n FROM balls WHERE match_id=? AND cycle_id=? AND innings=? AND legal=1').get(req.params.id,match.cycle,innings).n;const nextOver=current===0?0:Math.floor((current-1)/6)+1;if(current>=120||Number(over)!==nextOver)return res.status(409).json({error:'Predictions are only open for the next over and lock when it starts.'});try{db.prepare('INSERT INTO predictions(user_id,match_id,cycle_id,innings,over_number,bucket) VALUES(?,?,?,?,?,?)').run(req.user.id,req.params.id,match.cycle,innings,Number(over),bucket);res.status(201).json({message:'Prediction saved',prediction:{cycle:match.cycle,innings,over:Number(over),bucket}});}catch{res.status(409).json({error:'You have already predicted this over.'});}});
app.get('/api/matches/:id/leaderboard',(req,res)=>{const match=matchById(req.params.id);const rows=db.prepare(`SELECT u.id,u.name,COALESCE(SUM(p.points),0) points,COUNT(p.id) predictions FROM users u LEFT JOIN predictions p ON p.user_id=u.id AND p.match_id=? AND p.cycle_id=? WHERE u.role='fan' GROUP BY u.id ORDER BY points DESC,predictions DESC LIMIT 50`).all(req.params.id,match?.cycle??0);res.json({leaderboard:rows});});
app.post('/api/matches/:id/chat',requireAuth,chatLimiter,async(req,res)=>{const text=String(req.body?.text||'').trim();if(!text||text.length>280)return res.status(400).json({error:'Message must be 1–280 characters.'});if(!db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id))return res.status(404).json({error:'Match not found'});if(!await moderate(text))return res.status(422).json({error:'Message blocked by chat moderation.'});const result=db.prepare('INSERT INTO chat(user_id,match_id,text) VALUES(?,?,?)').run(req.user.id,req.params.id,text);const message=db.prepare('SELECT c.id,c.text,c.created_at,u.id user_id,u.name FROM chat c JOIN users u ON u.id=c.user_id WHERE c.id=?').get(result.lastInsertRowid);broadcast(req.params.id,{type:'chat',message});res.status(201).json({message});});
app.get('/api/matches/:id/chat',(_req,res)=>{const messages=db.prepare('SELECT c.id,c.text,c.created_at,u.id user_id,u.name FROM chat c JOIN users u ON u.id=c.user_id WHERE c.match_id=? ORDER BY c.id DESC LIMIT 40').all(_req.params.id).reverse();res.json({messages});});
app.post('/api/matches/:id/ask',requireAuth,async(req,res)=>{const question=String(req.body?.question||'').trim();if(!question||question.length>300)return res.status(400).json({error:'Enter a question (up to 300 characters).'});if(!db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id))return res.status(404).json({error:'Match not found'});const s=getStats(req.params.id);res.json({answer:await answerQuestion(question,s)});});
app.post('/api/matches/:id/simulate',requireAuth,requireAdmin,(req,res)=>{if(!canSimulateMatch(matchById(req.params.id)))return res.status(404).json({error:'Only the live demo match can be simulated.'});emitBall(req.params.id);res.json({message:'Demo delivery generated'});});

function bucketFor(r){return r<=5?'0-5':r<=10?'6-10':'11+';}
function finishMatch(matchId){
 const match=matchById(matchId),result=createMatchResult(getStats(matchId).scorecards);
 const restartAt=new Date(Date.now()+15000).toISOString();
 completeMatchCycle(db,matchId,match.cycle,result,restartAt);
 broadcast(matchId,{type:'matchCompleted',result,cycle:match.cycle,restartAt,score:getStats(matchId)});
}
function emitBall(matchId){
 const match=matchById(matchId);
 if(match?.id==='demo'&&match.status==='COMPLETED'){
  if(isCycleRestartDue(match)&&startNextMatchCycle(db,matchId,match.cycle)){
   simulatorStates.delete(matchId);
   broadcast(matchId,{type:'cycleStarted',cycle:match.cycle+1,score:getStats(matchId)});
  }
  return;
 }
 if(!canSimulateMatch(match))return;
 let stats=getStats(matchId),state=simulatorStates.get(matchId);
 if(!state){
  state={innings:stats.innings,striker:0,nonStriker:1,bowler:Math.floor(stats.legalBalls/6),dismissed:new Set()};
  simulatorStates.set(matchId,state);
 }
 const next=nextInnings(state.innings,stats.legalBalls,stats.wickets);
 if(next===null){finishMatch(matchId);return;}
 if(next!==state.innings){
  state={innings:next,striker:0,nonStriker:1,bowler:0,dismissed:new Set()};
  simulatorStates.set(matchId,state);
  db.prepare('UPDATE matches SET status=? WHERE id=?').run('LIVE',matchId);
  stats={legalBalls:0,wickets:0};
 }
 const matchTeams=teamsForMatch(match),battingTeam=state.innings%2===1?matchTeams.firstInnings:matchTeams.secondInnings,bowlingTeam=state.innings%2===1?matchTeams.secondInnings:matchTeams.firstInnings;
 const bowlingEligible=bowlingTeam.filter(player=>player.role==='bowler'||player.role==='bowling_all_rounder');
 const over=Math.floor(stats.legalBalls/6),ballNo=stats.legalBalls%6+1;state.striker%=battingTeam.length;state.nonStriker%=battingTeam.length;const outcomes=[0,0,1,1,2,3,4,4,6,0,1,2,0,1];let runs=outcomes[Math.floor(Math.random()*outcomes.length)],wicket=Math.random()<.045?1:0,extraType=null,extras=0,legal=1;
 if(Math.random()<.035){extraType='wide';extras=1;legal=0;runs=0;}else if(Math.random()<.018){extraType='no-ball';extras=1;legal=0;runs=0;}
 if(!isValidWicketDelivery({legal,extraType}))wicket=0;
 const batter=battingTeam[state.striker].name,bowl=bowlingEligible[state.bowler%bowlingEligible.length].name;const seq=db.prepare('SELECT COALESCE(MAX(seq),0)+1 n FROM balls WHERE match_id=?').get(matchId).n;
 const info={match_id:matchId,seq,cycle_id:match.cycle,innings:state.innings,over_number:over,ball_in_over:ballNo,batter,bowler:bowl,runs,extras,extra_type:extraType,wicket,wicket_type:wicket?'caught':null,legal};
 db.prepare("INSERT INTO balls(match_id,seq,cycle_id,innings,over_number,ball_in_over,batter,bowler,runs,extras,extra_type,wicket,wicket_type,legal,commentary) VALUES(@match_id,@seq,@cycle_id,@innings,@over_number,@ball_in_over,@batter,@bowler,@runs,@extras,@extra_type,@wicket,@wicket_type,@legal,'Commentary incoming…')").run(info);
 // Lock predictions as soon as the first delivery of an over is recorded.
 if(ballNo===1)db.prepare('UPDATE predictions SET locked=1 WHERE match_id=? AND cycle_id=? AND innings=? AND over_number=?').run(matchId,match.cycle,state.innings,over);
 if(legal){
  if(wicket){
   state.dismissed.add(state.striker);
   const replacement=battingTeam.findIndex((_,index)=>index!==state.nonStriker&&!state.dismissed.has(index));
   if(replacement!==-1)state.striker=replacement;
  }else if(runs%2)[state.striker,state.nonStriker]=[state.nonStriker,state.striker];
  if(ballNo===6){[state.striker,state.nonStriker]=[state.nonStriker,state.striker];state.bowler++;}
 }
 const saved=db.prepare('SELECT * FROM balls WHERE match_id=? AND seq=?').get(matchId,seq);broadcast(matchId,{type:'ball',...ballDTO(saved,match.data_source)});
 if(legal&&ballNo===6){const overBalls=db.prepare('SELECT runs,extras FROM balls WHERE match_id=? AND cycle_id=? AND innings=? AND over_number=?').all(matchId,match.cycle,state.innings,over);const total=overBalls.reduce((s,b)=>s+b.runs+b.extras,0),actual=bucketFor(total);const preds=db.prepare('SELECT id,bucket FROM predictions WHERE match_id=? AND cycle_id=? AND innings=? AND over_number=?').all(matchId,match.cycle,state.innings,over);for(const p of preds){const score=p.bucket===actual?10:(Math.abs(['0-5','6-10','11+'].indexOf(p.bucket)-['0-5','6-10','11+'].indexOf(actual))===1?3:0);db.prepare('UPDATE predictions SET points=?,locked=1 WHERE id=?').run(score,p.id);}broadcast(matchId,{type:'leaderboard',leaderboard:db.prepare(`SELECT u.id,u.name,COALESCE(SUM(p.points),0) points FROM users u LEFT JOIN predictions p ON p.user_id=u.id AND p.match_id=? AND p.cycle_id=? WHERE u.role='fan' GROUP BY u.id ORDER BY points DESC LIMIT 20`).all(matchId,match.cycle)});}
 const afterDelivery=getStats(matchId);
 if(isMatchComplete(afterDelivery.scorecards,state.innings,afterDelivery.legalBalls,afterDelivery.wickets))finishMatch(matchId);
 // AI is deliberately asynchronous: the delivery is already persisted and broadcast.
 commentary({...info}).then(line=>{const updated=db.prepare('UPDATE balls SET commentary=? WHERE match_id=? AND seq=? AND cycle_id=?').run(line,matchId,seq,match.cycle);if(updated.changes&&matchById(matchId).cycle===match.cycle)broadcast(matchId,{type:'commentary',seq,commentary:line});});
}
const wss=new WebSocketServer({noServer:true});
server.on('upgrade',(req,socket,head)=>{const url=new URL(req.url,'http://localhost');if(url.pathname!=='/ws'){socket.destroy();return;}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',(ws,req)=>{const url=new URL(req.url,'http://localhost'),matchId=url.searchParams.get('matchId')||'demo',since=Math.max(0,Number(url.searchParams.get('since'))||0),match=matchById(matchId);if(!match){send(ws,{type:'error',error:'Match not found'});ws.close();return;}
 // Replay synchronously BEFORE joining the live fan-out set; this prevents a live ball overtaking replay.
 const missed=db.prepare('SELECT * FROM balls WHERE match_id=? AND cycle_id=? AND seq>? ORDER BY seq ASC').all(matchId,match.cycle,since);for(const b of missed)send(ws,{type:'ball',...ballDTO(b,match.data_source),replay:true});addClient(matchId,ws);send(ws,{type:'connected',matchId,cycle:match.cycle,lastSeq:missed.at(-1)?.seq||since});ws.on('close',()=>removeClient(matchId,ws));ws.on('error',()=>removeClient(matchId,ws));});
server.listen(PORT,()=>{console.log(`Krikbuzz API + WS running on http://localhost:${PORT}`);setInterval(()=>emitBall('demo'),2500);});
