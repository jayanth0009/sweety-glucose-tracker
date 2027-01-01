import {readFile} from 'node:fs/promises';
import {makePool} from '../server/db.js';
const pool = makePool();
try {
  await pool.query(await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8'));
  console.log('Tables ready.');
} finally { await pool.end(); }
