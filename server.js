import express from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { config, checkConfig } from './server/config.js';
import { connectDatabase, closeDatabase } from './server/db.js';
import { api } from './server/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.disable('x-powered-by');
// Di belakang proxy (Railway/Render/Nginx) supaya req.ip dan protokol benar
app.set('trust proxy', 1);

/* ---------------- CORS ---------------- */
const corsOrigin =
  config.corsOrigin === '*'
    ? '*'
    : config.corsOrigin
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

app.use(
  cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-admin-pin']
  })
);

/* ---------------- Body parser & kompresi ---------------- */
app.use(compression());
app.use(express.json({ limit: '100kb' }));

/* ---------------- Header keamanan dasar ---------------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});

/* ---------------- Log ringan untuk /api ---------------- */
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const started = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - started;
    console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
  });
  next();
});

/* ---------------- Frontend hasil build (dist/) ---------------- */
const publicDir = path.resolve(__dirname, config.publicDir);
const indexFile = path.join(publicDir, 'index.html');
const hasBuild = fs.existsSync(indexFile);

if (hasBuild) {
  app.use(
    express.static(publicDir, {
      index: false,
      maxAge: config.isProd ? '1h' : 0,
      setHeaders: (res, filePath) => {
        // index.html jangan di-cache supaya update langsung terlihat
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      }
    })
  );
  console.log(`Frontend statis dilayani dari ${publicDir}`);
} else {
  console.warn(
    `[warn] Folder build "${config.publicDir}" belum ada. Jalankan "npm run build" untuk membuat frontend produksi.`
  );
}

/* ---------------- API ---------------- */
app.use('/api', api);

/* ---------------- Fallback SPA ---------------- */
app.get('*', (req, res) => {
  if (hasBuild) return res.sendFile(indexFile);

  res
    .status(503)
    .type('text/plain')
    .send(
      'Frontend belum di-build.\n\n' +
        'Jalankan: npm install && npm run build\n' +
        'Lalu:     npm start\n\n' +
        'Untuk mode pengembangan: npm run dev (frontend) + npm run server (backend).'
    );
});

/* ---------------- Error handler ---------------- */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  if (res.headersSent) return;
  res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server.' });
});

/* ---------------- Start ---------------- */
let server;

// Database cloud (Neon/Supabase) kadang "bangun" dulu saat koneksi pertama,
// jadi coba beberapa kali sebelum menyerah — supaya deploy tidak langsung gagal.
async function connectWithRetry(attempts = 6, delayMs = 5000) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await connectDatabase();
      return;
    } catch (err) {
      console.error(`[db] percobaan ${i}/${attempts} gagal: ${err.message}`);
      if (i === attempts) throw err;
      console.log(`[db] mencoba lagi dalam ${delayMs / 1000} detik...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function start() {
  checkConfig();

  try {
    await connectWithRetry();
  } catch (err) {
    console.error('\n[FATAL] Gagal terhubung ke database:', err.message);
    console.error('Periksa DATABASE_URL / DB_HOST / DB_USER / DB_PASSWORD / DB_SSL di file .env.\n');
    process.exit(1);
  }

  server = app.listen(config.port, config.host, () => {
    console.log(`\nSportaSync berjalan di http://localhost:${config.port} (env: ${config.env})`);
    console.log(`Health check: http://localhost:${config.port}/api/health\n`);
  });
}

async function shutdown(signal) {
  console.log(`\n${signal} diterima, menutup server...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    await closeDatabase();
  } catch {
    /* diabaikan */
  }
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
