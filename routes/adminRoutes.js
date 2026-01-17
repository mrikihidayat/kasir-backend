// routes/adminRoutes.js (FINAL DENGAN SEMUA FITUR & KUANTITAS TERPESAN)

const express = require('express');
const router = express.Router();
const Menu = require('../models/MenuModel');
const Order = require('../models/OrderModel');
const OrderService = require('../services/OrderService'); 

// =======================================================
// A. ROUTES UNTUK MANAJEMEN MENU (CRUD & NOTES PENDING)
// =======================================================

router.post('/menu', async (req, res) => {
    try {
        const { nama, harga, stok } = req.body;
        let menu = await Menu.findOne({ nama }); 

        if (menu) {
            menu.harga = harga;
            menu.stok = stok !== undefined ? stok : menu.stok;
            await menu.save();
            res.json({ message: 'Menu berhasil diperbarui.', menu });
        } else {
            menu = new Menu({ nama, harga, stok });
            await menu.save();
            res.status(201).json({ message: 'Menu baru berhasil ditambahkan.', menu });
        }
    } catch (error) {
        res.status(500).json({ message: 'Gagal memproses menu.', error: error.message });
    }
});

router.get('/menu', async (req, res) => {
    try {
        // Urutkan berdasarkan ID agar sesuai urutan input (Prioritas Harian)
        const menus = await Menu.find().sort({ _id: 1 }); 
        res.json(menus);
    } catch (error) {
        res.status(500).json({ message: 'Gagal mengambil daftar menu manajemen.' });
    }
});

// [GET] /api/admin/menu/:menuId/pending-notes: Mengambil semua notes untuk menu Pending
router.get('/menu/:menuId/pending-notes', async (req, res) => {
    try {
        const menuId = req.params.menuId;
        
        const menu = await Menu.findById(menuId).select('nama');
        if (!menu) {
            return res.status(404).json({ message: 'Menu tidak ditemukan.' });
        }

        const notesList = await OrderService.getPendingNotesByMenuId(menuId);

        res.json({
            menuName: menu.nama,
            notesList: notesList,
            message: `Berhasil mengambil keterangan (notes) dari ${notesList.length} pesanan Pending untuk ${menu.nama}.`
        });

    } catch (error) {
        res.status(500).json({ message: 'Gagal mengambil keterangan pesanan: ' + error.message });
    }
});

router.put('/menu/:id/toggle', async (req, res) => {
    try {
        const menu = await Menu.findById(req.params.id);
        if (!menu) return res.status(404).json({ message: 'Menu tidak ditemukan.' });

        menu.isAvailable = !menu.isAvailable;
        await menu.save();

        res.json({ 
            message: `Status ${menu.nama} berhasil diubah menjadi ${menu.isAvailable ? 'Tersedia' : 'Habis/Non-aktif'}.`, 
            isAvailable: menu.isAvailable 
        });
    } catch (error) {
        res.status(500).json({ message: 'Gagal mengubah status menu.' });
    }
});

router.delete('/menu/:id', async (req, res) => {
    try {
        const menuId = req.params.id;
        
        const deletedMenu = await Menu.findByIdAndDelete(menuId);

        if (!deletedMenu) {
            return res.status(404).json({ message: 'Menu tidak ditemukan.' });
        }

        res.json({ 
            message: `Menu "${deletedMenu.nama}" berhasil dihapus.`,
            deletedId: menuId
        });
    } catch (error) {
        res.status(500).json({ 
            message: 'Gagal menghapus menu. Pastikan ID menu valid.', 
            error: error.message 
        });
    }
});

// =======================================================
// B. ROUTES UNTUK MANAJEMEN PESANAN (CRUD, Detail)
// =======================================================

// [POST] /api/admin/order: Tambah Pesanan Baru
router.post('/order', async (req, res) => {
  try {
    const { customerName, items, isDeliveryOrder } = req.body; 
    
    const { newOrder, receiptText } = await OrderService.createNewOrder(customerName, items, isDeliveryOrder || false);

    res.status(201).json({ 
        message: 'Pesanan berhasil dibuat!', 
        orderId: newOrder._id,
        receipt: receiptText
    });

  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// [PUT] /api/admin/order/:id: Edit Pesanan 
router.put('/order/:id', async (req, res) => {
    try {
        const { customerName, items, isDeliveryOrder } = req.body;
        
        const { updatedOrder, receiptText } = await OrderService.updateExistingOrder(
            req.params.id, 
            customerName, 
            items,
            isDeliveryOrder
        );

        res.json({ 
            message: 'Pesanan berhasil diubah!', 
            orderId: updatedOrder._id,
            receipt: receiptText
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// [PUT] /api/admin/order/:id/confirm: KONFIRMASI PESANAN SELESAI
router.put('/order/:id/confirm', async (req, res) => {
    try {
        const orderId = req.params.id;
        
        const confirmedOrder = await Order.findByIdAndUpdate(orderId, 
            { status: 'Selesai' }, // Mengubah status menjadi Selesai
            { new: true }
        ).select('customerName status'); 

        if (!confirmedOrder) {
            return res.status(404).json({ message: 'Pesanan tidak ditemukan.' });
        }

        res.json({ 
            message: `Pesanan dari ${confirmedOrder.customerName} telah dikonfirmasi SELESAI.`, 
            order: confirmedOrder
        });

    } catch (error) {
        res.status(500).json({ message: 'Gagal mengonfirmasi pesanan.' });
    }
});

// [DELETE] /api/admin/order/:id: Hapus Pesanan (Dikerjakan Admin)
router.delete('/order/:id', async (req, res) => {
    try {
        const orderId = req.params.id;
        
        await OrderService.returnCancelledStock(orderId);
        // Mengubah status ke 'Batal' sebelum dihapus
        const deletedOrder = await Order.findByIdAndUpdate(orderId, { status: 'Batal' });
        await Order.findByIdAndDelete(orderId);

        if (!deletedOrder) {
            return res.status(404).json({ message: 'Pesanan tidak ditemukan.' });
        }

        res.json({ 
            message: `Pesanan dari ${deletedOrder.customerName} berhasil dihapus/dibatalkan.`, 
            deletedId: orderId 
        });

    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// [GET] /api/admin/order/:id: Mengambil Detail Pesanan (untuk Form Edit dan Cetak)
router.get('/order/:id', async (req, res) => {
    try {
        const orderId = req.params.id;
        const order = await Order.findById(orderId);
        
        if (!order) {
            return res.status(404).json({ message: 'Pesanan tidak ditemukan.' });
        }

        const receiptText = OrderService.generateReceiptData(order); 
        
        res.json({
            message: "Detail pesanan berhasil diambil.",
            order: order,
            receiptText: receiptText 
        });

    } catch (error) {
        res.status(500).json({ message: 'Gagal mengambil detail pesanan.' });
    }
});

// =======================================================
// C. ROUTES UNTUK LIST PESANAN & REKAP (Reporting)
// =======================================================

router.get('/orders', async (req, res) => {
  try {
    const ordersList = await Order.find().select('customerName totalHarga timestamp status isDeliveryOrder').sort({ timestamp: -1 });
    res.json(ordersList); 
  } catch (error) {
    res.status(500).json({ message: 'Gagal mengambil data orderan.' });
  }
});

// [GET] /api/admin/rekap: FINAL DENGAN KUANTITAS TERPESAN
router.get('/rekap', async (req, res) => {
    try {
        // Urutkan menu berdasarkan ID agar sesuai urutan input (Prioritas Harian)
        const menuStatus = await Menu.find().sort({ _id: 1 });
        
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        const totalOrdersToday = await Order.countDocuments({ timestamp: { $gte: startOfDay } });
        
        const omzetResult = await Order.aggregate([
            { $match: { timestamp: { $gte: startOfDay } } },
            { $group: { _id: null, totalOmzet: { $sum: '$totalHarga' } } }
        ]);
        const omzetToday = omzetResult.length > 0 ? omzetResult[0].totalOmzet : 0;
        
        // REVISI PENTING: Hitung Total Quantity Ordered/Pending (status 'Pending')
        const orderedQuantities = await Order.aggregate([
            { $match: { 
                timestamp: { $gte: startOfDay }, 
                status: 'Pending' // Filter status HANYA 'Pending' (Terpesan)
            } },
            { $unwind: '$items' },
            { $group: {
                _id: '$items.menuId',
                totalOrdered: { $sum: '$items.quantity' } // Ganti nama metrik menjadi totalOrdered
            }}
        ]);
        
        // Gabungkan data
        const menuStatusWithSales = menuStatus.map(menu => {
            const orderedData = orderedQuantities.find(s => s._id.equals(menu._id));
            return {
                ...menu.toObject(), 
                totalOrdered: orderedData ? orderedData.totalOrdered : 0 // Menggunakan totalOrdered
            };
        });


        res.json({
            menuStatus: menuStatusWithSales, 
            totalOrdersToday, 
            omzetToday, 
            message: 'Rekap data hari ini berhasil diambil.'
        });
    } catch (error) {
        res.status(500).json({ message: 'Gagal membuat rekap data.' });
    }
});


module.exports = router;