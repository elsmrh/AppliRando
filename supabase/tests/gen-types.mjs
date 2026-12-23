#!/usr/bin/env node
// Génère mobile/src/types/database.ts au format de `supabase gen types typescript`,
// en introspectant le schéma `public` d'une base PGlite construite à partir des migrations.
// À remplacer par la commande officielle dès que Docker + Supabase CLI sont disponibles :
//   supabase gen types typescript --local > mobile/src/types/database.ts
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { bootDatabase, TESTS_DIR } from './lib/db.mjs';

const OUT = join(TESTS_DIR, '..', '..', 'mobile', 'src', 'types', 'database.ts');

const SCALARS = {
  bool: 'boolean',
  int2: 'number', int4: 'number', int8: 'number', float4: 'number', float8: 'number', numeric: 'number',
  text: 'string', varchar: 'string', bpchar: 'string', citext: 'string', uuid: 'string',
  date: 'string', time: 'string', timetz: 'string', timestamp: 'string', timestamptz: 'string', interval: 'string',
  json: 'Json', jsonb: 'Json',
  tsvector: 'unknown', bytea: 'string', inet: 'unknown',
  void: 'undefined',
};

const q = (db, sql, params = []) => db.query(sql, params).then((r) => r.rows);
const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

async function main() {
  const db = await bootDatabase({ seed: false });

  const enums = await q(db, `
    select t.typname as name, array_agg(e.enumlabel order by e.enumsortorder) as labels
    from pg_type t join pg_enum e on e.enumtypid = t.oid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' group by t.typname order by t.typname`);
  const enumNames = new Set(enums.map((e) => e.name));

  // Résolution d'un type Postgres (oid) → type TypeScript.
  const types = await q(db, `
    select t.oid, t.typname, t.typcategory, t.typelem, n.nspname
    from pg_type t join pg_namespace n on n.oid = t.typnamespace`);
  const byOid = new Map(types.map((t) => [t.oid, t]));
  const tsType = (oid) => {
    const t = byOid.get(oid);
    if (!t) return 'unknown';
    if (t.typcategory === 'A') return `${tsType(t.typelem)}[]`;
    if (t.nspname === 'public' && enumNames.has(t.typname)) return `Database["public"]["Enums"]["${t.typname}"]`;
    return SCALARS[t.typname] ?? 'unknown';
  };

  const relations = await q(db, `
    select c.oid, c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
    order by c.relname`);

  const columns = await q(db, `
    select a.attrelid, a.attname, a.atttypid, a.attnotnull, a.atthasdef, a.attidentity, a.attgenerated
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped
    order by a.attname`);

  const fks = await q(db, `
    select con.conname, con.conrelid, con.conkey, con.confkey, rc.relname as referenced,
           (select array_agg(attname order by array_position(con.conkey, attnum))
              from pg_attribute where attrelid = con.conrelid and attnum = any(con.conkey)) as cols,
           (select array_agg(attname order by array_position(con.confkey, attnum))
              from pg_attribute where attrelid = con.confrelid and attnum = any(con.confkey)) as refcols,
           exists (select 1 from pg_constraint u
                   where u.conrelid = con.conrelid and u.contype in ('p', 'u')
                     and u.conkey @> con.conkey and u.conkey <@ con.conkey) as one_to_one
    from pg_constraint con
    join pg_class rc on rc.oid = con.confrelid
    join pg_namespace n on n.oid = rc.relnamespace
    where con.contype = 'f' and n.nspname = 'public'
    order by con.conname`);

  const functions = await q(db, `
    select p.proname, p.proargnames, p.proargtypes::oid[] as argtypes, p.pronargdefaults, p.prorettype, p.proretset
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and p.prorettype <> 'trigger'::regtype
    order by p.proname`);

  await db.close();

  const ind = (n) => '  '.repeat(n);
  const out = [];
  out.push(
    '// ⚠️ FICHIER GÉNÉRÉ — ne pas modifier à la main.',
    '// Source : supabase/migrations/*.sql — régénérer avec `npm run gen:types` dans supabase/tests.',
    '// Format identique à `supabase gen types typescript` (à utiliser dès que Docker est disponible).',
    '',
    'export type Json =',
    '  | string',
    '  | number',
    '  | boolean',
    '  | null',
    '  | { [key: string]: Json | undefined }',
    '  | Json[]',
    '',
    'export type Database = {',
    `${ind(1)}public: {`,
  );

  const relBlock = (kind) => {
    const rels = relations.filter((r) => (kind === 'Tables' ? r.relkind === 'r' : r.relkind !== 'r'));
    out.push(`${ind(2)}${kind}: {`);
    if (rels.length === 0) out.push(`${ind(3)}[_ in never]: never`);
    for (const rel of rels) {
      const cols = columns.filter((c) => c.attrelid === rel.oid);
      out.push(`${ind(3)}${key(rel.relname)}: {`);
      // Row
      out.push(`${ind(4)}Row: {`);
      for (const c of cols) {
        const nullable = kind === 'Views' || !c.attnotnull;
        out.push(`${ind(5)}${key(c.attname)}: ${tsType(c.atttypid)}${nullable ? ' | null' : ''}`);
      }
      out.push(`${ind(4)}}`);
      if (kind === 'Tables') {
        for (const mode of ['Insert', 'Update']) {
          out.push(`${ind(4)}${mode}: {`);
          for (const c of cols) {
            const t = tsType(c.atttypid) + (c.attnotnull ? '' : ' | null');
            if (c.attgenerated === 's' || c.attidentity === 'a') {
              out.push(`${ind(5)}${key(c.attname)}?: never`);
            } else {
              const optional = mode === 'Update' || !c.attnotnull || c.atthasdef || c.attidentity === 'd';
              out.push(`${ind(5)}${key(c.attname)}${optional ? '?' : ''}: ${t}`);
            }
          }
          out.push(`${ind(4)}}`);
        }
      }
      // Relationships
      const rfks = fks.filter((f) => f.conrelid === rel.oid);
      if (rfks.length === 0) {
        out.push(`${ind(4)}Relationships: []`);
      } else {
        out.push(`${ind(4)}Relationships: [`);
        for (const f of rfks) {
          out.push(
            `${ind(5)}{`,
            `${ind(6)}foreignKeyName: ${JSON.stringify(f.conname)}`,
            `${ind(6)}columns: [${f.cols.map((x) => JSON.stringify(x)).join(', ')}]`,
            `${ind(6)}isOneToOne: ${f.one_to_one}`,
            `${ind(6)}referencedRelation: ${JSON.stringify(f.referenced)}`,
            `${ind(6)}referencedColumns: [${f.refcols.map((x) => JSON.stringify(x)).join(', ')}]`,
            `${ind(5)}},`,
          );
        }
        out.push(`${ind(4)}]`);
      }
      out.push(`${ind(3)}}`);
    }
    out.push(`${ind(2)}}`);
  };
  relBlock('Tables');
  relBlock('Views');

  // Functions
  out.push(`${ind(2)}Functions: {`);
  for (const f of functions) {
    const names = f.proargnames ?? [];
    const argTypes = f.argtypes ?? [];
    const firstDefault = argTypes.length - (f.pronargdefaults ?? 0);
    let args;
    if (argTypes.length === 0) {
      args = 'never';
    } else {
      args = '{ ' + argTypes
        .map((oid, i) => `${key(names[i] ?? `arg${i}`)}${i >= firstDefault ? '?' : ''}: ${tsType(oid)}`)
        .join('; ') + ' }';
    }
    const ret = tsType(f.prorettype) + (f.proretset ? '[]' : '');
    out.push(`${ind(3)}${key(f.proname)}: { Args: ${args}; Returns: ${ret} }`);
  }
  out.push(`${ind(2)}}`);

  // Enums
  out.push(`${ind(2)}Enums: {`);
  for (const e of enums) {
    out.push(`${ind(3)}${key(e.name)}: ${e.labels.map((l) => JSON.stringify(l)).join(' | ')}`);
  }
  out.push(`${ind(2)}}`);
  out.push(`${ind(2)}CompositeTypes: {`, `${ind(3)}[_ in never]: never`, `${ind(2)}}`);
  out.push(`${ind(1)}}`, '}', '');

  // Helpers (mêmes noms et usages que la sortie officielle, restreints au schéma public)
  out.push(
    'type PublicSchema = Database["public"]',
    '',
    'export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =',
    '  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never',
    '',
    'export type TablesInsert<T extends keyof PublicSchema["Tables"]> =',
    '  PublicSchema["Tables"][T] extends { Insert: infer I } ? I : never',
    '',
    'export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =',
    '  PublicSchema["Tables"][T] extends { Update: infer U } ? U : never',
    '',
    'export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]',
    '',
    'export type CompositeTypes<T extends keyof PublicSchema["CompositeTypes"]> = PublicSchema["CompositeTypes"][T]',
    '',
    'export const Constants = {',
    '  public: {',
    '    Enums: {',
    ...enums.map((e) => `      ${key(e.name)}: [${e.labels.map((l) => JSON.stringify(l)).join(', ')}],`),
    '    },',
    '  },',
    '} as const',
    '',
  );

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, out.join('\n'), 'utf8');
  console.log(`Types écrits : ${OUT} (${relations.length} relations, ${functions.length} fonctions, ${enums.length} enums)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
