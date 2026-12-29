import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

export function databaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync('.starsea/api.env')) loadEnvFile('.starsea/api.env');
  if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL. Run npm run db:config.');
  return process.env.DATABASE_URL;
}
