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

const app=express(), server=createServer(app), PORT=Number(process.env.PORT||4000), SECRET=process.env.JWT_SECRET||'dev-only-change-this-secret';
const teams={
 india:['Rohit Sharma','Virat Kohli','Suryakumar Yadav','Hardik Pandya','Rishabh Pant','Shubman Gill','Ravindra Jadeja','Axar Patel','Jasprit Bumrah','Kuldeep Yadav','Mohammed Siraj'].map(name=>({name,team:'India'})),
 australia:['David Warner','Travis Head','Mitchell Marsh','Glenn Maxwell','Marcus Stoinis','Josh Inglis','Tim David','Pat Cummins','Mitchell Starc','Adam Zampa','Josh Hazlewood'].map(name=>({name,team:'Australia'}))
};
app.use(helmet({crossOriginResourcePolicy:false})); app.use(cors({origin:process.env.CLIENT_ORIGIN?.split(',')||true})); app.use(express.json({limit:'20kb'}));
const authLimiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false});
const chatLimiter=rateLimit({windowMs:10*1000,limit:5,standardHeaders:true,legacyHeaders:false,keyGenerator:(req)=>req.user?.id||req.ip});
const signToken=u=>jwt.sign({sub:u.id,role:u.role},SECRET,{expiresIn:'7d'});
function requireAuth(req,res,next){const token=req.headers.authorization?.replace(/^Bearer\s+/i,'');if(!token)return res.status(401).json({error:'Authentication required'});try{const p=jwt.verify(token,SECRET);const u=db.prepare('SELECT id,email,name,role FROM users WHERE id=?').get(p.sub);if(!u)return res.status(401).json({error:'Invalid session'});req.user=u;next();}catch{return res.status(401).json({error:'Invalid or expired token'});}}
const requireAdmin=(req,res,next)=>req.user?.role==='admin'?next():res.status(403).json({error:'Admin access required'});
const getStats=(matchId)=>{const innings=db.prepare('SELECT COALESCE(MAX(innings),1) innings FROM balls WHERE match_id=?').get(matchId).innings;const allBalls=db.prepare('SELECT * FROM balls WHERE match_id=? ORDER BY seq').all(matchId);const rows=allBalls.filter(b=>b.innings===innings);const runs=rows.reduce((s,b)=>s+b.runs+b.extras,0),wickets=rows.reduce((s,b)=>s+b.wicket,0),legal=rows.filter(b=>b.legal).length,overs=`${Math.floor(legal/6)}.${legal%6}`,runRate=legal?(runs/(legal/6)).toFixed(2):'0.00';const bat={};for(const b of rows)bat[b.batter]=(bat[b.batter]||0)+b.runs;const top=Object.entries(bat).sort((a,b)=>b[1]-a[1])[0];return {innings,runs,wickets,legalBalls:legal,overs,runRate,topScorer:top?{name:top[0],runs:top[1]}:null,scorecards:createMatchScorecards(allBalls,teams,innings)};};
const clients=new Map();
function send(ws,payload){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(payload));}
function broadcast(matchId,payload){for(const ws of clients.get(matchId)||[])send(ws,payload);}
function addClient(matchId,ws){if(!clients.has(matchId))clients.set(matchId,new Set());clients.get(matchId).add(ws);}
function removeClient(matchId,ws){clients.get(matchId)?.delete(ws);if(!clients.get(matchId)?.size)clients.delete(matchId);}
function ballDTO(b){return {...b,score:{...getStats(b.match_id)}};}

app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',authLimiter,async(req,res)=>{const {email,password,name}=req.body||{};if(!email||!password||!name||!/^\S+@\S+\.\S+$/.test(email)||String(password).length<8||String(name).trim().length<2)return res.status(400).json({error:'Enter a valid name, email and password (8+ characters).'});try{const user={id:crypto.randomUUID(),email:String(email).trim().toLowerCase(),name:String(name).trim(),role:'fan'};db.prepare('INSERT INTO users(id,email,password_hash,name,role) VALUES(?,?,?,?,?)').run(user.id,user.email,await bcrypt.hash(password,10),user.name,user.role);res.status(201).json({token:signToken(user),user});}catch(e){res.status(409).json({error:'An account with this email already exists.'});}});
app.post('/api/auth/login',authLimiter,async(req,res)=>{const {email,password}=req.body||{};const u=db.prepare('SELECT * FROM users WHERE email=?').get(String(email||'').trim().toLowerCase());if(!u||!await bcrypt.compare(password||'',u.password_hash))return res.status(401).json({error:'Incorrect email or password.'});const user={id:u.id,email:u.email,name:u.name,role:u.role};res.json({token:signToken(user),user});});
app.get('/api/auth/me',requireAuth,(req,res)=>res.json({user:req.user}));
app.get('/api/matches',(_req,res)=>{const matches=db.prepare('SELECT * FROM matches ORDER BY created_at DESC').all().map(m=>({...m,score:getStats(m.id)}));res.json({matches});});
app.get('/api/matches/:id', (req,res)=>{const m=db.prepare('SELECT * FROM matches WHERE id=?').get(req.params.id);if(!m)return res.status(404).json({error:'Match not found'});res.json({match:{...m,score:getStats(m.id)}});});
app.get('/api/matches/:id/balls',(req,res)=>{const m=db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id);if(!m)return res.status(404).json({error:'Match not found'});const since=Math.max(0,Number(req.query.since)||0);const balls=db.prepare('SELECT * FROM balls WHERE match_id=? AND seq>? ORDER BY seq ASC LIMIT 500').all(req.params.id,since);res.json({balls:balls.map(ballDTO)});});
app.post('/api/matches/:id/predictions',requireAuth,(req,res)=>{const body=req.body||{};const match=db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id);if(!match)return res.status(404).json({error:'Match not found'});const innings=Number(body.innings??getStats(req.params.id).innings);const {over,bucket}=body;if(!Number.isInteger(innings)||innings<1||!Number.isInteger(Number(over))||Number(over)<0||!['0-5','6-10','11+'].includes(bucket))return res.status(400).json({error:'Choose a valid over and runs bucket.'});const current=db.prepare('SELECT COUNT(*) n FROM balls WHERE match_id=? AND innings=? AND legal=1').get(req.params.id,innings).n;const nextOver=current===0?0:Math.floor((current-1)/6)+1;if(current>=120||Number(over)!==nextOver)return res.status(409).json({error:'Predictions are only open for the next over and lock when it starts.'});try{db.prepare('INSERT INTO predictions(user_id,match_id,innings,over_number,bucket) VALUES(?,?,?,?,?)').run(req.user.id,req.params.id,innings,Number(over),bucket);res.status(201).json({message:'Prediction saved',prediction:{innings,over:Number(over),bucket}});}catch{res.status(409).json({error:'You have already predicted this over.'});}});
app.get('/api/matches/:id/leaderboard',(req,res)=>{const rows=db.prepare(`SELECT u.id,u.name,COALESCE(SUM(p.points),0) points,COUNT(p.id) predictions FROM users u LEFT JOIN predictions p ON p.user_id=u.id AND p.match_id=? WHERE u.role='fan' GROUP BY u.id ORDER BY points DESC,predictions DESC LIMIT 50`).all(req.params.id);res.json({leaderboard:rows});});
app.post('/api/matches/:id/chat',requireAuth,chatLimiter,async(req,res)=>{const text=String(req.body?.text||'').trim();if(!text||text.length>280)return res.status(400).json({error:'Message must be 1–280 characters.'});if(!db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id))return res.status(404).json({error:'Match not found'});if(!await moderate(text))return res.status(422).json({error:'Message blocked by chat moderation.'});const result=db.prepare('INSERT INTO chat(user_id,match_id,text) VALUES(?,?,?)').run(req.user.id,req.params.id,text);const message=db.prepare('SELECT c.id,c.text,c.created_at,u.id user_id,u.name FROM chat c JOIN users u ON u.id=c.user_id WHERE c.id=?').get(result.lastInsertRowid);broadcast(req.params.id,{type:'chat',message});res.status(201).json({message});});
app.get('/api/matches/:id/chat',(_req,res)=>{const messages=db.prepare('SELECT c.id,c.text,c.created_at,u.id user_id,u.name FROM chat c JOIN users u ON u.id=c.user_id WHERE c.match_id=? ORDER BY c.id DESC LIMIT 40').all(_req.params.id).reverse();res.json({messages});});
app.post('/api/matches/:id/ask',requireAuth,async(req,res)=>{const question=String(req.body?.question||'').trim();if(!question||question.length>300)return res.status(400).json({error:'Enter a question (up to 300 characters).'});if(!db.prepare('SELECT id FROM matches WHERE id=?').get(req.params.id))return res.status(404).json({error:'Match not found'});const s=getStats(req.params.id);res.json({answer:await answerQuestion(question,s)});});
app.post('/api/matches/:id/simulate',requireAuth,requireAdmin,(req,res)=>{if(req.params.id!=='demo')return res.status(404).json({error:'Only the demo match is available.'});emitBall();res.json({message:'Demo delivery generated'});});

let striker=0,nonStriker=1,bowler=0,currentInnings=db.prepare('SELECT COALESCE(MAX(innings),1) innings FROM balls WHERE match_id=?').get('demo').innings;
function bucketFor(r){return r<=5?'0-5':r<=10?'6-10':'11+';}
function emitBall(){const matchId='demo';let state=getStats(matchId);if(state.legalBalls>=120){currentInnings=state.innings+1;striker=0;nonStriker=1;bowler=0;state={innings:currentInnings,runs:0,wickets:0,legalBalls:0,overs:'0.0',runRate:'0.00',topScorer:null,scorecards:createMatchScorecards(db.prepare('SELECT * FROM balls WHERE match_id=? ORDER BY seq').all(matchId),teams,currentInnings)};db.prepare('UPDATE matches SET status=? WHERE id=?').run('LIVE',matchId);}else if(state.innings!==currentInnings){currentInnings=state.innings;}
 const battingTeam=currentInnings%2===1?teams.india:teams.australia,bowlingTeam=currentInnings%2===1?teams.australia:teams.india;
 const over=Math.floor(state.legalBalls/6),ballNo=state.legalBalls%6+1;striker%=battingTeam.length;nonStriker%=battingTeam.length;const outcomes=[0,0,1,1,2,3,4,4,6,0,1,2,0,1];let runs=outcomes[Math.floor(Math.random()*outcomes.length)],wicket=Math.random()<.045?1:0,extraType=null,extras=0,legal=1;
 if(Math.random()<.035){extraType='wide';extras=1;legal=0;runs=0;}else if(Math.random()<.018){extraType='no-ball';extras=1;legal=0;runs=0;}
 const batter=battingTeam[striker].name,bowl=bowlingTeam[bowler%bowlingTeam.length].name;const seq=db.prepare('SELECT COALESCE(MAX(seq),0)+1 n FROM balls WHERE match_id=?').get(matchId).n;
 const info={match_id:matchId,seq,innings:currentInnings,over_number:over,ball_in_over:ballNo,batter,bowler:bowl,runs,extras,extra_type:extraType,wicket,wicket_type:wicket?'caught':null,legal};
 db.prepare("INSERT INTO balls(match_id,seq,innings,over_number,ball_in_over,batter,bowler,runs,extras,extra_type,wicket,wicket_type,legal,commentary) VALUES(@match_id,@seq,@innings,@over_number,@ball_in_over,@batter,@bowler,@runs,@extras,@extra_type,@wicket,@wicket_type,@legal,'Commentary incoming…')").run(info);
 // Lock predictions as soon as the first delivery of an over is recorded.
 if(ballNo===1)db.prepare('UPDATE predictions SET locked=1 WHERE match_id=? AND innings=? AND over_number=?').run(matchId,currentInnings,over);
 const saved=db.prepare('SELECT * FROM balls WHERE match_id=? AND seq=?').get(matchId,seq);broadcast(matchId,{type:'ball',...ballDTO(saved)});
 if(legal){if(runs%2) [striker,nonStriker]=[nonStriker,striker];if(wicket){striker=(striker+1)%battingTeam.length;}if(ballNo===6){[striker,nonStriker]=[nonStriker,striker];bowler++;}}
 if(legal&&ballNo===6){const overBalls=db.prepare('SELECT runs,extras FROM balls WHERE match_id=? AND innings=? AND over_number=?').all(matchId,currentInnings,over);const total=overBalls.reduce((s,b)=>s+b.runs+b.extras,0),actual=bucketFor(total);const preds=db.prepare('SELECT id,bucket FROM predictions WHERE match_id=? AND innings=? AND over_number=?').all(matchId,currentInnings,over);for(const p of preds){const score=p.bucket===actual?10:(Math.abs(['0-5','6-10','11+'].indexOf(p.bucket)-['0-5','6-10','11+'].indexOf(actual))===1?3:0);db.prepare('UPDATE predictions SET points=?,locked=1 WHERE id=?').run(score,p.id);}broadcast(matchId,{type:'leaderboard',leaderboard:db.prepare(`SELECT u.id,u.name,COALESCE(SUM(p.points),0) points FROM users u LEFT JOIN predictions p ON p.user_id=u.id AND p.match_id=? WHERE u.role='fan' GROUP BY u.id ORDER BY points DESC LIMIT 20`).all(matchId)});}
 // AI is deliberately asynchronous: the delivery is already persisted and broadcast.
 commentary({...info}).then(line=>{db.prepare('UPDATE balls SET commentary=? WHERE match_id=? AND seq=?').run(line,matchId,seq);broadcast(matchId,{type:'commentary',seq,commentary:line});});
}
const wss=new WebSocketServer({noServer:true});
server.on('upgrade',(req,socket,head)=>{const url=new URL(req.url,'http://localhost');if(url.pathname!=='/ws'){socket.destroy();return;}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));});
wss.on('connection',(ws,req)=>{const url=new URL(req.url,'http://localhost'),matchId=url.searchParams.get('matchId')||'demo',since=Math.max(0,Number(url.searchParams.get('since'))||0);if(!db.prepare('SELECT id FROM matches WHERE id=?').get(matchId)){send(ws,{type:'error',error:'Match not found'});ws.close();return;}
 // Replay synchronously BEFORE joining the live fan-out set; this prevents a live ball overtaking replay.
 const missed=db.prepare('SELECT * FROM balls WHERE match_id=? AND seq>? ORDER BY seq ASC').all(matchId,since);for(const b of missed)send(ws,{type:'ball',...ballDTO(b),replay:true});addClient(matchId,ws);send(ws,{type:'connected',matchId,lastSeq:missed.at(-1)?.seq||since});ws.on('close',()=>removeClient(matchId,ws));ws.on('error',()=>removeClient(matchId,ws));});
server.listen(PORT,()=>{console.log(`Krikbuzz API + WS running on http://localhost:${PORT}`);setInterval(emitBall,2500);});
