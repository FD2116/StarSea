import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

export function databaseUrl(): string {
  if (!process.env.DATABASE_URL && existsSync('.starsea/api.env')) loadEnvFile('.starsea/api.env');
  if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL. Run npm run db:config.');
  return process.env.DATABASE_URL;
}

export function writerUrl(): string {
  if (!process.env.WRITER_DATABASE_URL && existsSync('.starsea/writer.env')) loadEnvFile('.starsea/writer.env');
  if (!process.env.WRITER_DATABASE_URL) throw new Error('Missing WRITER_DATABASE_URL. Run npm run db:config.');
  return process.env.WRITER_DATABASE_URL;
}
