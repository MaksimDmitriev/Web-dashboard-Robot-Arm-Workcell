// Rebuilds the test database: creates it and its tables if needed, then replaces every row
// with the fixed records in test-seed.json. Run it with `npm run db:test:reset`.
import { execFileSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../server/generated/prisma/client';
import seed from './test-seed.json';
import { TEST_DATABASE_URL, assertTestDatabase } from './test-database.mjs';

async function main() {
  assertTestDatabase(TEST_DATABASE_URL);
  // `migrate deploy` creates the database if it is missing and applies every migration.
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'inherit',
  });

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL }) });
  try {
    await db.$transaction([
      db.crash.deleteMany(),
      db.event.deleteMany(),
      db.crash.createMany({
        data: seed.crashes.map((crash) => ({
          ...crash,
          platform: crash.platform as 'Android' | 'iOS',
          buildType: crash.buildType as 'debug' | 'release',
          occurredAt: new Date(crash.occurredAt),
        })),
      }),
      db.event.createMany({
        data: seed.events.map((event) => ({ ...event, occurredAt: new Date(event.occurredAt) })),
      }),
    ]);
    console.log(`Test database reset: ${seed.crashes.length} crashes, ${seed.events.length} events.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
