require('dotenv').config();
const db = require('../backend/db');

async function migrate() {
  const mode = await db.init();
  console.log('[migrate] Esquema verificado en modo:', mode);
  await db.close();
}

migrate().catch(err => {
  console.error('[migrate] Error:', err);
  process.exit(1);
});
