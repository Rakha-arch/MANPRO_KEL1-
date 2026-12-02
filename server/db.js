import { Sequelize, DataTypes } from 'sequelize';
import { config } from './config.js';

const { db } = config;

/**
 * Membuat instance Sequelize.
 * Mendukung dua cara konfigurasi:
 *  1. DATABASE_URL  -> satu connection string (paling umum di Railway/Neon/Supabase)
 *  2. DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD -> variabel terpisah
 * Selain PostgreSQL, dialect "sqlite" didukung untuk demo/latihan tanpa server database.
 */
function createSequelize() {
  const common = {
    logging: false,
    dialectOptions: db.dialectOptions,
    pool: { max: 5, min: 0, acquire: 30000, idle: 10000 }
  };

  if (db.dialect === 'sqlite') {
    return new Sequelize({ dialect: 'sqlite', storage: db.storage, logging: false });
  }

  if (db.url) {
    return new Sequelize(db.url, { dialect: db.dialect, ...common });
  }

  return new Sequelize(db.name, db.user, db.password, {
    host: db.host,
    port: db.port,
    dialect: db.dialect,
    ...common
  });
}

export const sequelize = createSequelize();

// Model Court (Lapangan)
export const Court = sequelize.define('Court', {
  name: { type: DataTypes.STRING, allowNull: false },
  sport: { type: DataTypes.STRING, allowNull: false },
  price: { type: DataTypes.INTEGER, allowNull: false },
  image: { type: DataTypes.STRING },
  location: { type: DataTypes.STRING },
  facilities: { type: DataTypes.TEXT },
  available_slots: { type: DataTypes.TEXT } // daftar jam dalam format JSON string
});

// Model Booking (Pemesanan)
export const Booking = sequelize.define(
  'Booking',
  {
    user_name: { type: DataTypes.STRING, allowNull: false },
    booking_date: { type: DataTypes.STRING, allowNull: false },
    time_slot: { type: DataTypes.STRING, allowNull: false },
    amount: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: 'Terkonfirmasi' }
  },
  {
    // Cegah double-booking di level database
    indexes: [
      { unique: true, fields: ['court_id', 'booking_date', 'time_slot'] },
      { fields: ['user_name'] }
    ]
  }
);

Court.hasMany(Booking, { foreignKey: 'court_id', onDelete: 'RESTRICT' });
Booking.belongsTo(Court, { foreignKey: 'court_id' });

export const SPORTS = ['Futsal', 'Basket', 'Padel', 'Tenis'];

export const DEFAULT_SLOTS = [
  '08:00 - 09:00',
  '09:00 - 10:00',
  '10:00 - 11:00',
  '15:00 - 16:00',
  '16:00 - 17:00',
  '17:00 - 18:00',
  '19:00 - 20:00',
  '20:00 - 21:00'
];

export const parseSlots = (court) => {
  try {
    const parsed = JSON.parse(court.available_slots);
    return Array.isArray(parsed) && parsed.length ? parsed : [];
  } catch {
    return [];
  }
};

// Data contoh (dipakai script `npm run seed` dan saat AUTO_SEED aktif)
export const DEMO_COURTS = [
  {
    name: 'Lapangan Futsal Champion',
    sport: 'Futsal',
    price: 120000,
    location: 'Yogyakarta',
    facilities: 'Rumput Sintetis, Shower, AC',
    available_slots: JSON.stringify(DEFAULT_SLOTS)
  },
  {
    name: 'Arena Basket Ballerz',
    sport: 'Basket',
    price: 100000,
    location: 'Yogyakarta',
    facilities: 'Indoor Parquet, Scoreboard LED',
    available_slots: JSON.stringify(DEFAULT_SLOTS)
  },
  {
    name: 'Padel Hub Central',
    sport: 'Padel',
    price: 150000,
    location: 'Yogyakarta',
    facilities: 'Panoramic Glass, Premium Racket',
    available_slots: JSON.stringify(DEFAULT_SLOTS)
  },
  {
    name: 'Tenis Court Grand',
    sport: 'Tenis',
    price: 130000,
    location: 'Yogyakarta',
    facilities: 'Hard Court, Floodlight Pro',
    available_slots: JSON.stringify(DEFAULT_SLOTS)
  }
];

export async function seedCourts({ force = false } = {}) {
  if (!force && (await Court.count()) > 0) return 0;
  await Court.bulkCreate(DEMO_COURTS);
  return DEMO_COURTS.length;
}

// Hubungkan, sinkronkan tabel, dan isi data awal bila kosong
export async function connectDatabase() {
  await sequelize.authenticate();
  console.log(`Database ${db.dialect} berhasil terhubung.`);

  await sequelize.sync();
  console.log('Tabel database disinkronkan.');

  if (config.autoSeed) {
    const inserted = await seedCourts();
    if (inserted) console.log(`Data contoh lapangan diisi (${inserted} baris).`);
  }
}

export async function checkDatabase() {
  await sequelize.authenticate();
  return true;
}

export async function closeDatabase() {
  await sequelize.close();
}
