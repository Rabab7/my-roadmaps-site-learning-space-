import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import registerHandler, {
  buildSafeEmailRedirectTo,
  getAllowedRedirectOriginMap,
  normalizeConfiguredHostEntry,
} from '../api/auth/register';
import { JsonBodyError, readJsonBody, sendJson } from '../server-lib/admin-auth';

async function withServer(
  handler: http.RequestListener,
  fn: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

function sendChunkedRequest(
  baseUrl: string,
  reqPath: string,
  chunks: string[],
): Promise<{ status: number; body: string }> {
  const url = new URL(reqPath, baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Transfer-Encoding': 'chunked',
        },
      },
      (res) => {
        const out: Buffer[] = [];
        res.on('data', (d: Buffer) => out.push(d));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            body: Buffer.concat(out).toString('utf8'),
          });
        });
      },
    );

    req.on('error', (err) => {
      reject(err);
    });

    for (const chunk of chunks) {
      req.write(chunk);
    }
    req.end();
  });
}

function createExpressAppWithTestRoute() {
  const app = express();
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    express.json({ limit: '1mb' })(req, res, next);
  });

  app.post('/api/test-parse', (req, res) => {
    void (async () => {
      try {
        const body = await readJsonBody<Record<string, unknown>>(req, 16384);
        sendJson(res, 200, { ok: true, body });
      } catch (err) {
        if (err instanceof JsonBodyError) {
          sendJson(res, err.statusCode, { error: err.message });
          return;
        }
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
    })();
  });

  app.post('/api/auth/register', (req, res) => {
    void registerHandler(req, res);
  });

  return app;
}

function createVercelLikeHandler(): http.RequestListener {
  return (req, res) => {
    void (async () => {
      try {
        const body = await readJsonBody<Record<string, unknown>>(req, 16384);
        sendJson(res, 200, { ok: true, body });
      } catch (err) {
        if (err instanceof JsonBodyError) {
          sendJson(res, err.statusCode, { error: err.message });
          return;
        }
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
      }
    })();
  };
}

test('Express: oversized body with Content-Length > 16 KB returns reliable JSON 413', async () => {
  const app = createExpressAppWithTestRoute();
  await withServer(app, async (baseUrl) => {
    const oversized = JSON.stringify({ data: 'x'.repeat(20 * 1024) });
    const res = await fetch(`${baseUrl}/api/test-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized,
    });
    assert.equal(res.status, 413);
    const json = (await res.json()) as { error?: string };
    assert.equal(json.error, 'Request payload too large.');
  });
});

test('Express: oversized chunked streaming body (> 16 KB, no Content-Length) returns reliable JSON 413', async () => {
  const app = createExpressAppWithTestRoute();
  await withServer(app, async (baseUrl) => {
    const chunks = ['{"data":"', 'a'.repeat(8000), 'b'.repeat(8000), 'c'.repeat(8000), '"}'];
    const result = await sendChunkedRequest(baseUrl, '/api/test-parse', chunks);
    assert.equal(result.status, 413);
    const json = JSON.parse(result.body) as { error?: string };
    assert.equal(json.error, 'Request payload too large.');
  });
});

test('Express: malformed JSON returns JSON 400 and valid <=16 KB JSON succeeds', async () => {
  const app = createExpressAppWithTestRoute();
  await withServer(app, async (baseUrl) => {
    const badRes = await fetch(`${baseUrl}/api/test-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken": ',
    });
    assert.equal(badRes.status, 400);
    assert.deepEqual(await badRes.json(), { error: 'Malformed JSON request body.' });

    const arrRes = await fetch(`${baseUrl}/api/test-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '[1,2,3]',
    });
    assert.equal(arrRes.status, 400);
    assert.deepEqual(await arrRes.json(), { error: 'Request body must be a JSON object.' });

    const okRes = await fetch(`${baseUrl}/api/test-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hello: 'world' }),
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { ok: true, body: { hello: 'world' } });
  });
});

test('Vercel-style handler: enforces 16 KB limit for raw streams AND pre-parsed req.body', async () => {
  await withServer(createVercelLikeHandler(), async (baseUrl) => {
    const oversized = JSON.stringify({ data: 'y'.repeat(18 * 1024) });
    const res = await fetch(`${baseUrl}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized,
    });
    assert.equal(res.status, 413);
    assert.deepEqual(await res.json(), { error: 'Request payload too large.' });

    const badRes = await fetch(`${baseUrl}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    assert.equal(badRes.status, 400);
    assert.deepEqual(await badRes.json(), { error: 'Malformed JSON request body.' });
  });

  // Pre-parsed body check (Vercel / test harness with req.body already set)
  const fakeReqOversized = Object.assign(new http.IncomingMessage(null as never), {
    body: { large: 'z'.repeat(17 * 1024) },
  });
  await assert.rejects(
    () => readJsonBody(fakeReqOversized, 16384),
    (err: unknown) => err instanceof JsonBodyError && err.statusCode === 413,
  );

  const fakeReqArray = Object.assign(new http.IncomingMessage(null as never), {
    body: ['not-an-object'],
  });
  await assert.rejects(
    () => readJsonBody(fakeReqArray, 16384),
    (err: unknown) => err instanceof JsonBodyError && err.statusCode === 400,
  );
});

test('normalizeConfiguredHostEntry: enforces strict HTTPS production origins and rejects malformed/unsafe entries', () => {
  // Valid production HTTPS origins
  assert.deepEqual(
    normalizeConfiguredHostEntry('https://learning.rababtech.com', { isProduction: true }),
    {
      host: 'learning.rababtech.com',
      protocol: 'https',
      origin: 'https://learning.rababtech.com',
    },
  );
  assert.deepEqual(
    normalizeConfiguredHostEntry('learning-space-preview.vercel.app', { isProduction: true }),
    {
      host: 'learning-space-preview.vercel.app',
      protocol: 'https',
      origin: 'https://learning-space-preview.vercel.app',
    },
  );
  assert.deepEqual(
    normalizeConfiguredHostEntry('https://learning.rababtech.com/', { isProduction: true }),
    {
      host: 'learning.rababtech.com',
      protocol: 'https',
      origin: 'https://learning.rababtech.com',
    },
  );

  // Rejected in production: HTTP, wildcards, ports, credentials, paths, queries, fragments, non-HTTP schemes
  const invalidProductionEntries = [
    '',
    '   ',
    'http://learning.rababtech.com',
    'http://localhost:3000',
    'https://*.vercel.app',
    '*.rababtech.com',
    'https://learning.rababtech.com:8443',
    'learning.rababtech.com:3000',
    'https://user:pass@learning.rababtech.com',
    'user@learning.rababtech.com',
    'https://learning.rababtech.com/evil',
    'https://learning.rababtech.com?next=evil',
    'https://learning.rababtech.com#frag',
    'ftp://learning.rababtech.com',
    'javascript:alert(1)',
    'https://evil.com\\learning.rababtech.com',
  ];

  for (const entry of invalidProductionEntries) {
    assert.equal(
      normalizeConfiguredHostEntry(entry, { isProduction: true }),
      null,
      `Expected production rejection for: ${entry}`,
    );
  }

  // Development permits http://localhost:port only
  assert.deepEqual(normalizeConfiguredHostEntry('http://localhost:3000', { isProduction: false }), {
    host: 'localhost:3000',
    protocol: 'http',
    origin: 'http://localhost:3000',
  });
  assert.equal(
    normalizeConfiguredHostEntry('http://evil.com', { isProduction: false }),
    null,
  );
});

test('buildSafeEmailRedirectTo: allows exact configured origins and omits emailRedirectTo for unapproved/spoofed hosts', () => {
  const prodEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    PUBLIC_APP_URL: 'https://learning.rababtech.com',
    VERCEL_URL: 'learning-space-git-main.vercel.app',
    VERCEL_PROJECT_PRODUCTION_URL: 'learning-space.vercel.app',
  };

  const allowMap = getAllowedRedirectOriginMap(prodEnv);
  assert.equal(allowMap.size, 3);

  // Exact matches (via Host or X-Forwarded-Host)
  assert.equal(
    buildSafeEmailRedirectTo({ headers: { host: 'learning.rababtech.com' } }, prodEnv),
    'https://learning.rababtech.com/login',
  );
  assert.equal(
    buildSafeEmailRedirectTo(
      { headers: { 'x-forwarded-host': 'learning-space.vercel.app', host: 'internal.local' } },
      prodEnv,
    ),
    'https://learning-space.vercel.app/login',
  );

  // Attacker / suffix / subdomain / port / protocol spoofing -> undefined (omitted)
  const attackerHeaders: Array<Record<string, string>> = [
    { host: 'evil.com' },
    { 'x-forwarded-host': 'evil.com', host: 'learning.rababtech.com' },
    { host: 'evil-learning-space.vercel.app' },
    { host: 'learning-space.vercel.app.evil.com' },
    { host: 'sub.learning.rababtech.com' },
    { host: 'learning.rababtech.com:8443' },
    { host: 'attacker@learning.rababtech.com' },
    { host: 'learning.rababtech.com/evil' },
    { host: 'localhost:3000' }, // blocked in production
    { host: '127.0.0.1:3000' }, // blocked in production
  ];

  for (const headers of attackerHeaders) {
    assert.equal(
      buildSafeEmailRedirectTo({ headers }, prodEnv),
      undefined,
      `Expected undefined redirect for headers: ${JSON.stringify(headers)}`,
    );
  }

  // Non-production dev mode allows localhost / 127.0.0.1
  const devEnv: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
  assert.equal(
    buildSafeEmailRedirectTo({ headers: { host: 'localhost:3000' } }, devEnv),
    'http://localhost:3000/login',
  );
  assert.equal(
    buildSafeEmailRedirectTo({ headers: { host: 'evil.com' } }, devEnv),
    undefined,
  );
});

test('Migration 004 static SQL security checks (SECURITY INVOKER, fail-closed 503 on missing table/setting, 403 on false)', () => {
  const sqlPath = path.resolve(
    process.cwd(),
    'supabase/migrations/004_before_user_created_auth_hook.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /create\s+or\s+replace\s+function\s+public\.hook_before_user_created\s*\(\s*event\s+jsonb\s*\)/i);
  assert.match(sql, /returns\s+jsonb/i);
  assert.match(sql, /\bsecurity\s+invoker\b/i);
  assert.doesNotMatch(sql, /\bsecurity\s+definer\b/i);
  assert.match(sql, /set\s+search_path\s*=\s*''/i);

  // Missing table must fail closed with HTTP 503 (never return '{}' on null table)
  assert.match(sql, /v_table_oid\s*:=\s*pg_catalog\.to_regclass\(\s*'public\.platform_settings'\s*\)/i);
  const missingTableBranch = sql.match(/if\s+v_table_oid\s+is\s+null\s+then([\s\S]*?)end\s+if;/i);
  assert.ok(missingTableBranch, 'Missing table guard block must exist');
  assert.match(missingTableBranch[1], /'http_code'\s*,\s*503/);
  assert.doesNotMatch(missingTableBranch[1], /return\s+'\{\}'::jsonb/i);

  // Closed registration returns 403; invalid/error returns 503
  assert.match(sql, /'http_code'\s*,\s*403/);
  assert.match(sql, /when\s+others\s+then[\s\S]*?'http_code'\s*,\s*503/i);

  // Least-privilege grants & scoped RLS policy
  assert.match(sql, /revoke\s+all\s+on\s+function\s+public\.hook_before_user_created\(jsonb\)\s+from\s+public/i);
  assert.match(sql, /revoke\s+all\s+on\s+function\s+public\.hook_before_user_created\(jsonb\)\s+from\s+anon/i);
  assert.match(sql, /revoke\s+all\s+on\s+function\s+public\.hook_before_user_created\(jsonb\)\s+from\s+authenticated/i);
  assert.match(sql, /grant\s+usage\s+on\s+schema\s+public\s+to\s+supabase_auth_admin/i);
  assert.match(sql, /grant\s+execute\s+on\s+function\s+public\.hook_before_user_created\(jsonb\)\s+to\s+supabase_auth_admin/i);
  assert.match(sql, /grant\s+select\s*\(\s*key\s*,\s*value\s*\)\s+on\s+table\s+public\.platform_settings\s+to\s+supabase_auth_admin/i);
  assert.match(sql, /create\s+policy\s+"[^"]+"\s+on\s+public\.platform_settings\s+for\s+select\s+to\s+supabase_auth_admin\s+using\s*\(\s*key\s*=\s*'registration_enabled'\s*\)/i);
});
