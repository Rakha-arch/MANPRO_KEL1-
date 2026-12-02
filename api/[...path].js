import express from 'express';
import cors from 'cors';
import { api } from '../server/api.js';
import { connectDatabase } from '../server/db.js';
import { checkConfig } from '../server/config.js';

/**
 * Entry point untuk Vercel (Serverless Function).
 * File ini menangkap semua request /api/* lewat catch-all route,
 * jadi backend Express bisa jalan tanpa server sendiri.
 *
 * Database tetap butuh PostgreSQL (mis. Neon) lewat env DATABASE_URL.
 */

let initPromise = null;

function ensureDatabase() {
  if (!initPromise) {
    initPromise = connectDatabase().catch((err) => {
      // Jangan simpan promise gagal, biar percobaan berikutnya bisa connect lagi
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

const app = express();
app.disable('x-powered-by');

app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-admin-pin']
  })
);
app.use(express.json({ limit: '100kb' }));

// Siapkan database sekali per instance function (cold start)
app.use(async (req, res, next) => {
  try {
    await ensureDatabase();
    next();
  } catch (err) {
    console.error('[serverless] database gagal:', err.message);
    res.status(503).json({
      success: false,
      message: `Database belum terhubung: ${err.message}. Periksa DATABASE_URL di Environment Variables.`
    });
  }
});

// Vercel bisa mengirim path lengkap ("/api/courts") atau tanpa prefix ("/courts"),
// jadi router dipasang di dua tempat supaya dua-duanya jalan.
app.use('/api', api);
app.use('/', api);

checkConfig();

export default app;
