import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { seedDatabase, db } from './db.js';
import { requireAuth } from './auth.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import inventoryRoutes from './routes/inventory.js';
import dashboardRoutes from './routes/dashboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

// Middleware keamanan dasar tanpa dependensi tambahan.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Tolak permintaan tulis dari origin lain (lapisan CSRF tambahan di atas SameSite=Lax).
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) {
      return res.status(403).json({ error: 'Permintaan dari origin lain ditolak.' });
    }
  }
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', requireAuth, dashboardRoutes);
app.use('/api/products', requireAuth, productRoutes);
app.use('/api', requireAuth, inventoryRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

app.get(['/app', '/app/'], (req, res) => res.sendFile('app.html', { root: publicDir }));
app.get(['/login', '/login/'], (req, res) => res.sendFile('login.html', { root: publicDir }));

app.use(express.static(publicDir, { extensions: ['html'], maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Format JSON tidak valid.' });
  }
  console.error('[stokku]', err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

seedDatabase();

const server = app.listen(PORT, HOST, () => {
  console.log(`Stokku berjalan di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});

function shutdown(signal) {
  console.log(`\n${signal} diterima, menutup server...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export default app;
