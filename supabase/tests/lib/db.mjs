// Démarrage d'une base PGlite en mémoire avec l'environnement Supabase simulé,
// les migrations (ordre des noms de fichiers) puis le seed.
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TESTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SUPABASE_DIR = join(TESTS_DIR, '..');
export const MIGRATIONS_DIR = join(SUPABASE_DIR, 'migrations');

const extensions = { pg_trgm };

export function migrationFiles() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

async function applyFile(db, label, path) {
  try {
    await db.exec(readFileSync(path, 'utf8'));
  } catch (err) {
    const e = new Error(`Échec lors de l'application de ${label} : ${err.message}`);
    e.cause = err;
    throw e;
  }
}

/** Base complète : shim → migrations → seed. */
export async function bootDatabase({ seed = true } = {}) {
  const db = await PGlite.create({ extensions });
  await applyFile(db, 'supabase-shim.sql', join(TESTS_DIR, 'supabase-shim.sql'));
  for (const f of migrationFiles()) {
    await applyFile(db, f, join(MIGRATIONS_DIR, f));
  }
  if (seed) await applyFile(db, 'seed.sql', join(SUPABASE_DIR, 'seed.sql'));
  return db;
}

/** Clone une base à partir d'une image (dumpDataDir) : isolation totale par fichier de test. */
export async function cloneDatabase(image) {
  return PGlite.create({ extensions, loadDataDir: image });
}
