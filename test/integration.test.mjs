import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {makePool} from '../server/db.js';
import {makeApp} from '../server/app.js';
import {slots,todayIST,ranges} from '../server/domain.js';
let pool,server,base;
const emails=[];
const password='test-only-strong-password';
before(async()=>{
  pool=makePool();
  await pool.query(await readFile(new URL('../server/schema.sql',import.meta.url),'utf8'));
  server=makeApp(pool,'test-only-secret-at-least-thirty-two-bytes').listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  base='http://127.0.0.1:'+server.address().port+'/api';
});
after(async()=>{
  if(pool){if(emails.length)await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[emails]);await pool.end();}
  if(server)await new Promise(resolve=>server.close(resolve));
});
async function api(path,{method='GET',token,body}={}){
  const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:r.status===204?null:await r.json()};
}
async function register(){
  const email='test-'+randomUUID()+'@example.com';
  emails.push(email);
  const {status,body}=await api('/signup',{method:'POST',body:{name:'Test',email,password}});
  assert.equal(status,201);
  return body;
}
test('registration stores bcrypt hash; login and authorization work',async()=>{
  const {user,token}=await register();
  const {rows:[stored]}=await pool.query('SELECT password_hash FROM users WHERE id=$1',[user.id]);
  assert.match(stored.password_hash,/^\$2[aby]\$/);
  assert.notEqual(stored.password_hash,password);
  assert.equal((await api('/login',{method:'POST',body:{email:user.email,password}})).status,200);
  assert.equal((await api('/login',{method:'POST',body:{email:user.email,password:'wrong'}})).status,401);
  assert.equal((await api('/readings?date='+todayIST())).status,401);
  assert.equal((await api('/readings?date='+todayIST(),{token})).status,200);
});
test('CRUD enforces boundaries, four unique slots, user isolation and report windows',async()=>{
  const a=await register(),b=await register(),date=todayIST();
  const send=(body,token=a.token)=>api('/readings',{method:'POST',token,body});
  for(const value of [39,601,100.5,'100',null])assert.equal((await send({date,slot:slots[0],value})).status,400);
  const future=new Date(date+'T00:00:00Z');future.setUTCDate(future.getUTCDate()+1);
  assert.equal((await send({date:future.toISOString().slice(0,10),slot:slots[0],value:100})).status,400);
  const ids=[];
  for(const [i,value] of [100,110,120,130].entries()){
    const result=await send({date,slot:slots[i],value});assert.equal(result.status,201);ids.push(result.body.id);
  }
  assert.equal((await send({date,slot:slots[0],value:140})).status,409);
  assert.equal((await send({date,slot:'Fifth slot',value:140})).status,400);
  const previous=ranges(date).previousMonth.from;
  assert.equal((await send({date:previous,slot:slots[0],value:90})).status,201);
  const report=await api('/reports?date='+date,{token:a.token});
  assert.equal(report.body.daily.count,4);assert.equal(report.body.daily.average,115);
  assert.equal(report.body.monthToDate.count,4);assert.equal(report.body.previousMonth.count,1);
  assert.equal(report.body.daily.readings.length,4);
  const other=await api('/reports?date='+date,{token:b.token});
  assert.equal(other.body.daily.count,0);assert.equal(other.body.daily.average,null);
  assert.equal((await api('/readings/'+ids[0],{method:'PUT',token:b.token,body:{date,slot:slots[0],value:200}})).status,404);
  assert.equal((await api('/readings/'+ids[0],{method:'DELETE',token:b.token})).status,404);
  assert.equal((await api('/readings/'+ids[0],{method:'PUT',token:a.token,body:{date,slot:slots[1],value:150}})).status,409);
  assert.equal((await api('/readings/'+ids[0],{method:'PUT',token:a.token,body:{date,slot:slots[0],value:150}})).status,200);
  assert.equal((await api('/readings/'+ids[0],{method:'DELETE',token:a.token})).status,204);
  assert.equal((await api('/readings?date='+date,{token:a.token})).body.length,3);
  const same={date,slot:slots[0],value:111};
  const race=await Promise.all([send(same),send(same)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
});
