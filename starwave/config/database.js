const sqlite3 = require('sqlite3').verbose();
const mysql = require('mysql2/promise');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

let dbType = 'sqlite';
let mysqlPool = null;
let sqliteDb = null;

const rdsHost = process.env.RDS_HOSTNAME;
const rdsUser = process.env.RDS_USERNAME || 'starwaveadmin';
const rdsPassword = process.env.RDS_PASSWORD || '';
const rdsDatabase = process.env.RDS_DB_NAME || 'starwave';
const rdsPort = parseInt(process.env.RDS_PORT || '3306', 10);
const sqlitePath = process.env.SQLITE_PATH || path.join(__dirname, '..', 'starwave.db');

async function initDatabase() {
  if (rdsHost && rdsPassword) {
    try {
      const initConn = await mysql.createConnection({
        host: rdsHost,
        port: rdsPort,
        user: rdsUser,
        password: rdsPassword,
        connectTimeout: 4000
      });
      await initConn.query(`CREATE DATABASE IF NOT EXISTS \`${rdsDatabase}\``);
      await initConn.end();

      mysqlPool = mysql.createPool({
        host: rdsHost,
        port: rdsPort,
        user: rdsUser,
        password: rdsPassword,
        database: rdsDatabase,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 4000
      });

      const [rows] = await mysqlPool.query('SELECT 1 + 1 AS res');
      if (rows && rows[0].res === 2) {
        dbType = 'mysql';
        console.log(`Connected to MySQL: ${rdsHost}/${rdsDatabase}`);
        await createTables();
        return;
      }
    } catch (err) {
      console.warn(`MySQL connection unavailable (${err.message}). Using SQLite.`);
    }
  }

  dbType = 'sqlite';
  sqliteDb = new sqlite3.Database(sqlitePath, (err) => {
    if (err) console.error('Failed to open SQLite database:', err.message);
  });

  await createTables();
}

async function createTables() {
  if (dbType === 'mysql') {
    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS events (
        id INT AUTO_INCREMENT PRIMARY KEY,
        slug VARCHAR(120) UNIQUE NOT NULL,
        title VARCHAR(255) NOT NULL,
        tagline VARCHAR(255),
        description TEXT,
        category VARCHAR(80) NOT NULL,
        venue VARCHAR(255) NOT NULL,
        start_date DATETIME NOT NULL,
        end_date DATETIME NOT NULL,
        capacity INT NOT NULL DEFAULT 500,
        registered_count INT NOT NULL DEFAULT 0,
        ticket_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        status VARCHAR(40) NOT NULL DEFAULT 'Upcoming',
        poster_url TEXT,
        video_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS schedules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        event_id INT NOT NULL,
        track_name VARCHAR(100) NOT NULL,
        session_title VARCHAR(255) NOT NULL,
        speaker_name VARCHAR(150),
        speaker_role VARCHAR(150),
        start_time VARCHAR(20) NOT NULL,
        end_time VARCHAR(20) NOT NULL,
        location_room VARCHAR(100),
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_event (event_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS attendees (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        company VARCHAR(150),
        phone VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booking_ref VARCHAR(60) UNIQUE NOT NULL,
        event_id INT NOT NULL,
        attendee_id INT NOT NULL,
        ticket_tier VARCHAR(50) NOT NULL DEFAULT 'General',
        quantity INT NOT NULL DEFAULT 1,
        total_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        payment_status VARCHAR(50) NOT NULL DEFAULT 'Confirmed',
        qr_code_data TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_event_booking (event_id),
        INDEX idx_attendee_booking (attendee_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS media_assets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        event_id INT,
        title VARCHAR(255) NOT NULL,
        file_type VARCHAR(50) NOT NULL,
        s3_key VARCHAR(500) NOT NULL,
        s3_url TEXT NOT NULL,
        cdn_url TEXT,
        file_size BIGINT DEFAULT 0,
        uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } else {
    const run = (sql) =>
      new Promise((resolve, reject) => {
        sqliteDb.run(sql, (err) => (err ? reject(err) : resolve()));
      });

    await run(`
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        tagline TEXT,
        description TEXT,
        category TEXT NOT NULL,
        venue TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        capacity INTEGER NOT NULL DEFAULT 500,
        registered_count INTEGER NOT NULL DEFAULT 0,
        ticket_price REAL NOT NULL DEFAULT 0.0,
        status TEXT NOT NULL DEFAULT 'Upcoming',
        poster_url TEXT,
        video_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        track_name TEXT NOT NULL,
        session_title TEXT NOT NULL,
        speaker_name TEXT,
        speaker_role TEXT,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        location_room TEXT,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS attendees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        company TEXT,
        phone TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        booking_ref TEXT UNIQUE NOT NULL,
        event_id INTEGER NOT NULL,
        attendee_id INTEGER NOT NULL,
        ticket_tier TEXT NOT NULL DEFAULT 'General',
        quantity INTEGER NOT NULL DEFAULT 1,
        total_price REAL NOT NULL DEFAULT 0.0,
        payment_status TEXT NOT NULL DEFAULT 'Confirmed',
        qr_code_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS media_assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER,
        title TEXT NOT NULL,
        file_type TEXT NOT NULL,
        s3_key TEXT NOT NULL,
        s3_url TEXT NOT NULL,
        cdn_url TEXT,
        file_size INTEGER DEFAULT 0,
        uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }
}

async function query(sql, params = []) {
  if (dbType === 'mysql') {
    const [rows] = await mysqlPool.query(sql, params);
    if (rows && rows.insertId !== undefined) {
      return { insertId: rows.insertId, affectedRows: rows.affectedRows, rows };
    }
    return rows;
  }

  const trimmed = sql.trim().toUpperCase();
  if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA')) {
    return new Promise((resolve, reject) => {
      sqliteDb.all(sql, params, (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  }

  return new Promise((resolve, reject) => {
    sqliteDb.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ insertId: this.lastID, affectedRows: this.changes });
    });
  });
}

module.exports = {
  initDatabase,
  query,
  getDbType: () => dbType
};
