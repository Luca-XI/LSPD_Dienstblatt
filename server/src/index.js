import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { initDb, getDb } from './db.js';
import { verifyToken, login as authLogin, changePassword as authChangePassword } from './auth.js';
import createRoutes from './routes.js';
import { throttle, queryCache } from './utils/throttle.js';
import { initDiscordBot, sendWelcomeDM, sendDismissalDM } from './discord.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;

async function start() {
  await initDb();
  await initDiscordBot();
  const db = getDb();

  const app = express();
  const httpServer = createServer(app);

  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true },
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
    transports: ['websocket', 'polling'],
  });

  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
  app.use(express.json());

  app.get('/health', (req, res) => res.status(200).send('ok'));

  app.post('/api/login', async (req, res) => {
    const { firstName, lastName, password } = req.body;
    if (!password || (firstName == null && lastName == null)) {
      return res.status(400).json({ error: 'Vorname (oder Vorname + Nachname) und Passwort erforderlich' });
    }
    try {
      const result = await authLogin(firstName || '', lastName || '', password);
      if (!result.success) {
        return res.status(401).json({ error: result.error });
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: 'Login fehlgeschlagen' });
    }
  });

  app.post('/api/change-password', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Nicht angemeldet' });
    const payload = verifyToken(token);
    if (!payload) return res.status(401).json({ error: 'Token ungültig oder abgelaufen' });
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Aktuelles und neues Passwort erforderlich' });
    }
    try {
      const result = await authChangePassword(payload.id, currentPassword, newPassword);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: 'Passwort konnte nicht geändert werden' });
    }
  });

  app.get('/api/me/refresh', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Nicht angemeldet' });
    const payload = verifyToken(token);
    if (!payload) return res.status(401).json({ error: 'Token ungültig oder abgelaufen' });
    try {
      const user = await db.prepare('SELECT id, username, display_name, role, rank, must_change_password, frakverwaltung FROM users WHERE id = ?').get(payload.id);
      if (!user) return res.status(404).json({ error: 'User nicht gefunden' });
      const rank = user.rank != null ? Number(user.rank) : 0;
      const mustChangePassword = !!user.must_change_password;
      const frakverwaltung = !!user.frakverwaltung;
      res.json({
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
        rank,
        mustChangePassword,
        frakverwaltung,
      });
    } catch (err) {
      res.status(500).json({ error: 'Fehler beim Laden der User-Daten' });
    }
  });

  const broadcastDienstblatt = async () => {
    await throttle('broadcast:dienstblatt', async () => {
      queryCache.clear('dienstblatt');
      const rows = await db.prepare(
        'SELECT * FROM dienstblatt ORDER BY date DESC, shift, officer_name LIMIT 200'
      ).all();
      io.emit('dienstblatt:data', rows);
    }, 500);
  };

  const broadcastAnnouncements = async () => {
    await throttle('broadcast:announcements', async () => {
      queryCache.clear('announcements');
      const rows = await db.prepare(
        'SELECT a.*, u.display_name as author_name FROM announcements a LEFT JOIN users u ON a.author_id = u.id ORDER BY a.created_at DESC LIMIT 20'
      ).all();
      io.emit('announcements:data', rows);
    }, 500);
  };

  const broadcastUsers = async () => {
    await throttle('broadcast:users', async () => {
      queryCache.clear('users');
      io.emit('users:changed');
    }, 800);
  };

  const broadcastMembers = async () => {
    await throttle('broadcast:members', async () => {
      queryCache.clear('members');
      io.emit('members:changed');
    }, 800);
  };

  const broadcastTimeStamps = async () => {
    await throttle('broadcast:timestamps', async () => {
      queryCache.clear('time_stamps');
      io.emit('timestamps:changed');
    }, 1000);
  };

  const broadcastRanks = async () => {
    await throttle('broadcast:ranks', async () => {
      queryCache.clear('ranks');
      const rows = await db.prepare('SELECT rank_value, rank_name FROM ranks ORDER BY rank_value DESC').all();
      io.emit('ranks:data', rows);
    }, 2000);
  };

  const broadcastPager = async (senderName) => {
    await throttle('broadcast:pager', async () => {
      io.emit('pager:alert', { sender: senderName, timestamp: Date.now() });
    }, 3000);
  };

  const broadcastAnnouncement = async (content) => {
    io.emit('announcement:updated', { content });
  };

  const broadcastStreifenAppSetting = (enabled) => {
    io.emit('settings:streifen-app', { enabled });
  };

  app.use('/api', createRoutes({ 
    broadcastDienstblatt, 
    broadcastAnnouncements, 
    broadcastUsers, 
    broadcastMembers, 
    broadcastTimeStamps,
    broadcastRanks,
    broadcastPager,
    broadcastAnnouncement,
    broadcastStreifenAppSetting,
    sendWelcomeDM,
    sendDismissalDM
  }));

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Auth erforderlich'));
    const user = verifyToken(token);
    if (!user) return next(new Error('Ungültiger Token'));
    socket.user = user;
    next();
  });

  io.on('connection', async (socket) => {
    try {
      const dienstblattRows = await db.prepare(
        'SELECT * FROM dienstblatt ORDER BY date DESC, shift, officer_name LIMIT 200'
      ).all();
      socket.emit('dienstblatt:data', dienstblattRows);
      const announcementRows = await db.prepare(
        'SELECT a.*, u.display_name as author_name FROM announcements a LEFT JOIN users u ON a.author_id = u.id ORDER BY a.created_at DESC LIMIT 20'
      ).all();
      socket.emit('announcements:data', announcementRows);
      const ranksRows = await db.prepare('SELECT rank_value, rank_name FROM ranks ORDER BY rank_value DESC').all();
      socket.emit('ranks:data', ranksRows);
      const settingRow = await db.prepare("SELECT `value` FROM app_settings WHERE `key` = 'streifen_app_enabled'").get();
      socket.emit('settings:streifen-app', { enabled: settingRow?.value === '1' });
    } catch (err) {
      console.error('Socket initial data:', err);
    }

    socket.on('dienstblatt:refresh', async () => {
      try {
        const rows = await db.prepare(
          'SELECT * FROM dienstblatt ORDER BY date DESC, shift, officer_name LIMIT 200'
        ).all();
        socket.emit('dienstblatt:data', rows);
      } catch (err) {
        console.error('dienstblatt:refresh', err);
      }
    });

    socket.on('announcements:refresh', async () => {
      try {
        const rows = await db.prepare(
          'SELECT a.*, u.display_name as author_name FROM announcements a LEFT JOIN users u ON a.author_id = u.id ORDER BY a.created_at DESC LIMIT 20'
        ).all();
        socket.emit('announcements:data', rows);
      } catch (err) {
        console.error('announcements:refresh', err);
      }
    });

    socket.on('ranks:refresh', async () => {
      try {
        const rows = await db.prepare('SELECT rank_value, rank_name FROM ranks ORDER BY rank_value DESC').all();
        socket.emit('ranks:data', rows);
      } catch (err) {
        console.error('ranks:refresh', err);
      }
    });
  });

  // Automatische Ausstempelung um 2 Uhr nachts
  const scheduleAutoClockOut = () => {
    const now = new Date();
    const next2AM = new Date(now);
    next2AM.setHours(2, 0, 0, 0);
    
    if (now.getHours() >= 2) {
      next2AM.setDate(next2AM.getDate() + 1);
    }
    
    const msUntil2AM = next2AM.getTime() - now.getTime();
    
    setTimeout(async () => {
      try {
        console.log('Automatische Ausstempelung um 2 Uhr wird ausgeführt...');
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
        
        if (result.changes > 0) {
          console.log(`${result.changes} User automatisch ausgestempelt`);
          broadcastTimeStamps?.();
          broadcastUsers?.();
        }
      } catch (err) {
        console.error('Fehler bei automatischer Ausstempelung:', err);
      }
      
      scheduleAutoClockOut();
    }, msUntil2AM);
    
    console.log(`Nächste automatische Ausstempelung geplant für: ${next2AM.toLocaleString('de-DE')}`);
  };

  scheduleAutoClockOut();

  httpServer.listen(PORT, () => {
    console.log('LSPD Dienstblatt Server läuft auf Port', PORT);
  });
}

start().catch((err) => {
  console.error('Server-Start fehlgeschlagen:', err);
  process.exit(1);
});
