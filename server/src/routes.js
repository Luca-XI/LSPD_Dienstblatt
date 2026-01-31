import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from './db.js';
import { authMiddleware, requireRank7, requireRank9, requireRank10 } from './auth.js';

async function createLog(category, action, userId, userName, details = null) {
  try {
    const db = getDb();
    await db.prepare(
      'INSERT INTO logs (category, action, user_id, user_name, details) VALUES (?, ?, ?, ?, ?)'
    ).run(category, action, userId, userName, details);
  } catch (err) {
    console.error('Fehler beim Erstellen des Logs:', err);
  }
}

export default function createRoutes({ broadcastDienstblatt, broadcastAnnouncements, broadcastUsers, broadcastMembers, broadcastTimeStamps, broadcastRanks, broadcastPager, broadcastAnnouncement, broadcastStreifenAppSetting, sendWelcomeDM, sendDismissalDM }) {
  const router = express.Router();

  router.get('/dienstblatt', authMiddleware, async (req, res) => {
    const db = getDb();
    const { date } = req.query;
    let rows;
    if (date) {
      rows = await db.prepare(
        'SELECT * FROM dienstblatt WHERE date = ? ORDER BY shift, officer_name'
      ).all(date);
    } else {
      rows = await db.prepare(
        'SELECT * FROM dienstblatt ORDER BY date DESC, shift, officer_name LIMIT 200'
      ).all();
    }
    res.json(rows);
  });

  router.post('/dienstblatt', authMiddleware, async (req, res) => {
    const db = getDb();
    const { date, shift, officerName, rank, notes } = req.body;
    if (!date || !shift || !officerName) {
      return res.status(400).json({ error: 'date, shift und officerName erforderlich' });
    }
    const result = await db.prepare(
      `INSERT INTO dienstblatt (date, shift, officer_name, rank, notes, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(date, shift, officerName, rank || null, notes || null, req.user.id);
    broadcastDienstblatt?.();
    res.status(201).json({ id: result.lastInsertRowid, date, shift, officerName, rank, notes });
  });

  router.put('/dienstblatt/:id', authMiddleware, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const { date, shift, officerName, rank, notes } = req.body;
    await db.prepare(
      `UPDATE dienstblatt SET date=?, shift=?, officer_name=?, rank=?, notes=?, updated_at=CURRENT_TIMESTAMP, updated_by=?
       WHERE id=?`
    ).run(date, shift, officerName, rank ?? null, notes ?? null, req.user.id, id);
    const row = await db.prepare('SELECT * FROM dienstblatt WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Eintrag nicht gefunden' });
    broadcastDienstblatt?.();
    res.json(row);
  });

  router.delete('/dienstblatt/:id', authMiddleware, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const result = await db.prepare('DELETE FROM dienstblatt WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Eintrag nicht gefunden' });
    broadcastDienstblatt?.();
    res.json({ deleted: true });
  });

  router.get('/announcements', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      'SELECT a.*, u.display_name as author_name FROM announcements a LEFT JOIN users u ON a.author_id = u.id ORDER BY a.created_at DESC LIMIT 20'
    ).all();
    res.json(rows);
  });

  router.post('/announcements', authMiddleware, async (req, res) => {
    const db = getDb();
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'content erforderlich' });
    const result = await db.prepare(
      'INSERT INTO announcements (content, author_id) VALUES (?, ?)'
    ).run(content.trim(), req.user.id);
    broadcastAnnouncements?.();
    res.status(201).json({ id: result.lastInsertRowid, content: content.trim() });
  });

  // Ränge aus DB laden (für alle eingeloggten User)
  router.get('/ranks', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      'SELECT rank_value, rank_name FROM ranks ORDER BY rank_value DESC'
    ).all();
    res.json(rows);
  });

  // Zeitstempelung: ein Button – Backend entscheidet anhand des letzten Stempels (Start/Ende)
  router.post('/time-stamps', authMiddleware, async (req, res) => {
    const db = getDb();
    let type = req.body?.type;
    if (type !== 'start' && type !== 'end') {
      const last = await db.prepare(
        'SELECT type FROM time_stamps WHERE user_id = ? ORDER BY stamped_at DESC LIMIT 1'
      ).get(req.user.id);
      type = last?.type === 'start' ? 'end' : 'start';
    }
    const result = await db.prepare(
      'INSERT INTO time_stamps (user_id, type) VALUES (?, ?)'
    ).run(req.user.id, type);
    broadcastTimeStamps?.();
    broadcastUsers?.();
    const row = await db.prepare('SELECT id, user_id, stamped_at, type FROM time_stamps WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(row);
  });

  router.get('/time-stamps/status', authMiddleware, async (req, res) => {
    const db = getDb();
    const last = await db.prepare(
      'SELECT type FROM time_stamps WHERE user_id = ? ORDER BY stamped_at DESC LIMIT 1'
    ).get(req.user.id);
    res.json({ lastType: last?.type ?? null });
  });

  /** Alle eingestempelten User ausstempeln (Rang 7+). */
  router.post('/time-stamps/clock-out-all', authMiddleware, requireRank7, async (req, res) => {
    const db = getDb();
    const result = await db.prepare(`
      INSERT INTO time_stamps (user_id, type, stamped_at)
      SELECT DISTINCT t1.user_id, 'end', CURRENT_TIMESTAMP
      FROM time_stamps t1
      WHERE t1.type = 'start'
      AND NOT EXISTS (
        SELECT 1 FROM time_stamps t2
        WHERE t2.user_id = t1.user_id
        AND t2.stamped_at > t1.stamped_at
        AND t2.type = 'end'
      )
    `).run();
    broadcastTimeStamps?.();
    broadcastUsers?.();
    res.json({ count: result.changes });
  });

  router.get('/clocked-in-users', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(`
      SELECT u.id, u.first_name, u.last_name, u.phone, u.rank, u.rank_updated_at, u.created_at
      FROM users u
      WHERE u.role != 'admin'
      AND u.id IN (
        SELECT DISTINCT t1.user_id
        FROM time_stamps t1
        WHERE t1.type = 'start'
        AND NOT EXISTS (
          SELECT 1 FROM time_stamps t2
          WHERE t2.user_id = t1.user_id
          AND t2.stamped_at > t1.stamped_at
          AND t2.type = 'end'
        )
      )
      ORDER BY COALESCE(u.\`rank\`, -1) DESC, COALESCE(u.rank_updated_at, u.created_at) ASC
    `).all();
    res.json(rows);
  });

  // Informationen (Rang 9+ erstellen, alle eingeloggt lesen)
  router.get('/informationen', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      'SELECT id, ueberschrift, `text`, sort_order, created_at, created_by FROM informationen ORDER BY sort_order ASC, id ASC'
    ).all();
    res.json(rows);
  });

  router.post('/informationen', authMiddleware, requireRank9, async (req, res) => {
    const db = getDb();
    const ueberschrift = req.body.ueberschrift?.trim();
    const text = req.body.text?.trim() ?? '';
    if (!ueberschrift) return res.status(400).json({ error: 'Überschrift ist erforderlich' });
    const maxOrder = await db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM informationen').get();
    const nextOrder = (maxOrder?.m ?? 0) + 1;
    const result = await db.prepare(
      'INSERT INTO informationen (ueberschrift, `text`, sort_order, created_by) VALUES (?, ?, ?, ?)'
    ).run(ueberschrift, text, nextOrder, req.user.id);
    const row = await db.prepare(
      'SELECT id, ueberschrift, `text`, sort_order, created_at, created_by FROM informationen WHERE id = ?'
    ).get(result.lastInsertRowid);
    res.status(201).json(row);
  });

  router.patch('/informationen/reorder', authMiddleware, requireRank9, async (req, res) => {
    const db = getDb();
    const order = req.body.order;
    if (!Array.isArray(order) || order.length === 0) return res.status(400).json({ error: 'order (Array von IDs) erforderlich' });
    for (let i = 0; i < order.length; i++) {
      await db.prepare('UPDATE informationen SET sort_order = ? WHERE id = ?').run(i, order[i]);
    }
    res.json({ ok: true });
  });

  router.delete('/informationen/:id', authMiddleware, requireRank9, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const result = await db.prepare('DELETE FROM informationen WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Information nicht gefunden' });
    res.json({ deleted: true });
  });

  router.post('/pager', authMiddleware, async (req, res) => {
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    if (myRank < 8 && !isAdmin) {
      return res.status(403).json({ error: 'Nur Rang 8+ darf den Pager auslösen' });
    }
    const db = getDb();
    const user = await db.prepare('SELECT display_name, first_name, last_name FROM users WHERE id = ?').get(req.user.id);
    const senderName = user?.display_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'Unbekannt';
    
    await createLog('pager', 'Pager ausgelöst', req.user.id, senderName, null);
    
    broadcastPager?.(senderName);
    res.json({ success: true });
  });

  router.get('/announcement', authMiddleware, async (req, res) => {
    const db = getDb();
    const row = await db.prepare('SELECT content FROM announcements ORDER BY id DESC LIMIT 1').get();
    res.json({ content: row?.content || '' });
  });

  router.get('/logs', authMiddleware, async (req, res) => {
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    if (myRank < 11 && !isAdmin) {
      return res.status(403).json({ error: 'Nur Rang 11+ darf Logs einsehen' });
    }
    const { category, limit = 100, from, to, search } = req.query;
    const db = getDb();
    
    let query = 'SELECT * FROM logs';
    let params = [];
    const conditions = [];
    
    if (category && category !== 'all') {
      conditions.push('category = ?');
      params.push(category);
    }
    if (from) {
      conditions.push('DATE(created_at) >= ?');
      params.push(from);
    }
    if (to) {
      conditions.push('DATE(created_at) <= ?');
      params.push(to);
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(action LIKE ? OR user_name LIKE ? OR details LIKE ?)');
      params.push(term, term, term);
    }
    if (conditions.length) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(Math.min(Number(limit), 500));
    
    const rows = await db.prepare(query).all(...params);
    res.json(rows);
  });

  router.put('/announcement', authMiddleware, async (req, res) => {
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    if (myRank < 8 && !isAdmin) {
      return res.status(403).json({ error: 'Nur Rang 8+ darf Ankündigungen bearbeiten' });
    }
    const { content } = req.body;
    const db = getDb();
    const user = await db.prepare('SELECT display_name, first_name, last_name FROM users WHERE id = ?').get(req.user.id);
    const userName = user?.display_name || `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'Unbekannt';
    
    const oldAnnouncement = await db.prepare('SELECT content FROM announcements ORDER BY id DESC LIMIT 1').get();
    const oldContent = oldAnnouncement?.content || '';
    
    await db.prepare('DELETE FROM announcements').run();
    if (content?.trim()) {
      await db.prepare('INSERT INTO announcements (content, author_id) VALUES (?, ?)').run(content.trim(), req.user.id);
      const action = oldContent ? 'Ankündigung bearbeitet' : 'Ankündigung erstellt';
      await createLog('announcement', action, req.user.id, userName, content.trim().substring(0, 200));
    } else if (oldContent) {
      await createLog('announcement', 'Ankündigung gelöscht', req.user.id, userName, oldContent.substring(0, 200));
    }
    
    broadcastAnnouncement?.(content?.trim() || '');
    res.json({ success: true });
  });

  function computeHoursLast24(stamps) {
    const byUser = new Map();
    for (const s of stamps) {
      const uid = s.user_id;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push({ at: new Date(s.stamped_at), type: s.type });
    }
    const now = new Date();
    const hours = new Map();
    for (const [uid, list] of byUser) {
      list.sort((a, b) => a.at - b.at);
      let totalMs = 0;
      for (let i = 0; i < list.length; i++) {
        if (list[i].type === 'start') {
          const end = list[i + 1]?.type === 'end' ? list[i + 1].at : now;
          totalMs += end - list[i].at;
          if (list[i + 1]?.type === 'end') i++;
        }
      }
      hours.set(uid, Math.round(totalMs / (1000 * 60 * 60) * 100) / 100);
    }
    return hours;
  }

  router.get('/time-stamps', authMiddleware, async (req, res) => {
    const db = getDb();
    const { userId, last24, all, from, to } = req.query;
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    const canSeeAll = myRank >= 10 || isAdmin;
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    if (all === '1' && canSeeAll) {
      const conditions = ['(u.role IS NULL OR u.role != \'admin\')'];
      const params = [];
      if (from) {
        conditions.push('DATE(t.stamped_at) >= ?');
        params.push(from);
      } else {
        conditions.push('t.stamped_at >= ?');
        params.push(since7d);
      }
      if (to) {
        conditions.push('DATE(t.stamped_at) <= ?');
        params.push(to);
      }
      const where = conditions.join(' AND ');
      const rows = await db.prepare(
        `SELECT t.id, t.user_id, t.stamped_at, t.type, u.display_name
         FROM time_stamps t
         LEFT JOIN users u ON u.id = t.user_id
         WHERE ${where}
         ORDER BY t.stamped_at DESC
         LIMIT 500`
      ).all(...params);
      return res.json(rows);
    }
    const targetUserId = userId ? Number(userId) : req.user.id;
    if (targetUserId !== req.user.id && !canSeeAll) {
      return res.status(403).json({ error: 'Keine Berechtigung' });
    }
    const since = last24 === '1' ? since24h : since7d;
    const rows = await db.prepare(
      `SELECT t.id, t.user_id, t.stamped_at, t.type, u.display_name
       FROM time_stamps t
       LEFT JOIN users u ON u.id = t.user_id
       WHERE t.user_id = ? AND t.stamped_at >= ?
       ORDER BY t.stamped_at DESC
       LIMIT 500`
    ).all(targetUserId, since);
    res.json(rows);
  });

  // Mitgliederliste (alle eingeloggten User): Name, Nachname, Telefon, Rang – sortiert nach Rang, dann längster auf Rang (Admin ausgeblendet)
  router.get('/members', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      `SELECT first_name, last_name, phone, \`rank\`
       FROM users
       WHERE role != 'admin'
       ORDER BY \`rank\` DESC, COALESCE(rank_updated_at, created_at) ASC`
    ).all();
    res.json(rows);
  });

  // Benutzerverwaltung (nur Rang 10+) – sortiert nach Rang, dann längster auf Rang (Admin ausgeblendet)
  const userColumns = 'id, username, display_name, first_name, last_name, phone, email, profile_id, role, `rank`, rank_updated_at, created_at';
  router.get('/users', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      `SELECT ${userColumns} FROM users WHERE role != 'admin' ORDER BY COALESCE(\`rank\`, -1) DESC, COALESCE(rank_updated_at, created_at) ASC`
    ).all();
    res.json(rows);
  });

  // Dienststunden eines Users (letzte N Tage) – Rang 10+, nur für niedrigere Ränge
  function computeHoursAndPairs(stamps) {
    const list = stamps.map((s) => ({ at: new Date(s.stamped_at), type: s.type })).sort((a, b) => a.at - b.at);
    const now = new Date();
    let totalMs = 0;
    const pairs = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].type === 'start') {
        const endAt = list[i + 1]?.type === 'end' ? list[i + 1].at : now;
        totalMs += endAt - list[i].at;
        pairs.push({ startAt: list[i].at.toISOString(), endAt: list[i + 1]?.type === 'end' ? list[i + 1].at.toISOString() : null });
        if (list[i + 1]?.type === 'end') i++;
      }
    }
    const totalHours = Math.round(totalMs / (1000 * 60 * 60) * 100) / 100;
    return { totalHours, pairs };
  }

  router.get('/users/:id/time-summary', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 14));
    const target = await db.prepare(`SELECT id, rank, display_name FROM users WHERE id = ?`).get(id);
    if (!target) return res.status(404).json({ error: 'User nicht gefunden' });
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    const targetRank = target.rank != null ? Number(target.rank) : 0;
    if (!isAdmin && targetRank >= myRank) {
      return res.status(403).json({ error: 'Keine Berechtigung für diesen Benutzer' });
    }
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const stamps = await db.prepare(
      'SELECT stamped_at, type FROM time_stamps WHERE user_id = ? AND stamped_at >= ? ORDER BY stamped_at'
    ).all(id, since);
    const { totalHours, pairs } = computeHoursAndPairs(stamps);
    res.json({ totalHours, pairs, displayName: target.display_name });
  });

  const FIRST_LOGIN_PASSWORD = 'LSPD123';

  function makeUsername(first, last) {
    return [first, last].filter(Boolean).join('.').replace(/\s+/g, '.').toLowerCase() || 'user';
  }

  router.post('/users', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { firstName, lastName, phone, email, rank: rankVal, profileId, role, discordId } = req.body;
    const firstTrim = req.body.firstName?.trim();
    const lastTrim = req.body.lastName?.trim();
    if (!firstTrim || !lastTrim) {
      return res.status(400).json({ error: 'Vorname und Nachname erforderlich (für Anmeldung)' });
    }
    const hash = bcrypt.hashSync(FIRST_LOGIN_PASSWORD, 10);
    const r = rankVal != null ? Number(rankVal) : 0;
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    if (r >= 10 && !isAdmin && myRank < 11) {
      return res.status(403).json({ error: 'Nur Rang 11+ darf Rang 10 oder höher vergeben' });
    }
    const displayName = [firstTrim, lastTrim].join(' ');
    const username = makeUsername(firstTrim, lastTrim);
    const discordIdTrim = discordId?.trim() || null;
    try {
      const result = await db.prepare(
        `INSERT INTO users (username, password_hash, display_name, first_name, last_name, phone, email, profile_id, role, rank, must_change_password, rank_updated_at, discord_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?)`
      ).run(
        username,
        hash,
        displayName,
        firstTrim,
        lastTrim,
        req.body.phone?.trim() || null,
        req.body.email?.trim() || null,
        req.body.profileId?.trim() || null,
        role || 'member',
        r,
        discordIdTrim
      );
      broadcastUsers?.();
      broadcastMembers?.();
      
      // Discord DM senden wenn Discord-ID angegeben
      let discordSent = false;
      if (discordIdTrim && sendWelcomeDM) {
        const dmResult = await sendWelcomeDM(discordIdTrim, {
          username,
          password: FIRST_LOGIN_PASSWORD,
          displayName,
        });
        discordSent = dmResult.success;
      }
      
      res.status(201).json({
        id: result.lastInsertRowid,
        username,
        display_name: displayName,
        first_name: firstTrim,
        last_name: lastTrim,
        phone: req.body.phone?.trim() || null,
        email: req.body.email?.trim() || null,
        profile_id: req.body.profileId?.trim() || null,
        role: role || 'member',
        rank: r,
        discord_id: discordIdTrim,
        discordSent,
      });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Ein Benutzer mit diesem Vor- und Nachnamen existiert bereits' });
      throw e;
    }
  });

  router.put('/users/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const { firstName, lastName, phone, email, rank: rankVal, profileId, role, password } = req.body;
    const existing = await db.prepare(`SELECT first_name, last_name, rank FROM users WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'User nicht gefunden' });
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    const targetRank = existing.rank != null ? Number(existing.rank) : 0;
    if (Number(id) === req.user.id && rankVal !== undefined) {
      return res.status(403).json({ error: 'Du kannst deinen eigenen Rang nicht ändern' });
    }
    if (!isAdmin && targetRank >= myRank) {
      return res.status(403).json({ error: 'Du kannst nur Benutzer mit niedrigerem Rang verändern' });
    }
    if (rankVal !== undefined) {
      const newRank = Number(rankVal);
      if (newRank >= 10 && !isAdmin && myRank < 11) {
        return res.status(403).json({ error: 'Nur Rang 11+ darf Rang 10 oder höher vergeben' });
      }
    }
    const updates = [];
    const args = [];
    if (firstName !== undefined) { updates.push('first_name = ?'); args.push(firstName?.trim() || null); }
    if (lastName !== undefined) { updates.push('last_name = ?'); args.push(lastName?.trim() || null); }
    if (phone !== undefined) { updates.push('phone = ?'); args.push(phone?.trim() || null); }
    if (email !== undefined) { updates.push('email = ?'); args.push(email?.trim() || null); }
    if (firstName !== undefined || lastName !== undefined) {
      const first = firstName !== undefined ? (firstName?.trim() || null) : existing.first_name;
      const last = lastName !== undefined ? (lastName?.trim() || null) : existing.last_name;
      updates.push('display_name = ?');
      args.push([first, last].filter(Boolean).join(' ') || null);
      const newUsername = makeUsername(first || '', last || '');
      if (newUsername && newUsername !== 'user') {
        updates.push('username = ?');
        args.push(newUsername);
      }
    }
    if (profileId !== undefined) { updates.push('profile_id = ?'); args.push(profileId?.trim() || null); }
    if (rankVal !== undefined) {
      updates.push('rank = ?');
      args.push(Number(rankVal));
      updates.push('rank_updated_at = CURRENT_TIMESTAMP');
    }
    if (role !== undefined) { updates.push('role = ?'); args.push(role || 'member'); }
    if (updates.length === 0) return res.status(400).json({ error: 'Keine Änderungen' });
    args.push(id);
    await db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...args);
    broadcastUsers?.();
    broadcastMembers?.();
    const row = await db.prepare(`SELECT ${userColumns} FROM users WHERE id = ?`).get(id);
    res.json(row);
  });

  router.delete('/users/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ error: 'Du kannst dich nicht selbst löschen' });
    }
    const target = await db.prepare('SELECT `rank`, discord_id, display_name FROM users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'User nicht gefunden' });
    const myRank = req.user.rank != null ? Number(req.user.rank) : 0;
    const isAdmin = req.user.role === 'admin' || !!req.user.frakverwaltung;
    const targetRank = target.rank != null ? Number(target.rank) : 0;
    if (!isAdmin && targetRank >= myRank) {
      return res.status(403).json({ error: 'Du kannst nur Benutzer mit niedrigerem Rang entlassen' });
    }
    
    // Discord DM senden wenn Discord-ID vorhanden
    if (target.discord_id && sendDismissalDM) {
      await sendDismissalDM(target.discord_id, {
        displayName: target.display_name,
      });
    }
    
    await db.prepare('DELETE FROM users WHERE id = ?').run(id);
    broadcastUsers?.();
    broadcastMembers?.();
    res.json({ deleted: true });
  });

  // Administration – Fahrzeuge (Rang 10+ oder Admin)
  router.get('/vehicles', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      'SELECT id, bezeichnung, fahrzeug_id, kennzeichen, created_at FROM vehicles ORDER BY bezeichnung ASC'
    ).all();
    res.json(rows);
  });

  router.post('/vehicles', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { bezeichnung, fahrzeugId, kennzeichen } = req.body;
    const bez = bezeichnung?.trim();
    const fid = fahrzeugId?.trim();
    const kz = kennzeichen?.trim();
    if (!bez || !fid || !kz) {
      return res.status(400).json({ error: 'Fahrzeugbezeichnung, Fahrzeug-ID und Kennzeichen sind erforderlich' });
    }
    try {
      const result = await db.prepare(
        'INSERT INTO vehicles (bezeichnung, fahrzeug_id, kennzeichen) VALUES (?, ?, ?)'
      ).run(bez, fid, kz);
      const row = await db.prepare(
        'SELECT id, bezeichnung, fahrzeug_id, kennzeichen, created_at FROM vehicles WHERE id = ?'
      ).get(result.lastInsertRowid);
      res.status(201).json(row);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ error: 'Eine Fahrzeug-ID mit diesem Wert existiert bereits' });
      }
      throw e;
    }
  });

  router.put('/vehicles/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const { bezeichnung, fahrzeugId, kennzeichen } = req.body;
    const existing = await db.prepare('SELECT id FROM vehicles WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Fahrzeug nicht gefunden' });
    const bez = bezeichnung?.trim();
    const fid = fahrzeugId?.trim();
    const kz = kennzeichen?.trim();
    if (!bez || !fid || !kz) {
      return res.status(400).json({ error: 'Fahrzeugbezeichnung, Fahrzeug-ID und Kennzeichen sind erforderlich' });
    }
    try {
      await db.prepare(
        'UPDATE vehicles SET bezeichnung = ?, fahrzeug_id = ?, kennzeichen = ? WHERE id = ?'
      ).run(bez, fid, kz, id);
      const row = await db.prepare(
        'SELECT id, bezeichnung, fahrzeug_id, kennzeichen, created_at FROM vehicles WHERE id = ?'
      ).get(id);
      res.json(row);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ error: 'Eine Fahrzeug-ID mit diesem Wert existiert bereits' });
      }
      throw e;
    }
  });

  router.delete('/vehicles/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const existing = await db.prepare('SELECT id FROM vehicles WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Fahrzeug nicht gefunden' });
    await db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  // Einstellung Streifen-App (GET: alle eingeloggt, PUT: Rang 10+)
  router.get('/settings/streifen-app', authMiddleware, async (req, res) => {
    const db = getDb();
    const row = await db.prepare("SELECT `value` FROM app_settings WHERE `key` = 'streifen_app_enabled'").get();
    const enabled = row?.value === '1';
    res.json({ enabled: !!enabled });
  });

  router.put('/settings/streifen-app', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const enabled = req.body.enabled === true;
    await db.prepare("INSERT INTO app_settings (`key`, `value`) VALUES ('streifen_app_enabled', ?) ON DUPLICATE KEY UPDATE `value` = ?").run(enabled ? '1' : '0', enabled ? '1' : '0');
    broadcastStreifenAppSetting?.(enabled);
    res.json({ enabled });
  });

  // Administration – Streifennamen (Rang 10+ oder Admin)
  router.get('/patrol-names', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(
      'SELECT id, name, created_at FROM patrol_names ORDER BY name ASC'
    ).all();
    res.json(rows);
  });

  router.post('/patrol-names', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const name = req.body.name?.trim();
    if (!name) return res.status(400).json({ error: 'Streifenname ist erforderlich' });
    try {
      const result = await db.prepare('INSERT INTO patrol_names (name) VALUES (?)').run(name);
      const row = await db.prepare('SELECT id, name, created_at FROM patrol_names WHERE id = ?').get(result.lastInsertRowid);
      res.status(201).json(row);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Dieser Streifenname existiert bereits' });
      throw e;
    }
  });

  router.put('/patrol-names/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const name = req.body.name?.trim();
    if (!name) return res.status(400).json({ error: 'Streifenname ist erforderlich' });
    const existing = await db.prepare('SELECT id FROM patrol_names WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Streifenname nicht gefunden' });
    try {
      await db.prepare('UPDATE patrol_names SET name = ? WHERE id = ?').run(name, id);
      const row = await db.prepare('SELECT id, name, created_at FROM patrol_names WHERE id = ?').get(id);
      res.json(row);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Dieser Streifenname existiert bereits' });
      throw e;
    }
  });

  router.delete('/patrol-names/:id', authMiddleware, requireRank10, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const existing = await db.prepare('SELECT id FROM patrol_names WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Streifenname nicht gefunden' });
    await db.prepare('DELETE FROM patrol_names WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  // Streifen-App (alle Ränge)
  router.get('/patrols/vehicles-available', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(`
      SELECT v.id, v.bezeichnung, v.fahrzeug_id, v.kennzeichen
      FROM vehicles v
      WHERE v.id NOT IN (
        SELECT p.vehicle_id FROM patrols p WHERE p.ended_at IS NULL
      )
      ORDER BY v.bezeichnung ASC
    `).all();
    res.json(rows);
  });

  router.get('/patrols/patrol-names-available', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(`
      SELECT pn.id, pn.name
      FROM patrol_names pn
      WHERE pn.id NOT IN (
        SELECT p.patrol_name_id FROM patrols p WHERE p.ended_at IS NULL AND p.patrol_name_id IS NOT NULL
      )
      ORDER BY pn.name ASC
    `).all();
    res.json(rows);
  });

  router.get('/patrols/available-users', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(`
      SELECT u.id, u.first_name, u.last_name, u.display_name
      FROM users u
      WHERE u.role != 'admin'
      AND u.id IN (
        SELECT DISTINCT t1.user_id FROM time_stamps t1
        WHERE t1.type = 'start'
        AND NOT EXISTS (
          SELECT 1 FROM time_stamps t2
          WHERE t2.user_id = t1.user_id AND t2.stamped_at > t1.stamped_at AND t2.type = 'end'
        )
      )
      AND u.id NOT IN (
        SELECT pm.user_id FROM patrol_members pm
        INNER JOIN patrols p ON p.id = pm.patrol_id AND p.ended_at IS NULL
      )
      ORDER BY u.display_name ASC
    `).all();
    res.json(rows);
  });

  router.get('/patrols', authMiddleware, async (req, res) => {
    const db = getDb();
    const rows = await db.prepare(`
      SELECT p.id, p.vehicle_id, p.patrol_name_id, p.created_at, p.created_by,
             v.bezeichnung AS vehicle_bezeichnung, v.fahrzeug_id AS vehicle_fahrzeug_id, v.kennzeichen AS vehicle_kennzeichen,
             pn.name AS patrol_name
      FROM patrols p
      JOIN vehicles v ON v.id = p.vehicle_id
      LEFT JOIN patrol_names pn ON pn.id = p.patrol_name_id
      WHERE p.ended_at IS NULL
      ORDER BY p.created_at DESC
    `).all();
    const membersByPatrol = await db.prepare(`
      SELECT pm.patrol_id, pm.user_id, u.display_name
      FROM patrol_members pm
      JOIN users u ON u.id = pm.user_id
      INNER JOIN patrols p ON p.id = pm.patrol_id AND p.ended_at IS NULL
    `).all();
    const byPatrol = {};
    for (const m of membersByPatrol) {
      if (!byPatrol[m.patrol_id]) byPatrol[m.patrol_id] = [];
      byPatrol[m.patrol_id].push({ user_id: m.user_id, display_name: m.display_name });
    }
    const result = rows.map((p) => ({
      id: p.id,
      vehicle_id: p.vehicle_id,
      patrol_name_id: p.patrol_name_id,
      patrol_name: p.patrol_name,
      created_at: p.created_at,
      created_by: p.created_by,
      vehicle: {
        id: p.vehicle_id,
        bezeichnung: p.vehicle_bezeichnung,
        fahrzeug_id: p.vehicle_fahrzeug_id,
        kennzeichen: p.vehicle_kennzeichen,
      },
      members: byPatrol[p.id] || [],
    }));
    res.json(result);
  });

  router.post('/patrols', authMiddleware, async (req, res) => {
    const db = getDb();
    const { vehicleId, patrolNameId } = req.body;
    const vid = vehicleId != null ? Number(vehicleId) : null;
    const pnid = patrolNameId != null ? Number(patrolNameId) : null;
    if (!vid) return res.status(400).json({ error: 'Fahrzeug ist erforderlich' });
    if (!pnid) return res.status(400).json({ error: 'Streifenname ist erforderlich' });
    const vehicle = await db.prepare('SELECT id FROM vehicles WHERE id = ?').get(vid);
    if (!vehicle) return res.status(404).json({ error: 'Fahrzeug nicht gefunden' });
    const patrolName = await db.prepare('SELECT id FROM patrol_names WHERE id = ?').get(pnid);
    if (!patrolName) return res.status(404).json({ error: 'Streifenname nicht gefunden' });
    const vehicleInUse = await db.prepare(
      'SELECT id FROM patrols WHERE vehicle_id = ? AND ended_at IS NULL'
    ).get(vid);
    if (vehicleInUse) return res.status(400).json({ error: 'Dieses Fahrzeug ist bereits in einer aktiven Streife' });
    const nameInUse = await db.prepare(
      'SELECT id FROM patrols WHERE patrol_name_id = ? AND ended_at IS NULL'
    ).get(pnid);
    if (nameInUse) return res.status(400).json({ error: 'Dieser Streifenname ist bereits einer aktiven Streife zugeordnet' });
    const result = await db.prepare(
      'INSERT INTO patrols (vehicle_id, patrol_name_id, created_by) VALUES (?, ?, ?)'
    ).run(vid, pnid, req.user.id);
    const row = await db.prepare(`
      SELECT p.id, p.vehicle_id, p.patrol_name_id, p.created_at, p.created_by,
             v.bezeichnung AS vehicle_bezeichnung, v.fahrzeug_id AS vehicle_fahrzeug_id, v.kennzeichen AS vehicle_kennzeichen,
             pn.name AS patrol_name
      FROM patrols p
      JOIN vehicles v ON v.id = p.vehicle_id
      LEFT JOIN patrol_names pn ON pn.id = p.patrol_name_id
      WHERE p.id = ?
    `).get(result.lastInsertRowid);
    res.status(201).json({
      id: row.id,
      vehicle_id: row.vehicle_id,
      patrol_name_id: row.patrol_name_id,
      patrol_name: row.patrol_name,
      created_at: row.created_at,
      created_by: row.created_by,
      vehicle: {
        id: row.vehicle_id,
        bezeichnung: row.vehicle_bezeichnung,
        fahrzeug_id: row.vehicle_fahrzeug_id,
        kennzeichen: row.vehicle_kennzeichen,
      },
      members: [],
    });
  });

  router.post('/patrols/:id/members', authMiddleware, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const { userId } = req.body;
    const uid = userId != null ? Number(userId) : null;
    if (!uid) return res.status(400).json({ error: 'Benutzer ist erforderlich' });
    const patrol = await db.prepare('SELECT id FROM patrols WHERE id = ? AND ended_at IS NULL').get(id);
    if (!patrol) return res.status(404).json({ error: 'Streife nicht gefunden oder bereits beendet' });
    const userRow = await db.prepare('SELECT id FROM users WHERE id = ? AND role != ?').get(uid, 'admin');
    if (!userRow) return res.status(404).json({ error: 'Benutzer nicht gefunden' });
    const clockedIn = await db.prepare(`
      SELECT 1 FROM time_stamps t1
      WHERE t1.user_id = ? AND t1.type = 'start'
      AND NOT EXISTS (
        SELECT 1 FROM time_stamps t2
        WHERE t2.user_id = t1.user_id AND t2.stamped_at > t1.stamped_at AND t2.type = 'end'
      )
    `).get(uid);
    if (!clockedIn) return res.status(400).json({ error: 'Der Benutzer ist nicht eingestempelt' });
    const inOtherPatrol = await db.prepare(`
      SELECT 1 FROM patrol_members pm
      INNER JOIN patrols p ON p.id = pm.patrol_id AND p.ended_at IS NULL AND p.id != ?
      WHERE pm.user_id = ?
    `).get(id, uid);
    if (inOtherPatrol) return res.status(400).json({ error: 'Der Benutzer ist bereits einer anderen Streife zugeordnet' });
    try {
      await db.prepare('INSERT INTO patrol_members (patrol_id, user_id) VALUES (?, ?)').run(id, uid);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Der Benutzer ist bereits in dieser Streife' });
      throw e;
    }
    const member = await db.prepare(
      'SELECT u.id AS user_id, u.display_name FROM users u WHERE u.id = ?'
    ).get(uid);
    res.status(201).json({ user_id: member.user_id, display_name: member.display_name });
  });

  router.delete('/patrols/:id/members/:userId', authMiddleware, async (req, res) => {
    const db = getDb();
    const { id, userId } = req.params;
    const patrol = await db.prepare('SELECT id FROM patrols WHERE id = ? AND ended_at IS NULL').get(id);
    if (!patrol) return res.status(404).json({ error: 'Streife nicht gefunden oder bereits beendet' });
    await db.prepare('DELETE FROM patrol_members WHERE patrol_id = ? AND user_id = ?').run(id, userId);
    res.json({ deleted: true });
  });

  router.patch('/patrols/:id/end', authMiddleware, async (req, res) => {
    const db = getDb();
    const { id } = req.params;
    const patrol = await db.prepare('SELECT id FROM patrols WHERE id = ? AND ended_at IS NULL').get(id);
    if (!patrol) return res.status(404).json({ error: 'Streife nicht gefunden oder bereits beendet' });
    await db.prepare('UPDATE patrols SET ended_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);
    res.json({ success: true });
  });

  return router;
}
