import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'
import { Store } from '../server/src/store.ts'
export async function localDb() {
  const db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users on delete cascade);
 create function auth.jwt() returns jsonb language sql as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub',true)::uuid $$;
 grant usage on schema auth to authenticated;`)
  const folder = new URL('../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(folder)).sort())
    await db.exec(await readFile(new URL(file, folder), 'utf8'))
  const ids: string[] = Array.from({ length: 6 }, () => crypto.randomUUID())
  const code = 'LAB-000-DEV'
  await db.query(
    "insert into gamebar_private.invites(digest,capacity) values (sha256(convert_to($1,'UTF8')),50)",
    [code],
  )
  for (const [i, id] of ids.entries()) {
    const email = 'seat' + i + '@example.invalid'
    const { rows } = await db.query<{ t: string }>('select public.game_ticket($1,$2,true) t', [email, code])
    await db.query('insert into auth.users values ($1,$2,$3)', [
      id,
      email,
      JSON.stringify({ game_ticket: rows[0].t }),
    ])
    await db.query('insert into auth.sessions values($1,$1)', [id])
    await db.query(
      "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",
      [id, JSON.stringify({ session_id: id, email, amr: [{ method: 'password' }] })],
    )
    await db.query('select public.game_enter($1)', [rows[0].t])
  }
  await db.exec('reset request.jwt.claim.sub;reset request.jwt.claims')
  return { db, store: new Store((q, p) => db.query(q, p)), ids }
}
