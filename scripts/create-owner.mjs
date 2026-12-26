#!/usr/bin/env node
import { webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const PBKDF2_ITERATIONS = 100_000;
const HASH_BITS = 256;
const SALT_BYTES = 16;

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password) {
  const saltBytes = webcrypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const keyMaterial = await webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await webcrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );
  return {
    hash: bytesToHex(new Uint8Array(derivedBits)),
    salt: bytesToHex(saltBytes),
  };
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readDefaultDbId() {
  try {
    const content = readFileSync(resolve(process.cwd(), 'cloudflare.config.ts'), 'utf8');
    const match = content.match(/bindings\.d1\(\{[\s\S]*?id:\s*["']([^"']+)["']/);
    if (match?.[1]) return match[1];
  } catch {
    // ignore
  }
  return '11111111-1111-4111-8111-111111111111';
}

function parseArgs(argv) {
  const args = {
    email: '',
    password: '',
    db: readDefaultDbId(),
    local: false,
    remote: false,
    sqlOnly: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--email' && argv[i + 1]) args.email = argv[++i];
    else if (arg === '--password' && argv[i + 1]) args.password = argv[++i];
    else if (arg === '--db' && argv[i + 1]) args.db = argv[++i];
    else if (arg === '--local') args.local = true;
    else if (arg === '--remote') args.remote = true;
    else if (arg === '--sql-only') args.sqlOnly = true;
  }
  return args;
}

function escapeSql(value) {
  return value.replace(/'/g, "''");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.email || !args.password) {
    const rl = createInterface({ input, output });
    try {
      if (!args.email) {
        args.email = (await rl.question('Owner email: ')).trim();
      }
      if (!args.password) {
        args.password = await rl.question('Owner password (min 8 chars): ');
      }
    } finally {
      rl.close();
    }
  }

  const email = args.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    console.error('Error: Please provide a valid email address.');
    process.exit(1);
  }
  if (args.password.length < 8) {
    console.error('Error: Password must be at least 8 characters.');
    process.exit(1);
  }

  const id = webcrypto.randomUUID();
  const { hash, salt } = await hashPassword(args.password);

  const sql = `INSERT INTO owners (id, email, password_hash, password_salt) VALUES ('${escapeSql(id)}', '${escapeSql(email)}', '${hash}', '${salt}') ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, password_salt = excluded.password_salt, updated_at = datetime('now');`;

  if (args.sqlOnly || (!args.local && !args.remote)) {
    console.log(sql);
    if (!args.sqlOnly) {
      console.error('\nTip: pass --local (or --remote --db <DATABASE_ID>) to execute this directly against D1.');
    }
    return;
  }

  if (args.local) {
    execFileSync('npx', ['cf', 'd1', 'raw', args.db, '--local', '--sql', sql], {
      stdio: 'inherit',
    });
    console.log(`Owner account '${email}' saved to local D1 database '${args.db}'.`);
  } else if (args.remote) {
    execFileSync('npx', ['cf', 'd1', 'query', args.db, '--sql', sql], {
      stdio: 'inherit',
    });
    console.log(`Owner account '${email}' saved to remote D1 database '${args.db}'.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
