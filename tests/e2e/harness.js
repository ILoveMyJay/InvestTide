import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SignJWT, jwtVerify } from 'jose';

/**
 * Creates an isolated in-memory Cloudflare D1 mock database backed by node:sqlite DatabaseSync.
 * Initializes with the project schema.sql schema.
 */
export function createMockD1(customSchemaPath) {
  const db = new DatabaseSync(':memory:');
  const schemaPath = customSchemaPath || path.resolve(process.cwd(), 'schema.sql');
  
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schema);
  } else {
    console.warn(`[MockD1] Warning: schema file not found at ${schemaPath}`);
  }

  function createPreparedStatement(sql, boundArgs = []) {
    return {
      sql,
      boundArgs,
      bind(...args) {
        return createPreparedStatement(sql, args);
      },
      async first(colName) {
        const stmt = db.prepare(sql);
        const row = stmt.get(...boundArgs);
        if (!row) return null;
        if (colName !== undefined) return row[colName];
        return row;
      },
      async all() {
        const stmt = db.prepare(sql);
        const results = stmt.all(...boundArgs) || [];
        return {
          success: true,
          results,
          meta: { changes: 0, duration: 1 }
        };
      },
      async run() {
        const stmt = db.prepare(sql);
        const info = stmt.run(...boundArgs);
        return {
          success: true,
          meta: {
            changes: info.changes,
            last_row_id: Number(info.lastInsertRowid),
            duration: 1
          }
        };
      },
      async raw() {
        const stmt = db.prepare(sql);
        const rows = stmt.all(...boundArgs) || [];
        return rows.map((r) => Object.values(r));
      }
    };
  }

  return {
    prepare(sql) {
      return createPreparedStatement(sql);
    },
    async batch(stmts) {
      const results = [];
      db.exec('BEGIN TRANSACTION;');
      try {
        for (const stmtObj of stmts) {
          const res = await stmtObj.run();
          results.push(res);
        }
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
      return results;
    },
    async exec(sql) {
      db.exec(sql);
      return { count: 1, duration: 1 };
    },
    _rawDb: db
  };
}

/**
 * Creates a mock Cloudflare Pages Function context object.
 */
export function createContext({
  method = 'GET',
  url = 'http://localhost:8788/api/events',
  headers = {},
  body = null,
  env = {},
  data = {}
} = {}) {
  const reqHeaders = new Headers(headers);
  let reqBody = body;
  if (body !== null && typeof body === 'object' && !(body instanceof ArrayBuffer)) {
    reqBody = JSON.stringify(body);
    if (!reqHeaders.has('Content-Type')) {
      reqHeaders.set('Content-Type', 'application/json');
    }
  }
  const request = new Request(url, {
    method,
    headers: reqHeaders,
    body: method !== 'GET' && method !== 'HEAD' ? reqBody : undefined
  });
  return {
    request,
    env,
    data,
    next: async () => new Response('OK'),
    params: {}
  };
}

/**
 * Generates a valid JWT auth token for testing authenticated endpoints.
 */
export async function generateAuthToken(
  payload = { sub: 1, username: 'admin' },
  secretKey = 'stockscope-jwt-secret-key-2026'
) {
  const secret = new TextEncoder().encode(secretKey);
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(secret);
}

/**
 * Custom assertion helper for clean diagnostic output.
 */
export function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion Failed: ${message}`);
  }
}
