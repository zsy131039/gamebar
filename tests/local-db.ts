import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'
import { Store } from '../server/src/store.ts'
export async function localDb() {
  const db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
 grant usage on schema auth to authenticated;`)
  const folder = new URL('../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(folder)).sort())
    await db.exec(await readFile(new URL(file, folder), 'utf8'))
  const ids: string[] = Array.from({ length: 6 }, () => crypto.randomUUID())
  for (const id of ids) await db.query('insert into auth.users values ($1)', [id])
  return { db, store: new Store((q, p) => db.query(q, p)), ids }
}
