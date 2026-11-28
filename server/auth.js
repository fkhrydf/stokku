import { db } from './db.js';
import { randomToken, verifyPassword } from './lib/password.js';

export const SESSION_COOKIE = 'stokku_session';
const SESSION_DAYS = 7;

function parseCookies(header = '') {
  return header.split(';').reduce((acc, part) => {
    const index = part.indexOf('=');
    if (index === -1) return acc;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) acc[key] = decodeURIComponent(value);
    return acc;
  }, {});
}

export function startSession(userId) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, expires.toISOString().slice(0, 19).replace('T', ' '));

  return { token, maxAgeMs: SESSION_DAYS * 24 * 60 * 60 * 1000 };
}

export function endSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserFromRequest(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return null;

  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, s.token AS session_token
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > datetime('now')
  `).get(token);

  if (!row) return null;

  const { session_token: sessionToken, ...user } = row;
  return { ...user, sessionToken };
}

export function setSessionCookie(res, token, maxAgeMs) {
  const secure = process.env.COOKIE_SECURE === '1' || process.env.NODE_ENV === 'production';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? '; Secure' : ''}`,
  ]);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', [`${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`]);
}

export function requireAuth(req, res, next) {
  const user = getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk kembali.' });
  }
  req.user = user;
  next();
}

export function attemptLogin(email, password) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase().trim());
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
