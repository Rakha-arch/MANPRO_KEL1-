import 'dotenv/config';
import { connectDatabase, closeDatabase, seedCourts, Court, Booking } from '../server/db.js';

/**
 * Script isi data contoh lapangan.
 *   npm run seed            -> isi kalau tabel lapangan masih kosong
 *   npm run seed -- --force -> hapus semua lapangan lalu isi ulang
 *                              (ditolak kalau masih ada pesanan)
 */
const force = process.argv.includes('--force');

try {
  await connectDatabase();

  if (force) {
    const used = await Booking.count();
    if (used > 0) {
      console.error(`Tidak bisa --force: masih ada ${used} pesanan. Hapus pesanan dulu.`);
      process.exitCode = 1;
    } else {
      const removed = await Court.destroy({ where: {} });
      console.log(`Menghapus ${removed} lapangan lama.`);
      const inserted = await seedCourts({ force: true });
      console.log(`Mengisi ${inserted} lapangan contoh.`);
    }
  } else {
    const inserted = await seedCourts();
    console.log(inserted ? `Mengisi ${inserted} lapangan contoh.` : 'Data lapangan sudah ada, tidak ada yang ditambahkan.');
  }
} catch (err) {
  console.error('Gagal mengisi data:', err.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
