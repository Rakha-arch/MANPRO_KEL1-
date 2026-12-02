import express from 'express';
import { Sequelize } from 'sequelize';
import { config } from './config.js';
import { Court, Booking, SPORTS, DEFAULT_SLOTS, parseSlots, checkDatabase } from './db.js';
import { todayWIB, nowWIB, chat } from './ai.js';

export const api = express.Router();

/* ===================== Helper ===================== */

const formatBooking = (b) => ({
  id: b.id,
  user: b.user_name,
  court: b.Court ? b.Court.name : 'Lapangan',
  sport: b.Court ? b.Court.sport : '-',
  location: b.Court ? b.Court.location : '',
  date: b.booking_date,
  time: b.time_slot,
  amount: b.amount,
  status: b.status
});

const isDateISO = (s) => {
  const v = String(s || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Jam mulai dari slot "08:00 - 09:00" -> "08:00" */
const slotStart = (slot) => String(slot || '').slice(0, 5);

/** true kalau tanggal+slot sudah lewat (dibandingkan dengan waktu WIB) */
const isPastSlot = (date, slot) => {
  const today = todayWIB();
  if (date < today) return true;
  if (date > today) return false;
  return slotStart(slot) <= nowWIB();
};

const cleanText = (v, max = 120) => String(v ?? '').trim().slice(0, max);

// Proteksi sederhana untuk endpoint admin (PIN diatur di .env)
function requireAdmin(req, res, next) {
  if (!config.adminPin) {
    return res.status(503).json({ success: false, message: 'ADMIN_PIN belum diatur di server.' });
  }
  if (req.get('x-admin-pin') !== config.adminPin) {
    return res.status(401).json({ success: false, message: 'PIN admin salah.' });
  }
  next();
}

/* ===================== Health check ===================== */

api.get('/health', async (req, res) => {
  try {
    await checkDatabase();
    res.json({
      status: 'ok',
      database: 'connected',
      dialect: config.db.dialect,
      uptime: Math.round(process.uptime()),
      time: new Date().toISOString()
    });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'disconnected', message: err.message });
  }
});

/* ===================== Lapangan & statistik (publik, hanya baca) ===================== */

api.get('/courts', async (req, res) => {
  try {
    res.json(await Court.findAll({ order: [['id', 'ASC']] }));
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

api.get('/stats', async (req, res) => {
  try {
    const [courts, bookings, sports] = await Promise.all([
      Court.count(),
      Booking.count(),
      Court.count({ distinct: true, col: 'sport' })
    ]);
    res.json({ courts, bookings, sports });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Slot yang sudah terisi pada tanggal tertentu
api.get('/availability', async (req, res) => {
  try {
    const courtId = Number(req.query.court_id);
    const date = String(req.query.date || '');

    if (!Number.isInteger(courtId) || !isDateISO(date)) {
      return res.status(400).json({ success: false, message: 'court_id dan date wajib diisi dengan benar.' });
    }

    const rows = await Booking.findAll({
      where: { court_id: courtId, booking_date: date },
      attributes: ['time_slot']
    });

    const court = await Court.findByPk(courtId);
    res.json({
      booked: rows.map((r) => r.time_slot),
      slots: court ? parseSlots(court) : []
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ===================== Pemesanan ===================== */

api.post('/bookings', async (req, res) => {
  try {
    const courtId = Number(req.body.court_id);
    const user_name = cleanText(req.body.user_name, 60);
    const booking_date = cleanText(req.body.booking_date, 10);
    const time_slot = cleanText(req.body.time_slot, 20);

    if (!Number.isInteger(courtId) || !user_name || !booking_date || !time_slot) {
      return res.status(400).json({ success: false, message: 'Data pemesanan belum lengkap.' });
    }
    if (user_name.length < 3) {
      return res.status(400).json({ success: false, message: 'Nama pemesan minimal 3 karakter.' });
    }
    if (!isDateISO(booking_date) || booking_date < todayWIB()) {
      return res.status(400).json({ success: false, message: 'Tanggal pemesanan tidak valid.' });
    }

    const court = await Court.findByPk(courtId);
    if (!court) {
      return res.status(404).json({ success: false, message: 'Lapangan tidak ditemukan.' });
    }
    if (!parseSlots(court).includes(time_slot)) {
      return res.status(400).json({ success: false, message: 'Slot waktu tidak tersedia untuk lapangan ini.' });
    }
    if (isPastSlot(booking_date, time_slot)) {
      return res.status(400).json({ success: false, message: 'Slot waktu ini sudah lewat, pilih jam lain.' });
    }

    const existing = await Booking.findOne({ where: { court_id: courtId, booking_date, time_slot } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Maaf, slot waktu ini sudah dipesan orang lain!' });
    }

    // Harga diambil dari database, bukan dari klien
    const created = await Booking.create({
      court_id: courtId,
      user_name,
      booking_date,
      time_slot,
      amount: court.price
    });

    res.status(201).json({
      success: true,
      data: formatBooking({ ...created.toJSON(), Court: court })
    });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ success: false, message: 'Maaf, slot waktu ini sudah dipesan orang lain!' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// Pesanan milik satu orang (berdasarkan nama)
api.get('/my-bookings', async (req, res) => {
  try {
    const name = cleanText(req.query.name, 60).toLowerCase();
    if (!name) return res.status(400).json({ success: false, message: 'Nama wajib diisi.' });

    const rows = await Booking.findAll({
      where: Sequelize.where(Sequelize.fn('lower', Sequelize.col('Booking.user_name')), name),
      include: [{ model: Court, attributes: ['name', 'sport', 'location'] }],
      order: [
        ['booking_date', 'DESC'],
        ['id', 'DESC']
      ]
    });
    res.json(rows.map(formatBooking));
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Pemesan membatalkan pesanannya sendiri (nama harus cocok)
api.delete('/bookings/:id', async (req, res) => {
  try {
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });

    const name = cleanText(req.body?.user_name, 60).toLowerCase();
    if (!name || name !== String(booking.user_name).trim().toLowerCase()) {
      return res.status(403).json({ success: false, message: 'Nama tidak cocok dengan pemesan.' });
    }
    if (isPastSlot(booking.booking_date, booking.time_slot)) {
      return res.status(400).json({ success: false, message: 'Pesanan yang sudah lewat tidak bisa dibatalkan.' });
    }

    await booking.destroy();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ===================== Admin (semua butuh PIN) ===================== */

api.post('/admin/login', (req, res) => {
  if (!config.adminPin) {
    return res.status(503).json({ success: false, message: 'ADMIN_PIN belum diatur di server.' });
  }
  if (String(req.body?.pin || '') !== config.adminPin) {
    return res.status(401).json({ success: false, message: 'PIN admin salah.' });
  }
  res.json({ success: true });
});

api.get('/bookings', requireAdmin, async (req, res) => {
  try {
    const rows = await Booking.findAll({
      include: [{ model: Court, attributes: ['name', 'sport', 'location'] }],
      order: [['id', 'DESC']]
    });
    res.json(rows.map(formatBooking));
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

api.delete('/admin/bookings/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Booking.destroy({ where: { id: req.params.id } });
    if (!deleted) return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/** Validasi & normalisasi payload lapangan */
function parseCourtPayload(body, existing = null) {
  const name = cleanText(body.name, 120);
  const sport = cleanText(body.sport, 40);
  const price = parseInt(body.price, 10);
  const location = cleanText(body.location, 120) || 'Yogyakarta';
  const facilities = cleanText(body.facilities, 300);

  if (!name) return { error: 'Nama lapangan wajib diisi.' };
  if (!SPORTS.includes(sport)) return { error: `Olahraga harus salah satu dari: ${SPORTS.join(', ')}.` };
  if (!Number.isInteger(price) || price <= 0) return { error: 'Harga harus berupa angka lebih dari 0.' };

  let slots = Array.isArray(body.slots) ? body.slots.map((s) => cleanText(s, 20)).filter(Boolean) : [];

  // Saat update sebagian (misal hanya harga), slot lama dipertahankan
  if (!slots.length && existing) slots = parseSlots(existing);
  if (!slots.length) slots = DEFAULT_SLOTS;

  return { value: { name, sport, price, location, facilities, available_slots: JSON.stringify(slots) } };
}

// Tambah lapangan baru (HANYA admin)
api.post('/admin/courts', requireAdmin, async (req, res) => {
  try {
    const { error, value } = parseCourtPayload(req.body);
    if (error) return res.status(400).json({ success: false, message: error });

    const court = await Court.create(value);
    res.status(201).json({ success: true, data: court });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Ubah lapangan (HANYA admin)
api.put('/admin/courts/:id', requireAdmin, async (req, res) => {
  try {
    const court = await Court.findByPk(req.params.id);
    if (!court) return res.status(404).json({ success: false, message: 'Lapangan tidak ditemukan.' });

    const { error, value } = parseCourtPayload({ ...court.toJSON(), ...req.body }, court);
    if (error) return res.status(400).json({ success: false, message: error });

    await court.update(value);
    res.json({ success: true, data: court });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Hapus lapangan (HANYA admin, ditolak kalau sudah punya pesanan)
api.delete('/admin/courts/:id', requireAdmin, async (req, res) => {
  try {
    const court = await Court.findByPk(req.params.id);
    if (!court) return res.status(404).json({ success: false, message: 'Lapangan tidak ditemukan.' });

    const used = await Booking.count({ where: { court_id: court.id } });
    if (used > 0) {
      return res.status(400).json({
        success: false,
        message: `Lapangan ini punya ${used} pesanan. Hapus pesanannya dulu.`
      });
    }

    await court.destroy();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ===================== Asisten AI ===================== */

// Pembatas sederhana: maksimal 20 pesan per menit per alamat IP
const chatHits = new Map();
function chatLimiter(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const hits = (chatHits.get(key) || []).filter((t) => now - t < 60000);

  if (hits.length >= 20) {
    return res.status(429).json({ success: false, reply: 'Terlalu banyak pesan. Coba lagi sebentar lagi.' });
  }

  hits.push(now);
  chatHits.set(key, hits);

  // Bersihkan entri lama supaya memori tidak tumbuh terus
  if (chatHits.size > 500) {
    for (const [k, v] of chatHits) {
      if (!v.some((t) => now - t < 60000)) chatHits.delete(k);
    }
  }
  next();
}

api.post('/ai-chat', chatLimiter, async (req, res) => {
  try {
    const message = cleanText(req.body?.message, 500);

    if (!message) {
      return res.status(400).json({ success: false, reply: 'Pesan tidak boleh kosong.' });
    }
    if (String(req.body?.message || '').length > 500) {
      return res.status(400).json({ success: false, reply: 'Pesan terlalu panjang (maksimal 500 karakter).' });
    }

    const history = Array.isArray(req.body.history)
      ? req.body.history
          .filter((m) => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string')
          .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }))
          .slice(-10)
      : [];

    const { reply, source } = await chat(message, history);
    res.json({ success: true, reply, source });
  } catch (err) {
    console.error('Gagal memproses chat:', err);
    res.status(500).json({ success: false, reply: 'Maaf, terjadi kesalahan saat memproses pertanyaan.' });
  }
});

// 404 khusus area API (biar tidak tertangkap fallback SPA)
api.use((req, res) => {
  res.status(404).json({ success: false, message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.` });
});
