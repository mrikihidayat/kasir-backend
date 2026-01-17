const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI; 

const connectDB = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Koneksi ke MongoDB Berhasil!');
  } catch (err) {
    console.error(`❌ Koneksi MongoDB Gagal: ${err.message}`);
    // Keluar dari proses jika koneksi gagal
    process.exit(1); 
  }
};

module.exports = connectDB;