import bcrypt from 'bcrypt';
import {makePool} from '../server/db.js';
import {todayIST, slots} from '../server/domain.js';
const pool=makePool();
try {
  const password='demo-sweety-2027';
  const hash=await bcrypt.hash(password,12);
  const {rows:[user]}=await pool.query(
    "INSERT INTO users(name,email,password_hash) VALUES ('Demo User','demo@example.com',$1) ON CONFLICT (email) DO NOTHING RETURNING id",[hash]);
  const id=user?.id??(await pool.query("SELECT id FROM users WHERE email='demo@example.com'")).rows[0].id;
  const now=todayIST();
  for(const [offset,values] of [[0,[104,132,118]],[2,[97,145]],[35,[110,155,122]]]){
    const date=new Date(now+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()-offset);
    for(const [i,value] of values.entries()) await pool.query(
      'INSERT INTO readings(user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [id,date.toISOString().slice(0,10),slots[i],value]);
  }
  console.log('Demo seeded: demo@example.com / '+password+' (local development only).');
} finally {await pool.end();}
