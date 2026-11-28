import { Router } from 'express';
import {
  attemptLogin,
  clearSessionCookie,
  endSession,
  getUserFromRequest,
  setSessionCookie,
  startSession,
  SESSION_COOKIE,
} from '../auth.js';

const router = Router();

function readCookieToken(req) {
  const raw = req.headers.cookie || '';
  const match = raw.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email dan password wajib diisi.' });
  }

  const user = attemptLogin(email, password);
  if (!user) {
    return res.status(401).json({ error: 'Email atau password salah.' });
  }

  const { token, maxAgeMs } = startSession(user.id);
  setSessionCookie(res, token, maxAgeMs);
  res.json({ user });
});

router.post('/logout', (req, res) => {
  endSession(readCookieToken(req));
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: 'Belum masuk.' });
  const { sessionToken, ...safeUser } = user;
  res.json({ user: safeUser });
});

export default router;
