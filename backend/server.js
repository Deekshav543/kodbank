// server.js - KodBank Express Server
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { testConnection, initializeDatabase } = require('./db');
const userRoutes = require('./routes/userRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// =========================================================
// Middleware
// =========================================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// CORS Configuration
app.use(cors({
    origin: `http://localhost:${PORT}`,
    credentials: true,
}));

// Serve static frontend files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// =========================================================
// API Routes
// =========================================================
app.use('/api', userRoutes);

// =========================================================
// Frontend Route Handlers
// =========================================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'login.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'register.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'login.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'dashboard.html'));
});

// =========================================================
// 404 Handler
// =========================================================
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found.' });
});

// =========================================================
// Error Handler
// =========================================================
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ success: false, message: 'Internal server error.' });
});

// =========================================================
// Start Server
// =========================================================
async function startServer() {
    console.log('\n🏦 KodBank Server Starting...\n');

    // Test DB connection
    await testConnection();

    // Initialize database tables
    await initializeDatabase();

    // Start listening
    app.listen(PORT, () => {
        console.log(`\n🚀 KodBank is live at: http://localhost:${PORT}`);
        console.log(`📋 API Base URL: http://localhost:${PORT}/api`);
        console.log(`\nAvailable Pages:`);
        console.log(`   🔐 Login:     http://localhost:${PORT}/login`);
        console.log(`   📝 Register:  http://localhost:${PORT}/register`);
        console.log(`   🏠 Dashboard: http://localhost:${PORT}/dashboard`);
        console.log('\nPress Ctrl+C to stop the server.\n');
    });
}

startServer();
