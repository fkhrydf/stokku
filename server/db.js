import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { hashPassword } from './lib/password.js';

const dataDir = path.join(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, process.env.DB_FILE || 'inventory.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    price REAL NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    min_stock INTEGER NOT NULL DEFAULT 0,
    location TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('in', 'out', 'adjust')),
    quantity INTEGER NOT NULL,
    stock_after INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    reference TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
  CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
  CREATE INDEX IF NOT EXISTS idx_movements_product ON stock_movements(product_id);
  CREATE INDEX IF NOT EXISTS idx_movements_created ON stock_movements(created_at);
`);

/**
 * Mengisi data awal: akun admin dan contoh katalog.
 * Aman dipanggil berulang kali (idempotent).
 */
export function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;

  if (userCount === 0) {
    const name = process.env.ADMIN_NAME || 'Admin Stokku';
    const email = (process.env.ADMIN_EMAIL || 'admin@stokku.id').toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'admin12345';

    db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, email, hashPassword(password), 'admin');
  }

  const productCount = db.prepare('SELECT COUNT(*) AS total FROM products').get().total;
  if (productCount > 0) return;

  const insertCategory = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
  const categories = {
    elektronik: insertCategory.run('Elektronik', 'Perangkat dan aksesori elektronik').lastInsertRowid,
    atk: insertCategory.run('Alat Tulis', 'Kebutuhan tulis-menulis kantor').lastInsertRowid,
    kebersihan: insertCategory.run('Kebersihan', 'Perlengkapan kebersihan').lastInsertRowid,
    minuman: insertCategory.run('Minuman', 'Stok minuman karyawan').lastInsertRowid,
    jaringan: insertCategory.run('Jaringan', 'Perangkat jaringan dan kabel').lastInsertRowid,
  };

  const insertSupplier = db.prepare(
    'INSERT INTO suppliers (name, contact_name, phone, email, address) VALUES (?, ?, ?, ?, ?)'
  );
  const suppliers = {
    nusantara: insertSupplier.run('PT Nusantara Elektronik', 'Rina Wijaya', '021-5566778', 'sales@nusantara-elektronik.co.id', 'Jakarta Barat').lastInsertRowid,
    sinarJaya: insertSupplier.run('CV Sinar Jaya Office', 'Budi Santoso', '022-4455667', 'order@sinarjaya.co.id', 'Bandung').lastInsertRowid,
    segar: insertSupplier.run('PT Sumber Segar', 'Dewi Lestari', '031-7788990', 'cs@sumbersegar.co.id', 'Surabaya').lastInsertRowid,
  };

  const insertProduct = db.prepare(`
    INSERT INTO products (sku, name, category_id, supplier_id, unit, price, cost, stock, min_stock, location)
    VALUES (@sku, @name, @category_id, @supplier_id, @unit, @price, @cost, @stock, @min_stock, @location)
  `);

  const products = [
    { sku: 'ELK-001', name: 'Laptop Lenovo ThinkPad E14', category_id: categories.elektronik, supplier_id: suppliers.nusantara, unit: 'unit', price: 12500000, cost: 11200000, stock: 8, min_stock: 4, location: 'Rak A1' },
    { sku: 'ELK-002', name: 'Monitor LG 24" IPS', category_id: categories.elektronik, supplier_id: suppliers.nusantara, unit: 'unit', price: 1850000, cost: 1620000, stock: 3, min_stock: 5, location: 'Rak A2' },
    { sku: 'ELK-003', name: 'Keyboard Mechanical Keychron K2', category_id: categories.elektronik, supplier_id: suppliers.nusantara, unit: 'unit', price: 1150000, cost: 980000, stock: 14, min_stock: 6, location: 'Rak A3' },
    { sku: 'ELK-004', name: 'Mouse Logitech MX Master 3S', category_id: categories.elektronik, supplier_id: suppliers.nusantara, unit: 'unit', price: 1450000, cost: 1280000, stock: 11, min_stock: 5, location: 'Rak A3' },
    { sku: 'ELK-005', name: 'Headset Jabra Evolve 20', category_id: categories.elektronik, supplier_id: suppliers.nusantara, unit: 'unit', price: 875000, cost: 720000, stock: 2, min_stock: 4, location: 'Rak A4' },
    { sku: 'ATK-001', name: 'Kertas HVS A4 80gsm (Rim)', category_id: categories.atk, supplier_id: suppliers.sinarJaya, unit: 'rim', price: 58000, cost: 46000, stock: 46, min_stock: 20, location: 'Rak B1' },
    { sku: 'ATK-002', name: 'Pulpen Gel Hitam 0.5mm', category_id: categories.atk, supplier_id: suppliers.sinarJaya, unit: 'pcs', price: 6500, cost: 4200, stock: 120, min_stock: 50, location: 'Rak B2' },
    { sku: 'ATK-003', name: 'Sticky Notes 76x76mm', category_id: categories.atk, supplier_id: suppliers.sinarJaya, unit: 'pack', price: 12500, cost: 9000, stock: 18, min_stock: 15, location: 'Rak B2' },
    { sku: 'ATK-004', name: 'Map Plastik Folio', category_id: categories.atk, supplier_id: suppliers.sinarJaya, unit: 'pcs', price: 4000, cost: 2500, stock: 0, min_stock: 25, location: 'Rak B3' },
    { sku: 'KBR-001', name: 'Sabun Cuci Tangan 500ml', category_id: categories.kebersihan, supplier_id: suppliers.segar, unit: 'botol', price: 28000, cost: 19500, stock: 24, min_stock: 12, location: 'Gudang C1' },
    { sku: 'KBR-002', name: 'Tisu Gulung Jumbo', category_id: categories.kebersihan, supplier_id: suppliers.segar, unit: 'pack', price: 42000, cost: 33000, stock: 9, min_stock: 10, location: 'Gudang C1' },
    { sku: 'KBR-003', name: 'Pembersih Lantai 2L', category_id: categories.kebersihan, supplier_id: suppliers.segar, unit: 'botol', price: 35000, cost: 26000, stock: 15, min_stock: 8, location: 'Gudang C2' },
    { sku: 'MNM-001', name: 'Kopi Robusta Bubuk 250g', category_id: categories.minuman, supplier_id: suppliers.segar, unit: 'pack', price: 48000, cost: 37000, stock: 32, min_stock: 15, location: 'Pantry' },
    { sku: 'MNM-002', name: 'Air Mineral 600ml (Karton)', category_id: categories.minuman, supplier_id: suppliers.segar, unit: 'karton', price: 52000, cost: 43000, stock: 7, min_stock: 10, location: 'Pantry' },
    { sku: 'JRG-001', name: 'Kabel UTP Cat6 305m', category_id: categories.jaringan, supplier_id: suppliers.nusantara, unit: 'roll', price: 1450000, cost: 1210000, stock: 4, min_stock: 2, location: 'Gudang C3' },
    { sku: 'JRG-002', name: 'Switch TP-Link 8 Port', category_id: categories.jaringan, supplier_id: suppliers.nusantara, unit: 'unit', price: 425000, cost: 350000, stock: 6, min_stock: 3, location: 'Gudang C3' },
  ];

  const insertMovement = db.prepare(`
    INSERT INTO stock_movements (product_id, user_id, type, quantity, stock_after, note, reference, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const admin = db.prepare('SELECT id FROM users ORDER BY id LIMIT 1').get();

  const seed = db.transaction(() => {
    for (const product of products) {
      insertProduct.run(product);
    }

    // Riwayat mutasi 7 hari terakhir supaya grafik dashboard langsung terisi.
    const rows = db.prepare('SELECT id, stock FROM products').all();
    for (let day = 6; day >= 0; day -= 1) {
      const date = new Date();
      date.setDate(date.getDate() - day);
      const stamp = (hour) => {
        const d = new Date(date);
        d.setHours(hour, 15, 0, 0);
        return d.toISOString().slice(0, 19).replace('T', ' ');
      };

      rows.forEach((row, index) => {
        if ((index + day) % 3 === 0) {
          const qty = 2 + ((index + day) % 5);
          insertMovement.run(row.id, admin ? admin.id : null, 'in', qty, row.stock, 'Penerimaan barang dari supplier', `PO-2026${String(day + 1).padStart(2, '0')}`, stamp(9));
        }
        if ((index + day) % 4 === 1) {
          const qty = 1 + ((index + day) % 3);
          insertMovement.run(row.id, admin ? admin.id : null, 'out', qty, row.stock, 'Permintaan divisi operasional', `REQ-${String(100 + index)}`, stamp(14));
        }
      });
    }
  });

  seed();
}

export default db;
