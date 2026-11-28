import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

const BASE_SELECT = `
  SELECT p.*, c.name AS category_name, s.name AS supplier_name
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN suppliers s ON s.id = p.supplier_id
`;

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toInt = (value, fallback = 0) => Math.trunc(toNumber(value, fallback));

function findProduct(id) {
  return db.prepare(`${BASE_SELECT} WHERE p.id = ?`).get(id);
}

function parseBody(body = {}) {
  return {
    sku: String(body.sku || '').trim().toUpperCase(),
    name: String(body.name || '').trim(),
    category_id: body.category_id ? toInt(body.category_id) : null,
    supplier_id: body.supplier_id ? toInt(body.supplier_id) : null,
    unit: String(body.unit || 'pcs').trim(),
    price: Math.max(0, toNumber(body.price)),
    cost: Math.max(0, toNumber(body.cost)),
    stock: Math.max(0, toInt(body.stock)),
    min_stock: Math.max(0, toInt(body.min_stock)),
    location: String(body.location || '').trim(),
  };
}

function validate(product) {
  const errors = {};
  if (!product.name) errors.name = 'Nama produk wajib diisi.';
  if (!product.sku) errors.sku = 'SKU wajib diisi.';
  if (product.sku && product.sku.length > 32) errors.sku = 'SKU maksimal 32 karakter.';
  if (!product.unit) errors.unit = 'Satuan wajib diisi.';
  return errors;
}

// GET /api/products
router.get('/', (req, res) => {
  const { q = '', category, status } = req.query;
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(100, Math.max(1, toInt(req.query.limit, 10)));

  const where = ['p.is_active = 1'];
  const params = {};

  if (String(q).trim()) {
    where.push('(p.name LIKE @q OR p.sku LIKE @q OR p.location LIKE @q)');
    params.q = `%${String(q).trim()}%`;
  }
  if (category) {
    where.push('p.category_id = @category');
    params.category = toInt(category);
  }
  if (status === 'low') where.push('p.stock <= p.min_stock AND p.stock > 0');
  if (status === 'out') where.push('p.stock = 0');
  if (status === 'safe') where.push('p.stock > p.min_stock');

  const clause = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) AS total FROM products p ${clause}`).get(params).total;
  const rows = db
    .prepare(`${BASE_SELECT} ${clause} ORDER BY p.name COLLATE NOCASE ASC LIMIT @limit OFFSET @offset`)
    .all({ ...params, limit, offset: (page - 1) * limit });

  res.json({
    data: rows,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// GET /api/products/export.csv
router.get('/export.csv', (req, res) => {
  const rows = db.prepare(`${BASE_SELECT} WHERE p.is_active = 1 ORDER BY p.name COLLATE NOCASE ASC`).all();
  const header = ['SKU', 'Nama', 'Kategori', 'Supplier', 'Satuan', 'Harga Jual', 'Harga Beli', 'Stok', 'Stok Minimum', 'Lokasi'];

  const escapeCell = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const lines = [
    header.join(','),
    ...rows.map((row) =>
      [row.sku, row.name, row.category_name, row.supplier_name, row.unit, row.price, row.cost, row.stock, row.min_stock, row.location]
        .map(escapeCell)
        .join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="stokku-produk.csv"');
  res.send(`\uFEFF${lines.join('\n')}`);
});

// GET /api/products/:id
router.get('/:id', (req, res) => {
  const product = findProduct(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

  const movements = db
    .prepare(`
      SELECT m.*, u.name AS user_name
      FROM stock_movements m
      LEFT JOIN users u ON u.id = m.user_id
      WHERE m.product_id = ?
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 20
    `)
    .all(product.id);

  res.json({ data: { ...product, movements } });
});

// POST /api/products
router.post('/', (req, res) => {
  const product = parseBody(req.body);
  const errors = validate(product);
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Data produk belum lengkap.', fields: errors });

  const duplicate = db.prepare('SELECT id FROM products WHERE sku = ?').get(product.sku);
  if (duplicate) return res.status(409).json({ error: 'SKU sudah digunakan produk lain.', fields: { sku: 'SKU sudah dipakai.' } });

  const info = db
    .prepare(`
      INSERT INTO products (sku, name, category_id, supplier_id, unit, price, cost, stock, min_stock, location)
      VALUES (@sku, @name, @category_id, @supplier_id, @unit, @price, @cost, @stock, @min_stock, @location)
    `)
    .run(product);

  if (product.stock > 0) {
    db.prepare(`
      INSERT INTO stock_movements (product_id, user_id, type, quantity, stock_after, note, reference)
      VALUES (?, ?, 'in', ?, ?, 'Stok awal produk', 'INIT')
    `).run(info.lastInsertRowid, req.user.id, product.stock, product.stock);
  }

  res.status(201).json({ data: findProduct(info.lastInsertRowid) });
});

// PUT /api/products/:id
router.put('/:id', (req, res) => {
  const existing = findProduct(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

  const product = parseBody({ ...existing, ...req.body });
  const errors = validate(product);
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Data produk belum lengkap.', fields: errors });

  const duplicate = db.prepare('SELECT id FROM products WHERE sku = ? AND id != ?').get(product.sku, existing.id);
  if (duplicate) return res.status(409).json({ error: 'SKU sudah digunakan produk lain.', fields: { sku: 'SKU sudah dipakai.' } });

  db.prepare(`
    UPDATE products SET
      sku = @sku, name = @name, category_id = @category_id, supplier_id = @supplier_id,
      unit = @unit, price = @price, cost = @cost, stock = @stock, min_stock = @min_stock,
      location = @location, updated_at = datetime('now')
    WHERE id = @id
  `).run({ ...product, id: existing.id });

  res.json({ data: findProduct(existing.id) });
});

// DELETE /api/products/:id  (soft delete agar riwayat mutasi tetap utuh)
router.delete('/:id', (req, res) => {
  const existing = findProduct(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

  db.prepare("UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(existing.id);
  res.json({ ok: true });
});

// POST /api/products/:id/movements
router.post('/:id/movements', (req, res) => {
  const product = findProduct(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

  const type = String(req.body?.type || '');
  if (!['in', 'out', 'adjust'].includes(type)) {
    return res.status(400).json({ error: "Tipe mutasi harus 'in', 'out', atau 'adjust'." });
  }

  const quantity = toInt(req.body?.quantity, 0);
  if (quantity <= 0) return res.status(400).json({ error: 'Jumlah harus lebih dari 0.' });

  let delta = quantity;
  if (type === 'in') delta = quantity;
  if (type === 'out') {
    if (quantity > product.stock) {
      return res.status(409).json({ error: `Stok tidak cukup. Sisa stok saat ini ${product.stock} ${product.unit}.` });
    }
    delta = -quantity;
  }
  if (type === 'adjust') delta = quantity - product.stock;

  const note = String(req.body?.note || '').trim();
  const reference = String(req.body?.reference || '').trim();
  const stockAfter = product.stock + delta;

  const apply = db.transaction(() => {
    db.prepare("UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?").run(stockAfter, product.id);
    const info = db.prepare(`
      INSERT INTO stock_movements (product_id, user_id, type, quantity, stock_after, note, reference)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(product.id, req.user.id, type, Math.abs(delta), stockAfter, note, reference);
    return info.lastInsertRowid;
  });

  const movementId = apply();
  const movement = db.prepare(`
    SELECT m.*, u.name AS user_name, p.name AS product_name, p.sku AS product_sku
    FROM stock_movements m
    LEFT JOIN users u ON u.id = m.user_id
    JOIN products p ON p.id = m.product_id
    WHERE m.id = ?
  `).get(movementId);

  res.status(201).json({ data: { movement, product: findProduct(product.id) } });
});

export default router;
