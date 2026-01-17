// services/OrderService.js (FINAL DENGAN Fitur Notes Pending)

const Menu = require('../models/MenuModel');
const Order = require('../models/OrderModel');

// --- FUNGSI UTAMA: MEMBUAT STRUK/RECEIPT (Disesuaikan dengan status) ---
const generateReceiptData = (order) => {
    const orderTime = new Date(order.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
    const orderDate = new Date(order.timestamp).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });

    let receipt = `\n=================================\nSTRUK WARUNG IBU ENI\n`;
    receipt += `Nama: ${order.customerName}\n`;
    receipt += `Waktu: ${orderDate} - ${orderTime}\n`;
    receipt += `Layanan: ${order.isDeliveryOrder ? 'DELIVERY ORDER' : 'AMBIL SENDIRI'}\n`;
    receipt += `---------------------------------\n`;

    for (const item of order.items) {
        receipt += `${item.quantity}x ${item.menuName} @${item.menuPrice.toLocaleString('id-ID')}\n`; 
        if (item.notes) {
            receipt += `   >> KETERANGAN: ${item.notes.toUpperCase()}\n`;
        }
    }
    receipt += `---------------------------------\n`;
    receipt += `TOTAL: Rp ${order.totalHarga.toLocaleString('id-ID')}\n`;
    receipt += `=================================\n`;
    
    return receipt;
};


// --- FUNGSI 1: MEMBUAT PESANAN BARU ---
const createNewOrder = async (customerName, items, isDeliveryOrder = false) => {
    let totalHarga = 0;
    const menuItems = [];
    const itemUpdates = [];

    // --- VALIDASI AWAL: CEK KETERSEDIAAN DAN STOK ---
    for (const item of items) {
        const menu = await Menu.findById(item.menuId);
        if (!menu) {
            throw new Error(`Menu dengan ID ${item.menuId} tidak ditemukan.`);
        }
        
        if (!menu.isAvailable) {
            throw new Error(`Menu "${menu.nama}" sedang tidak tersedia hari ini (Non-aktif oleh Admin).`);
        }
        
        if (menu.stok === 0 && item.quantity > 0) {
             throw new Error(`Stok "${menu.nama}" sudah habis (Stok = 0). Pesanan Ditolak.`);
        }

        if (menu.stok > 0 && item.quantity > menu.stok) {
            throw new Error(`Stok "${menu.nama}" tidak mencukupi. Tersisa hanya ${menu.stok}.`);
        }

        menuItems.push({
            menuId: menu._id,
            menuName: menu.nama,    
            menuPrice: menu.harga,  
            quantity: item.quantity,
            notes: item.notes || '',
        });
        totalHarga += menu.harga * item.quantity;

        if (menu.stok > 0) {
            itemUpdates.push(
                Menu.findByIdAndUpdate(item.menuId, { 
                    $inc: { stok: -item.quantity } 
                })
            );
        }
    }

    await Promise.all(itemUpdates);

    const newOrder = new Order({
        customerName: customerName,
        items: menuItems,
        totalHarga: totalHarga,
        status: 'Pending', // Menggunakan status 'Pending'
        isDeliveryOrder: isDeliveryOrder 
    });
    await newOrder.save();

    const receiptText = generateReceiptData(newOrder);

    return { newOrder, receiptText };
};


// --- FUNGSI 2: MENGUBAH PESANAN ---
const updateExistingOrder = async (orderId, customerName, newItems, isDeliveryOrder = undefined) => {
    
    const oldOrder = await Order.findById(orderId);
    if (!oldOrder) {
        throw new Error("Pesanan tidak ditemukan.");
    }

    const stockReturnUpdates = oldOrder.items.map(item => {
        return Menu.findByIdAndUpdate(item.menuId, { 
            $inc: { stok: item.quantity }
        });
    });
    await Promise.all(stockReturnUpdates); 
    
    let totalHarga = 0;
    const menuItems = [];
    const stockDeductionUpdates = [];

    for (const item of newItems) {
        const menu = await Menu.findById(item.menuId);
        if (!menu) {
            throw new Error(`Menu dengan ID ${item.menuId} tidak ditemukan. Gagal update.`);
        }
        
        if (!menu.isAvailable) {
            throw new Error(`Menu "${menu.nama}" sedang tidak tersedia hari ini (Non-aktif oleh Admin). Gagal update.`);
        }
        
        if (menu.stok === 0 && item.quantity > 0) {
             throw new Error(`Stok "${menu.nama}" sudah habis (Stok = 0). Gagal update.`);
        }

        if (menu.stok > 0 && item.quantity > menu.stok) {
            throw new Error(`Stok "${menu.nama}" tidak mencukupi. Tersisa hanya ${menu.stok}. Gagal update.`);
        }

        menuItems.push({
            menuId: menu._id,
            menuName: menu.nama,    
            menuPrice: menu.harga,  
            quantity: item.quantity,
            notes: item.notes || '',
        });
        totalHarga += menu.harga * item.quantity;

        if (menu.stok > 0) {
            stockDeductionUpdates.push(
                Menu.findByIdAndUpdate(item.menuId, { 
                    $inc: { stok: -item.quantity } 
                })
            );
        }
    }
    
    await Promise.all(stockDeductionUpdates);
    
    const updateData = {
        customerName: customerName,
        items: menuItems,
        totalHarga: totalHarga,
        timestamp: Date.now() 
    };
    
    if (isDeliveryOrder !== undefined) {
        updateData.isDeliveryOrder = isDeliveryOrder;
    }

    const updatedOrder = await Order.findByIdAndUpdate(orderId, 
        updateData,
        { new: true } 
    );

    const receiptText = generateReceiptData(updatedOrder);

    return { updatedOrder, receiptText };
};


// --- FUNGSI 3: MENGEMBALIKAN STOK ---
const returnCancelledStock = async (orderId) => {
    const order = await Order.findById(orderId);
    if (!order) {
        return false; 
    }

    const stockReturnUpdates = order.items.map(item => {
        return Menu.findByIdAndUpdate(item.menuId, { 
            $inc: { stok: item.quantity }
        });
    });
    
    await Promise.all(stockReturnUpdates);
    return true;
};


// --- FUNGSI 4: MENGAMBIL KETERANGAN PESANAN PENDING PER MENU ---
const getPendingNotesByMenuId = async (menuId) => {
    // Mencari pesanan dengan status 'Pending'
    const pendingOrders = await Order.find({ 
        status: 'Pending',
        'items.menuId': menuId 
    }).select('customerName items'); 

    if (pendingOrders.length === 0) {
        return [];
    }

    const notesList = [];

    pendingOrders.forEach(order => {
        const item = order.items.find(i => i.menuId.toString() === menuId);

        if (item && item.notes) {
            notesList.push({
                customerName: order.customerName,
                notes: item.notes,
                quantity: item.quantity,
                orderId: order._id,
            });
        }
    });

    return notesList;
};


module.exports = {
    createNewOrder,
    updateExistingOrder, 
    generateReceiptData,
    returnCancelledStock, 
    getPendingNotesByMenuId, 
};