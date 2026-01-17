// models/OrderModel.js

const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// Schema untuk Detail Item dalam Order
const ItemSchema = new Schema({
  menuId: { type: Schema.Types.ObjectId, ref: 'Menu', required: true },
  quantity: { type: Number, required: true, min: 1 },
  notes: { type: String, default: '' }, 
  menuName: { type: String, required: true },
  menuPrice: { type: Number, required: true },
});

// Schema untuk Order (Pesanan)
const OrderSchema = new Schema({
  customerName: { type: String, default: 'Pelanggan' },
  items: [ItemSchema], 
  totalHarga: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now },
  
  // Status berdasarkan enum terbaru
  status: { 
      type: String, 
      enum: ['Pending', 'Selesai', 'Dibatalkan'],
      default: 'Pending' 
  },
  isDeliveryOrder: {
      type: Boolean,
      default: false
  }
});

module.exports = mongoose.model('Order', OrderSchema);