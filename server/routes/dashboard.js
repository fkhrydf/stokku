import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const totals = db.prepare(`
    SELECT
      COUNT(*) AS total_products,
      COALESCE(SUM(stock), 0) AS total_units,
      COALESCE(SUM(stock * price), 0) AS stock_value,
      COALESCE(SUM(stock * cost), 0) AS stock_cost,
      COALESCE(SUM(CASE WHEN stock <= min_stock AND stock > 0 THEN 1 ELSE 0 END), 0) AS low_stock,
      COALESCE(SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock
    FROM products
    WHERE is_active = 1
  `).get();

  const today = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'in' THEN quantity ELSE 0 END), 0) AS inbound,
      COALESCE(SUM(CASE WHEN type = 'out' THEN quantity ELSE 0 END), 0) AS outbound,
      COUNT(*) AS transactions
    FROM stock_movements
    WHERE date(created_at) = date('now')
  `).get();

  const supplierCount = db.prepare('SELECT COUNT(*) AS total FROM suppliers').get().total;
  const categoryCount = db.prepare('SELECT COUNT(*) AS total FROM categories').get().total;

  const chart = [];
  for (let day = 6; day >= 0; day -= 1) {
    const row = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'in' THEN quantity ELSE 0 END), 0) AS inbound,
        COALESCE(SUM(CASE WHEN type = 'out' THEN quantity ELSE 0 END), 0) AS outbound
      FROM stock_movements
      WHERE date(created_at) = date('now', ?)
    `).get(`-${day} days`);

    const date = new Date();
    date.setDate(date.getDate() - day);

    chart.push({
      date: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString('id-ID', { weekday: 'short' }),
      inbound: row.inbound,
      outbound: row.outbound,
    });
  }

  const lowStock = db.prepare(`
    SELECT p.id, p.sku, p.name, p.stock, p.min_stock, p.unit, c.name AS category_name
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1 AND p.stock <= p.min_stock
    ORDER BY (p.stock - p.min_stock) ASC, p.name COLLATE NOCASE ASC
    LIMIT 6
  `).all();

  const recent = db.prepare(`
    SELECT m.id, m.type, m.quantity, m.stock_after, m.note, m.created_at,
           p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit, u.name AS user_name
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN users u ON u.id = m.user_id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 8
  `).all();

  const categories = db.prepare(`
    SELECT c.name, COUNT(p.id) AS products, COALESCE(SUM(p.stock * p.price), 0) AS value
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
    GROUP BY c.id
    ORDER BY value DESC
    LIMIT 5
  `).all();

  res.json({
    data: {
      totals: { ...totals, supplierCount, categoryCount },
      today,
      chart,
      lowStock,
      recent,
      categories,
    },
  });
});

export default router;
