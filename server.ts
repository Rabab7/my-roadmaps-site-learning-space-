import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

if (fs.existsSync(path.resolve(process.cwd(), '.env.local'))) {
  dotenv.config({ path: '.env.local' });
}
if (fs.existsSync(path.resolve(process.cwd(), '.env'))) {
  dotenv.config();
}

import publicConfigHandler from './api/public-config.js';
import curriculumHandler from './api/curriculum.js';
import registerHandler from './api/auth/register.js';
import adminSessionHandler from './api/admin/session.js';
import adminOverviewHandler from './api/admin/overview.js';
import adminStudentsHandler from './api/admin/students.js';
import adminSettingsHandler from './api/admin/settings.js';
import adminAuditLogsHandler from './api/admin/audit-logs.js';
import adminCurriculumHandler from './api/admin/curriculum.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

app.disable('x-powered-by');
// Let /api/* handlers parse and validate request streams via readJsonBody() for exact parity with Vercel Serverless
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    next();
    return;
  }
  express.json({ limit: '1mb' })(req, res, next);
});

// Local Express mirrors the Vercel Serverless Functions in /api/* for dev & preview
app.get('/api/health', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    framework: 'Angular 21',
    backend: 'Express',
  });
});

app.all('/api/public-config', (req, res) => {
  void publicConfigHandler(req, res);
});

app.all('/api/curriculum', (req, res) => {
  void curriculumHandler(req, res);
});

app.all('/api/auth/register', (req, res) => {
  void registerHandler(req, res);
});

app.all('/api/admin/session', (req, res) => {
  void adminSessionHandler(req, res);
});

app.all('/api/admin/overview', (req, res) => {
  void adminOverviewHandler(req, res);
});

app.all('/api/admin/students', (req, res) => {
  void adminStudentsHandler(req, res);
});

app.all('/api/admin/settings', (req, res) => {
  void adminSettingsHandler(req, res);
});

app.all('/api/admin/audit-logs', (req, res) => {
  void adminAuditLogsHandler(req, res);
});

app.all('/api/admin/curriculum', (req, res) => {
  void adminCurriculumHandler(req, res);
});

// Ensure Angular 21 bundle exists before serving
const indexFile = path.join(DIST_DIR, 'index.html');
if (!fs.existsSync(indexFile)) {
  console.log('Building Angular 21 application bundle...');
  execSync('npx ng build --configuration=development', { stdio: 'inherit' });
}

app.use(
  express.static(DIST_DIR, {
    index: false,
    maxAge: process.env.NODE_ENV === 'production' ? '1y' : 0,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

// Return explicit 404 JSON for unknown /api/* endpoints
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// SPA fallback route for Angular Router (skip file requests with extensions)
app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    res.status(404).type('text/plain').send('Not Found');
    return;
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(indexFile);
});

app.listen(PORT, HOST, () => {
  console.log(`Learning Space (Angular 21) running at http://${HOST}:${PORT}`);
});
