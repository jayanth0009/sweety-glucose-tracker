import {makePool} from './db.js';
import {makeApp} from './app.js';
const pool = makePool();
const app = makeApp(pool,process.env.JWT_SECRET);
const port=Number(process.env.PORT||3001);
const server=app.listen(port,'127.0.0.1',()=>console.log(`Sweety API on http://127.0.0.1:${port}`));
for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(async()=>{await pool.end();process.exit(0);}));
