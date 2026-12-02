const env = import.meta.env || {};

export const ENV = {
  APP_TITLE: env.VITE_APP_TITLE || 'SportaSync',
  DEVELOPER_NAME: 'Derek Dzakir Cadudasa',
  DEVELOPER_NIM: '20240140018',
  UNIVERSITY: 'Universitas Muhammadiyah Yogyakarta',
  GROUP_NAME: 'Kelompok 1 - Kelas A'
};

/**
 * Alamat backend.
 * Kosong = pakai path relatif ("/api/..."), artinya frontend dan backend
 * berada di domain yang sama. Ini paling aman untuk deploy (Railway, Render,
 * VPS) karena tidak perlu setting apa pun.
 *
 * Kalau backend dipisah ke domain lain, isi VITE_API_URL saat build, contoh:
 *   VITE_API_URL=https://sportasync-api.up.railway.app
 */
export const API_URL = String(env.VITE_API_URL || '').replace(/\/+$/, '');
