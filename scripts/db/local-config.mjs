// Reads the verified local service ports from supabase/config.toml (Phase 2 B1, handoff rev 3 §5.2).
// A deliberately small, strict reader: it only understands `[section]` headers and `port = <integer>`
// lines. Anything missing or malformed makes it throw, so the URL guard fails closed.
//
// Section names verified against `supabase init` output of Supabase CLI 3.0.0:
//   [api] port, [db] port, [studio] port, [local_smtp] port (the local mail catcher).
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
export const LOCAL_HOSTS = Object.freeze(['127.0.0.1', 'localhost', '::1']);
const SECTIONS = { api: 'api', db: 'db', studio: 'studio', mail: 'local_smtp' };

export class LocalConfigError extends Error {}

/** Parses config.toml text and returns { api, db, studio, mail } ports. Throws LocalConfigError. */
export function parsePorts(text) {
  const found = {};
  let section = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[([A-Za-z0-9_.]+)\]\s*(#.*)?$/);
    if (header) {
      section = header[1];
      continue;
    }
    const port = line.match(/^port\s*=\s*(.+?)\s*(#.*)?$/);
    if (!port || !section) continue;
    const key = Object.keys(SECTIONS).find((k) => SECTIONS[k] === section);
    if (!key) continue;
    if (!/^\d{1,5}$/.test(port[1]))
      throw new LocalConfigError(`[${section}] port is not a plain integer`);
    const n = Number(port[1]);
    if (n < 1 || n > 65535) throw new LocalConfigError(`[${section}] port is out of range`);
    if (found[key] !== undefined) throw new LocalConfigError(`[${section}] port is defined twice`);
    found[key] = n;
  }
  for (const [key, section] of Object.entries(SECTIONS)) {
    if (found[key] === undefined)
      throw new LocalConfigError(`[${section}] port is missing from supabase/config.toml`);
  }
  return Object.freeze(found);
}

/** Reads supabase/config.toml under `root` (default: repository root). Throws LocalConfigError. */
export function readLocalConfig(root = ROOT) {
  let text;
  try {
    text = readFileSync(join(root, 'supabase', 'config.toml'), 'utf8');
  } catch {
    throw new LocalConfigError('supabase/config.toml could not be read');
  }
  return { hosts: LOCAL_HOSTS, ports: parsePorts(text) };
}
