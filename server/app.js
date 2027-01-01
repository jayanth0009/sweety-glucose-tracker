import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {slots, validateReading, validateDate, validateSignup, ranges, summarize} from './domain.js';

export function makeApp(pool, secret) {
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must contain at least 32 bytes');
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit:'16kb'}));
  const route = (fn) => (req,res,next) => Promise.resolve(fn(req,res)).catch(next);
  const bad = (res,message,status=400) => res.status(status).json({error:message});
  const sign = user => jwt.sign({sub:String(user.id)},secret,{expiresIn:'8h',algorithm:'HS256'});
  app.post('/api/signup', route(async (req,res) => {
    const input = req.body || {};
    const error = validateSignup(input);
    if (error) return bad(res,error);
    const {name,email,password} = input;
    const hash = await bcrypt.hash(password,12);
    try {
      const {rows:[user]} = await pool.query(
        'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email',
        [name.trim(),email.trim().toLowerCase(),hash]);
      res.status(201).json({user, token:sign(user)});
    } catch(e) {
      if(e.code === '23505') return bad(res,'An account already exists for this email.',409);
      throw e;
    }
  }));
  app.post('/api/login', route(async (req,res) => {
    const {email,password} = req.body || {};
    if (typeof email!=='string'||typeof password!=='string'||Buffer.byteLength(password)>72)
      return bad(res,'Invalid email or password.',401);
    const {rows:[user]} = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=$1',[email.trim().toLowerCase()]);
    if (!user || !(await bcrypt.compare(password,user.password_hash))) return bad(res,'Invalid email or password.',401);
    const {password_hash,...publicUser}=user;
    res.json({user:publicUser,token:sign(user)});
  }));
  app.use('/api', (req,res,next) => {
    try {
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      if (!token) return bad(res,'Please log in.',401);
      const claims = jwt.verify(token,secret,{algorithms:['HS256']});
      req.userId = Number(claims.sub);
      if(!Number.isSafeInteger(req.userId)||req.userId<=0) throw new Error('Invalid user');
      next();
    } catch { return bad(res,'Your session has expired. Please log in.',401); }
  });
  const projection = "id, reading_date::text AS date, slot, value";
  const sort = "ORDER BY reading_date, CASE slot WHEN 'Morning (fasting)' THEN 1 WHEN 'After breakfast' THEN 2 WHEN 'After lunch' THEN 3 ELSE 4 END";
  const select = async (userId,from,to) => (await pool.query(
    `SELECT ${projection} FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ${sort}`,[userId,from,to])).rows;
  const duplicate = (res,slot) => bad(res,`You already have an ${slot} reading for this date. You can add only 4 readings per day.`,409);
  app.get('/api/readings',route(async (req,res) => {
    const date = req.query.date;
    const error = validateDate(date);
    if(error) return bad(res,error);
    res.json(await select(req.userId,date,date));
  }));
  app.post('/api/readings',route(async (req,res) => {
    const input = req.body || {}, error = validateReading(input);
    if(error) return bad(res,error);
    try {
      const {rows:[reading]} = await pool.query(
        `INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) RETURNING ${projection}`,
        [req.userId,input.date,input.slot,input.value]);
      res.status(201).json(reading);
    } catch(e) {
      if(e.code === '23505') return duplicate(res,input.slot);
      throw e;
    }
  }));
  const idValid = id => /^\d+$/.test(id) && Number(id)>0 && Number(id)<=2147483647;
  app.put('/api/readings/:id',route(async (req,res) => {
    if(!idValid(req.params.id)) return bad(res,'Reading not found.',404);
    const input=req.body||{}, error=validateReading(input);
    if(error) return bad(res,error);
    try {
      const {rows:[reading]} = await pool.query(
        `UPDATE readings SET reading_date=$1,slot=$2,value=$3 WHERE id=$4 AND user_id=$5 RETURNING ${projection}`,
        [input.date,input.slot,input.value,req.params.id,req.userId]);
      if(!reading)return bad(res,'Reading not found.',404);
      res.json(reading);
    } catch(e) {
      if(e.code === '23505') return duplicate(res,input.slot);
      throw e;
    }
  }));
  app.delete('/api/readings/:id',route(async (req,res) => {
    if(!idValid(req.params.id))return bad(res,'Reading not found.',404);
    const result = await pool.query('DELETE FROM readings WHERE id=$1 AND user_id=$2',[req.params.id,req.userId]);
    if(!result.rowCount) return bad(res,'Reading not found.',404);
    res.sendStatus(204);
  }));
  app.get('/api/reports',route(async (req,res) => {
    const date = req.query.date, error = validateDate(date);
    if(error)return bad(res,error);
    const windows = ranges(date);
    // Fetch one consistent snapshot of all relevant data, then partition.
    const rows = await select(req.userId,windows.previousMonth.from,date);
    const report = Object.fromEntries(Object.entries(windows).map(([key,range]) => {
      const subset=rows.filter(r=>r.date>=range.from&&r.date<=range.to);
      return [key,{...range,...summarize(subset),...(key==='daily'?{readings:subset}:{})}];
    }));
    res.json(report);
  }));
  app.use('/api',(req,res)=>bad(res,'Endpoint not found.',404));
  app.use((err,req,res,next) => {
    if(err.type==='entity.parse.failed') return bad(res,'Invalid JSON body.');
    // Do not log user-supplied personal or glucose data.
    console.error(err.code || err.name || 'ServerError');
    return bad(res,'Something went wrong. Please try again.',500);
  });
  return app;
}
