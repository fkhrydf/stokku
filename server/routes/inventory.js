import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

const toInt = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
};

/* ---------------------------------- Kategori -------------------------------- */
router.get('/categories', (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, COUNT(p.id) AS product_count, COALESCE(SUM(p.stock), 0) AS total_stock
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
    GROUP BY c.id
    ORDER BY c.name COLLATE NOCASE ASC
  `).all();
  res.json({ data: rows });
});

router.post('/categories', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  if (!name) return res.status(400).json({ error: 'Nama kategori wajib diisi.' });

  const duplicate = db.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE').get(name);
  if (duplicate) return res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });

  const info = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name, description);
  res.status(201).json({ data: db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/categories/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Kategori tidak ditemukan.' });

  const name = String(req.body?.name ?? existing.name).trim();
  const description = String(req.body?.description ?? existing.description).trim();
  if (!name) return res.status(400).json({ error: 'Nama kategori wajib diisi.' });

  const duplicate = db.prepare('SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND id != ?').get(name, existing.id);
  if (duplicate) return res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });

  db.prepare('UPDATE categories SET name = ?, description = ? WHERE id = ?').run(name, description, existing.id);
  res.json({ data: db.prepare('SELECT * FROM categories WHERE id = ?').get(existing.id) });
});

router.delete('/categories/:id', (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS total FROM products WHERE category_id = ? AND is_active = 1').get(req.params.id).total;
  if (used > 0) {
    return res.status(409).json({ error: `Kategori masih dipakai oleh ${used} produk. Pindahkan produk terlebih dahulu.` });
  }
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
  res.json({ ok: true });
});

/* --------------------------------- Supplier -------------------------------- */
router.get('/suppliers', (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, COUNT(p.id) AS product_count
    FROM suppliers s
    LEFT JOIN products p ON p.supplier_id = s.id AND p.is_active = 1
    GROUP BY s.id
    ORDER BY s.name COLLATE NOCASE ASC
  `).all();
  res.json({ data: rows });
});

function supplierPayload(body = {}, existing = {}) {
  return {
    name: String(body.name ?? existing.name ?? '').trim(),
    contact_name: String(body.contact_name ?? existing.contact_name ?? '').trim(),
    phone: String(body.phone ?? existing.phone ?? '').trim(),
    email: String(body.email ?? existing.email ?? '').trim(),
    address: String(body.address ?? existing.address ?? '').trim(),
  };
}

router.post('/suppliers', (req, res) => {
  const payload = supplierPayload(req.body);
  if (!payload.name) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });

  const info = db.prepare(
    'INSERT INTO suppliers (name, contact_name, phone, email, address) VALUES (@name, @contact_name, @phone, @email, @address)'
  ).run(payload);

  res.status(201).json({ data: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(info.lastInsertRowid) });
});

router.put('/suppliers/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });

  const payload = supplierPayload(req.body, existing);
  if (!payload.name) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });

  db.prepare(`
    UPDATE suppliers SET name = @name, contact_name = @contact_name, phone = @phone, email = @email, address = @address
    WHERE id = @id
  `).run({ ...payload, id: existing.id });

  res.json({ data: db.prepare('SELECT * FROM suppliers WHERE id = ?').get(existing.id) });
});

router.delete('/suppliers/:id', (req, res) => {
  const used = db.prepare('SELECT COUNT(*) AS total FROM products WHERE supplier_id = ? AND is_active = 1').get(req.params.id).total;
  if (used > 0) {
    return res.status(409).json({ error: `Supplier masih terhubung dengan ${used} produk.` });
  }
  const info = db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
  res.json({ ok: true });
});

/* --------------------------------- Mutasi ---------------------------------- */
router.get('/movements', (req, res) => {
  const { type, product_id: productId, q = '' } = req.query;
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(100, Math.max(1, toInt(req.query.limit, 12)));

  const where = [];
  const params = {};

  if (['in', 'out', 'adjust'].includes(String(type))) {
    where.push('m.type = @type');
    params.type = String(type);
  }
  if (productId) {
    where.push('m.product_id = @productId');
    params.productId = toInt(productId);
  }
  if (String(q).trim()) {
    where.push('(p.name LIKE @q OR p.sku LIKE @q OR m.reference LIKE @q)');
    params.q = `%${String(q).trim()}%`;
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`
    SELECT COUNT(*) AS total FROM stock_movements m JOIN products p ON p.id = m.product_id ${clause}
  `).get(params).total;

  const rows = db.prepare(`
    SELECT m.*, p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit, u.name AS user_name
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN users u ON u.id = m.user_id
    ${clause}
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset: (page - 1) * limit });

  res.json({ data: rows, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
});

export default router;
