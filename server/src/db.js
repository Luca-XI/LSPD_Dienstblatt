import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_USER = process.env.DB_USER || 'lspd';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_DATABASE = process.env.DB_DATABASE || 'lspd';

let pool = null;

function createWrapper(p) {
  return {
    prepare(sql) {
      return {
        async run(...args) {
          const [result] = await p.execute(sql, args);
          return {
            lastInsertRowid: result.insertId ?? 0,
            changes: result.affectedRows ?? 0,
          };
        },
        async get(...args) {
          const [rows] = await p.execute(sql, args);
          return rows && rows[0] ? rows[0] : null;
        },
        async all(...args) {
          const [rows] = await p.execute(sql, args);
          return Array.isArray(rows) ? rows : [];
        },
      };
    },
  };
}

let db = null;

const AUTH_HELP = `
MariaDB nutzt für diesen User eine Anmeldung, die Node.js nicht unterstützt (GSSAPI).

Lösung:
1. In HeidiSQL verbinden und die Datei server/setup-mariadb-user.sql ausführen
   (legt User "lspd" mit Passwort "lspd123" an).
2. Im Ordner server eine Datei .env anlegen (Kopie von .env.example) mit:
   DB_USER=lspd
   DB_PASSWORD=lspd123
3. Server neu starten (npm run dev)
`;

export async function initDb() {
  let temp;
  try {
    temp = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
    });
  } catch (err) {
    if (err.code === 'AUTH_SWITCH_PLUGIN_ERROR' || (err.message && err.message.includes('auth_gssapi_client'))) {
      console.error('\n' + AUTH_HELP);
      throw new Error('MariaDB-Auth: Bitte User "lspd" anlegen und in server/.env eintragen. Siehe Anleitung oben.');
    }
    throw err;
  }
  await temp.query(`CREATE DATABASE IF NOT EXISTS \`${DB_DATABASE}\``);
  await temp.end();

  pool = await mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  db = createWrapper(pool);

  // Tabellen (MariaDB/MySQL Syntax)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      display_name VARCHAR(255),
      first_name VARCHAR(255),
      last_name VARCHAR(255),
      phone VARCHAR(64),
      email VARCHAR(255),
      profile_id VARCHAR(128),
      role VARCHAR(64) DEFAULT 'member',
      rank INT DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  for (const col of [
    'rank INT DEFAULT 0',
    'first_name VARCHAR(255)',
    'last_name VARCHAR(255)',
    'phone VARCHAR(64)',
    'email VARCHAR(255)',
    'profile_id VARCHAR(128)',
    'must_change_password TINYINT(1) DEFAULT 1',
    'rank_updated_at DATETIME DEFAULT NULL',
    'frakverwaltung TINYINT(1) DEFAULT 0',
    'discord_id VARCHAR(64)',
  ]) {
    try {
      await pool.query(`ALTER TABLE users ADD COLUMN ${col}`);
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') throw e;
    }
  }
  await pool.query("UPDATE users SET rank = 10 WHERE role = 'admin' AND (rank IS NULL OR rank < 10)");
  await pool.query("UPDATE users SET rank_updated_at = created_at WHERE rank_updated_at IS NULL");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dienstblatt (
      id INT AUTO_INCREMENT PRIMARY KEY,
      date DATE NOT NULL,
      shift VARCHAR(255) NOT NULL,
      officer_name VARCHAR(255) NOT NULL,
      rank VARCHAR(255),
      notes TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updated_by INT,
      FOREIGN KEY (updated_by) REFERENCES users(id)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS announcements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      content TEXT NOT NULL,
      author_id INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (author_id) REFERENCES users(id)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS time_stamps (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      stamped_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      type VARCHAR(16) NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ranks (
      rank_value INT PRIMARY KEY,
      rank_name VARCHAR(255) NOT NULL
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      category VARCHAR(64) NOT NULL,
      action VARCHAR(255) NOT NULL,
      user_id INT,
      user_name VARCHAR(255),
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_category (category),
      INDEX idx_created_at (created_at)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      bezeichnung VARCHAR(255) NOT NULL,
      fahrzeug_id VARCHAR(128) NOT NULL,
      kennzeichen VARCHAR(64) NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_fahrzeug_id (fahrzeug_id)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS patrol_names (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_name (name)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS patrols (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vehicle_id INT NOT NULL,
      patrol_name_id INT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by INT,
      ended_at DATETIME DEFAULT NULL,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
      FOREIGN KEY (patrol_name_id) REFERENCES patrol_names(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  try {
    await pool.query('ALTER TABLE patrols ADD COLUMN patrol_name_id INT NULL');
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') throw e;
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS patrol_members (
      id INT AUTO_INCREMENT PRIMARY KEY,
      patrol_id INT NOT NULL,
      user_id INT NOT NULL,
      FOREIGN KEY (patrol_id) REFERENCES patrols(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uq_patrol_user (patrol_id, user_id)
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      \`key\` VARCHAR(64) PRIMARY KEY,
      \`value\` VARCHAR(255) NOT NULL DEFAULT '0'
    )
  `);
  const [[settingExists]] = await pool.query(
    "SELECT 1 FROM app_settings WHERE `key` = 'streifen_app_enabled'"
  );
  if (!settingExists) {
    await pool.query(
      "INSERT INTO app_settings (`key`, `value`) VALUES ('streifen_app_enabled', '1')"
    );
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS informationen (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ueberschrift VARCHAR(255) NOT NULL,
      \`text\` TEXT NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by INT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  try {
    await pool.query('ALTER TABLE informationen ADD COLUMN sort_order INT NOT NULL DEFAULT 0');
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') throw e;
  }
  await pool.query('UPDATE informationen SET sort_order = id WHERE sort_order = 0');

  const [[rankCount]] = await pool.query('SELECT COUNT(*) as c FROM ranks');
  if (rankCount && rankCount.c === 0) {
    const ranksData = [
      [0, 'Trainee'],
      [1, 'Recruit'],
      [2, 'Probitionary Officer'],
      [3, 'Officer'],
      [4, 'Senior Officer'],
      [5, 'Corporal'],
      [6, 'Senior Corporal'],
      [7, 'Sergeant'],
      [8, 'Lieutenant'],
      [9, 'Captain'],
      [10, 'Deputy Chief of Police'],
      [11, 'Assistant Chief of Police'],
      [12, 'Chief of Police'],
    ];
    for (const [value, name] of ranksData) {
      await pool.query('INSERT INTO ranks (rank_value, rank_name) VALUES (?, ?)', [value, name]);
    }
    console.log('Ränge in DB angelegt.');
  }

  const [[row]] = await pool.query('SELECT COUNT(*) as c FROM users');
  if (row && row.c === 0) {
    const initPassword = process.env.INIT_ADMIN_PASSWORD || 'admin123';
    const hash = bcrypt.hashSync(initPassword, 10);
    await pool.query(
      'INSERT INTO users (username, password_hash, display_name, role, rank) VALUES (?, ?, ?, ?, ?)',
      ['admin', hash, 'Administrator', 'admin', 10]
    );
    console.log('Admin-User erstellt. Login: admin / ' + initPassword);
  }

  console.log('MariaDB verbunden: ' + DB_DATABASE + '@' + DB_HOST);
  return db;
}

export function getDb() {
  if (!db) throw new Error('Datenbank noch nicht initialisiert. initDb() zuerst aufrufen.');
  return db;
}

export default getDb;
