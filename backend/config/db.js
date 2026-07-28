const mysql = require('mysql2');
require('dotenv').config();

// Aiven (and most managed MySQL) requires SSL. A local MySQL install
// generally isn't configured for it, so this is opt-in via DB_SSL=true
// rather than always-on — set DB_SSL=true in production/.env for Aiven,
// leave it unset for local development.
const useSSL = process.env.DB_SSL === 'true';

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  ...(useSSL ? { ssl: { rejectUnauthorized: false } } : {}),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

db.getConnection((err, conn) => {
  if (err) {
    console.error('MySQL connection failed:', err.message);
  } else {
    console.log(`✅ Connected to MySQL DB${useSSL ? ' (SSL)' : ' (local, no SSL)'}`);
    conn.release();
  }
});

module.exports = db.promise();