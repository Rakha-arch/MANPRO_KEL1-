import dotenv from 'dotenv';

dotenv.config();

const truthy = (v) => ['1', 'true', 'yes', 'on'].includes(String(v ?? '').toLowerCase());
const bool = (v, fallback) => (v === undefined || v === '' ? fallback : truthy(v));

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const databaseUrl = (process.env.DATABASE_URL || '').trim();
const dialect = (process.env.DB_DIALECT || (databaseUrl.startsWith('sqlite') ? 'sqlite' : 'postgres')).toLowerCase();

const dbHost = process.env.DB_HOST || '127.0.0.1';
const isLocalHost = ['localhost', '127.0.0.1', '::1', ''].includes(dbHost);

// SSL: 'auto' menyalakan SSL hanya kalau host database bukan localhost
// (Railway, Neon, Supabase, Render, dsb. mewajibkan SSL).
const sslMode = (process.env.DB_SSL || 'auto').toLowerCase();
const sslEnabled =
  sslMode === 'auto' ? (!isLocalHost || isProd) : !['false', '0', 'off', 'disable', 'disabled'].includes(sslMode);

const dialectOptions =
  dialect === 'postgres' && sslEnabled
    ? { ssl: { require: true, rejectUnauthorized: false } }
    : undefined;

export const config = {
  env: nodeEnv,
  isProd,
  port: Number(process.env.PORT || 5000),
  host: process.env.HOST || '0.0.0.0',

  corsOrigin: process.env.CORS_ORIGIN || '*',

  adminPin: process.env.ADMIN_PIN || '',
  autoSeed: bool(process.env.AUTO_SEED, true),

  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',

  publicDir: process.env.PUBLIC_DIR || 'dist',

  db: {
    dialect,
    url: databaseUrl || null,
    name: process.env.DB_NAME || 'sportasync',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    host: dbHost,
    port: Number(process.env.DB_PORT || 5432),
    storage: process.env.DB_STORAGE || 'sportasync.sqlite',
    ssl: sslEnabled,
    dialectOptions
  }
};

// Peringatan konfigurasi yang mudah terlewat saat deploy
export function checkConfig() {
  const warnings = [];

  if (!config.adminPin) {
    warnings.push('ADMIN_PIN belum diisi. Dashboard admin tidak bisa dipakai (semua endpoint admin akan menolak).');
  }
  if (config.adminPin && config.adminPin.length < 4) {
    warnings.push('ADMIN_PIN terlalu pendek, sebaiknya minimal 6 karakter.');
  }
  if (!config.groqApiKey) {
    warnings.push('GROQ_API_KEY belum diisi. Asisten AI otomatis memakai mode jawaban lokal (tanpa AI).');
  }
  if (config.isProd && config.corsOrigin === '*') {
    warnings.push('CORS_ORIGIN masih "*". Aman untuk demo, tapi sebaiknya diisi domain frontend saat production.');
  }

  warnings.forEach((w) => console.warn(`[config] ${w}`));
  return warnings;
}
