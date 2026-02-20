// db.js - MySQL Database Connection using Aiven Cloud with SSL
const mysql = require('mysql2/promise');
require('dotenv').config();

const poolConfig = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
};

// Enable SSL for Aiven Cloud MySQL
if (process.env.DB_SSL === 'true') {
    poolConfig.ssl = {
        rejectUnauthorized: false,
    };
}

const pool = mysql.createPool(poolConfig);

// Test the connection on startup
async function testConnection() {
    try {
        const conn = await pool.getConnection();
        console.log('✅ Connected to Aiven MySQL database successfully!');
        conn.release();
    } catch (err) {
        console.error('❌ Database connection failed:', err.message);
        process.exit(1);
    }
}

// Initialize database tables
async function initializeDatabase() {
    try {
        const conn = await pool.getConnection();

        // Create KodUser table
        await conn.execute(`
      CREATE TABLE IF NOT EXISTS KodUser (
        uid INT PRIMARY KEY AUTO_INCREMENT,
        username VARCHAR(100) UNIQUE NOT NULL,
        email VARCHAR(255) NOT NULL,
        password VARCHAR(255) NOT NULL,
        balance DECIMAL(15, 2) DEFAULT 100000.00,
        phone VARCHAR(20),
        role VARCHAR(50) DEFAULT 'customer',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

        // Create UserToken table
        await conn.execute(`
      CREATE TABLE IF NOT EXISTS UserToken (
        tid INT PRIMARY KEY AUTO_INCREMENT,
        token TEXT NOT NULL,
        uid INT NOT NULL,
        expiry DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (uid) REFERENCES KodUser(uid) ON DELETE CASCADE
      )
    `);

        // Create Transactions table (bonus feature)
        await conn.execute(`
      CREATE TABLE IF NOT EXISTS Transactions (
        txid INT PRIMARY KEY AUTO_INCREMENT,
        uid INT NOT NULL,
        type ENUM('deposit', 'withdraw') NOT NULL,
        amount DECIMAL(15, 2) NOT NULL,
        balance_after DECIMAL(15, 2) NOT NULL,
        description VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (uid) REFERENCES KodUser(uid) ON DELETE CASCADE
      )
    `);

        console.log('✅ Database tables initialized successfully!');
        conn.release();
    } catch (err) {
        console.error('❌ Failed to initialize database tables:', err.message);
        process.exit(1);
    }
}

module.exports = { pool, testConnection, initializeDatabase };
