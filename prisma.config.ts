import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma does not read .env by itself. `prisma generate` needs no database, so a missing URL is fine there.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
