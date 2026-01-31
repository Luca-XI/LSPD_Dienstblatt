import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { getDb } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'lspd-dev-secret-change-in-production';

export async function login(firstName, lastName, password) {
  const db = getDb();
  const first = (firstName || '').trim();
  const last = (lastName || '').trim();
  let user = null;
  if (first && last) {
    user = await db.prepare(
      'SELECT * FROM users WHERE LOWER(TRIM(first_name)) = LOWER(?) AND LOWER(TRIM(last_name)) = LOWER(?)'
    ).get(first, last);
  }
  if (!user && first && !last) {
    user = await db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(first);
    if (!user && first.toLowerCase() === 'admin') {
      user = await db.prepare('SELECT * FROM users WHERE role = ? LIMIT 1').get('admin');
    }
  }
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return { success: false, error: 'Ungültiger Name oder Passwort' };
  }
  const rank = user.rank != null ? Number(user.rank) : 0;
  const mustChangePassword = !!user.must_change_password;
  const frakverwaltung = !!user.frakverwaltung;
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, rank, mustChangePassword, frakverwaltung },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  return {
    success: true,
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      rank,
      mustChangePassword,
      frakverwaltung,
    },
  };
}

export async function changePassword(userId, currentPassword, newPassword) {
  const db = getDb();
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return { success: false, error: 'Benutzer nicht gefunden' };
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
    return { success: false, error: 'Aktuelles Passwort ist falsch' };
  }
  if (!newPassword || String(newPassword).length < 6) {
    return { success: false, error: 'Neues Passwort muss mindestens 6 Zeichen haben' };
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  await db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(hash, userId);
  const rank = user.rank != null ? Number(user.rank) : 0;
  const frakverwaltung = !!user.frakverwaltung;
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, rank, mustChangePassword: false, frakverwaltung },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  return {
    success: true,
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      rank,
      mustChangePassword: false,
      frakverwaltung,
    },
  };
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Token ungültig oder abgelaufen' });
  }
  req.user = payload;
  next();
}

/** Nur für User mit Rang >= 7 oder Rolle Admin. */
export function requireRank7(req, res, next) {
  const rank = req.user?.rank != null ? Number(req.user.rank) : 0;
  const isAdmin = req.user?.role === 'admin';
  if (rank < 7 && !isAdmin) {
    return res.status(403).json({ error: 'Keine Berechtigung (Rang 7+ oder Admin erforderlich)' });
  }
  next();
}

/** Nur für User mit Rang >= 9 oder Rolle Admin. */
export function requireRank9(req, res, next) {
  const rank = req.user?.rank != null ? Number(req.user.rank) : 0;
  const isAdmin = req.user?.role === 'admin';
  if (rank < 9 && !isAdmin) {
    return res.status(403).json({ error: 'Keine Berechtigung (Rang 9+ oder Admin erforderlich)' });
  }
  next();
}

/** Nur für User mit Rang >= 10 oder Rolle Admin oder frakverwaltung (Benutzerverwaltung). */
export function requireRank10(req, res, next) {
  const rank = req.user?.rank != null ? Number(req.user.rank) : 0;
  const isAdmin = req.user?.role === 'admin';
  const hasFrakverwaltung = !!req.user?.frakverwaltung;
  if (rank < 10 && !isAdmin && !hasFrakverwaltung) {
    return res.status(403).json({ error: 'Keine Berechtigung (Rang 10+ oder Admin erforderlich)' });
  }
  next();
}
