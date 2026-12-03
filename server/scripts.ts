/**
 * CLI: `tsx server/scripts.ts migrate|seed|reset-demo`.
 * Uses DATABASE_URL (Neon) when set, otherwise the local PGlite database.
 */
import { loadLocalEnv } from './loadEnv';
loadLocalEnv();
import { runMigrations } from './db/migrate';
import { seedAll, seedDemoLearner } from './db/seed';

const cmd = process.argv[2];
const run = async () => {
  if (cmd === 'migrate') await runMigrations();
  else if (cmd === 'seed') await seedAll();
  else if (cmd === 'reset-demo') await seedDemoLearner(true);
  else throw new Error('usage: tsx server/scripts.ts migrate|seed|reset-demo');
  console.log(`${cmd}: done`);
  process.exit(0);
};
run().catch((err) => {
  console.error(err);
  process.exit(1);
});
