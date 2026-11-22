import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

import { buildPublicConfig } from './api/public-config';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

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

app.get('/api/public-config', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildPublicConfig());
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

// SPA fallback route for Angular Router
app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(indexFile);
});

app.listen(PORT, HOST, () => {
  console.log(`Learning Space (Angular 21) running at http://${HOST}:${PORT}`);
});
