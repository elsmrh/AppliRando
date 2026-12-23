#!/usr/bin/env node
// Lanceur des tests SQL Balise sur PGlite.
//  - construit UNE base de référence : shim Supabase → migrations → seed → helpers ;
//  - chaque fichier sql/*.test.sql s'exécute sur un CLONE neuf de cette base ;
//  - un fichier est découpé en cas de test par les marqueurs « -- @test <nom> » ;
//    le texte avant le premier marqueur est la mise en place du fichier.
//  - chaque cas s'exécute dans une transaction implicite : en cas d'échec ses
//    effets sont annulés ; le rôle et le JWT simulé sont réinitialisés après chaque cas.
// Usage : npm test [-- <filtre sur le nom de fichier>...]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { bootDatabase, cloneDatabase, TESTS_DIR } from './lib/db.mjs';

const SQL_DIR = join(TESTS_DIR, 'sql');
const filters = process.argv.slice(2);
const color = process.stdout.isTTY
  ? { g: (s) => `\x1b[32m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m` }
  : { g: (s) => s, r: (s) => s, d: (s) => s, b: (s) => s };

function splitCases(sql) {
  const lines = sql.split(/\r?\n/);
  const cases = [];
  let current = { name: null, lines: [] }; // null = mise en place
  for (const line of lines) {
    const m = line.match(/^--\s*@test\s+(.+?)\s*$/);
    if (m) {
      cases.push(current);
      current = { name: m[1], lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  cases.push(current);
  return cases
    .map((c) => ({ name: c.name, sql: c.lines.join('\n') }))
    .filter((c) => c.name !== null || c.sql.replace(/--.*$/gm, '').trim() !== '');
}

function formatError(err) {
  let msg = err?.message ?? String(err);
  if (err?.detail) msg += `\n      détail : ${err.detail}`;
  if (err?.where) msg += `\n      contexte : ${err.where.split('\n')[0]}`;
  return msg;
}

async function resetSession(db) {
  try {
    await db.exec(`reset role; select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false);`);
  } catch {
    /* ignoré */
  }
}

async function main() {
  const started = Date.now();
  process.stdout.write(color.d('Construction de la base de référence (shim + migrations + seed)…\n'));
  const base = await bootDatabase();
  await base.exec(readFileSync(join(TESTS_DIR, 'helpers.sql'), 'utf8'));
  const image = await base.dumpDataDir('none');
  await base.close();

  const files = readdirSync(SQL_DIR)
    .filter((f) => f.endsWith('.test.sql'))
    .filter((f) => filters.length === 0 || filters.some((x) => f.includes(x)))
    .sort();

  let passed = 0;
  const failures = [];

  for (const file of files) {
    console.log(`\n${color.b(file)}`);
    const db = await cloneDatabase(image);
    const cases = splitCases(readFileSync(join(SQL_DIR, file), 'utf8'));
    let setupFailed = false;
    for (const c of cases) {
      const name = c.name ?? '(mise en place)';
      if (setupFailed) {
        failures.push({ file, name, error: 'non exécuté : mise en place en échec' });
        console.log(`  ${color.r('✘')} ${name} ${color.d('(non exécuté)')}`);
        continue;
      }
      try {
        await db.exec(c.sql);
        if (c.name !== null) {
          passed++;
          console.log(`  ${color.g('✔')} ${name}`);
        }
      } catch (err) {
        failures.push({ file, name, error: formatError(err) });
        console.log(`  ${color.r('✘')} ${name}\n      ${color.r(formatError(err))}`);
        if (c.name === null) setupFailed = true;
      }
      await resetSession(db);
    }
    await db.close();
  }

  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log('\n' + '─'.repeat(60));
  if (failures.length === 0) {
    console.log(color.g(`✔ ${passed} tests réussis (${files.length} fichiers) en ${secs}s`));
  } else {
    console.log(color.r(`✘ ${failures.length} échec(s), ${passed} réussite(s) (${files.length} fichiers) en ${secs}s`));
    for (const f of failures) console.log(color.r(`  - ${f.file} › ${f.name}`));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(color.r(formatError(err)));
  process.exit(1);
});
