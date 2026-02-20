// routes/userRoutes.js - All API Routes for KodBank
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
const SALT_ROUNDS = 10;

// =========================================================
// POST /api/register - User Registration
// =========================================================
router.post('/register', async (req, res) => {
    const { username, email, password, phone } = req.body;

    if (!username || !email || !password || !phone) {
        return res.status(400).json({ success: false, message: 'All fields are required.' });
    }

    try {
        // Check if username already exists
        const [existingUsers] = await pool.execute(
            'SELECT uid FROM KodUser WHERE username = ?',
            [username]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({ success: false, message: 'Username already taken. Please choose another.' });
        }

        // Check if email already exists
        const [existingEmails] = await pool.execute(
            'SELECT uid FROM KodUser WHERE email = ?',
            [email]
        );

        if (existingEmails.length > 0) {
            return res.status(409).json({ success: false, message: 'Email already registered. Please log in.' });
        }

        // Hash password using bcrypt
        const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

        // Insert new user into KodUser table
        await pool.execute(
            `INSERT INTO KodUser (username, email, password, phone, balance, role)
       VALUES (?, ?, ?, ?, 100000.00, 'customer')`,
            [username, email, hashedPassword, phone]
        );

        return res.status(201).json({
            success: true,
            message: '🎉 Account created successfully! Redirecting to login...',
        });
    } catch (err) {
        console.error('Registration error:', err);
        return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
});

// =========================================================
// POST /api/login - User Login with JWT
// =========================================================
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required.' });
    }

    try {
        // Validate username exists
        const [users] = await pool.execute(
            'SELECT uid, username, password, role FROM KodUser WHERE username = ?',
            [username]
        );

        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid username or password.' });
        }

        const user = users[0];

        // Compare password using bcrypt
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ success: false, message: 'Invalid username or password.' });
        }

        // Generate JWT token (HS256, 1 hour expiry)
        const expiresIn = '1h';
        const token = jwt.sign(
            {
                sub: user.username,
                role: user.role,
                uid: user.uid,
            },
            process.env.JWT_SECRET,
            {
                algorithm: 'HS256',
                expiresIn,
            }
        );

        // Store token in UserToken table
        const expiryDate = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now
        const mysqlExpiry = expiryDate.toISOString().slice(0, 19).replace('T', ' ');

        await pool.execute(
            'INSERT INTO UserToken (token, uid, expiry) VALUES (?, ?, ?)',
            [token, user.uid, mysqlExpiry]
        );

        // Send token as httpOnly cookie
        res.cookie('kodbank_token', token, {
            httpOnly: true,
            secure: false, // Set to true in production with HTTPS
            sameSite: 'strict',
            maxAge: 60 * 60 * 1000, // 1 hour in ms
        });

        return res.status(200).json({
            success: true,
            message: 'Login successful! Welcome back.',
            username: user.username,
            role: user.role,
        });
    } catch (err) {
        console.error('Login error:', err);
        return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
    }
});

// =========================================================
// POST /api/logout - Logout (clear cookie)
// =========================================================
router.post('/logout', authMiddleware, async (req, res) => {
    try {
        const token = req.cookies?.kodbank_token;

        // Remove token from database
        if (token) {
            await pool.execute('DELETE FROM UserToken WHERE token = ?', [token]);
        }

        // Clear the cookie
        res.clearCookie('kodbank_token', {
            httpOnly: true,
            sameSite: 'strict',
        });

        return res.status(200).json({ success: true, message: 'Logged out successfully.' });
    } catch (err) {
        console.error('Logout error:', err);
        return res.status(500).json({ success: false, message: 'Logout failed.' });
    }
});

// =========================================================
// GET /api/balance - Check Balance (Protected)
// =========================================================
router.get('/balance', authMiddleware, async (req, res) => {
    try {
        const username = req.user.sub;

        const [rows] = await pool.execute(
            'SELECT balance, username, email FROM KodUser WHERE username = ?',
            [username]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        return res.status(200).json({
            success: true,
            balance: parseFloat(rows[0].balance),
            username: rows[0].username,
            email: rows[0].email,
        });
    } catch (err) {
        console.error('Balance fetch error:', err);
        return res.status(500).json({ success: false, message: 'Could not retrieve balance.' });
    }
});

// =========================================================
// POST /api/deposit - Deposit Money (Protected)
// =========================================================
router.post('/deposit', authMiddleware, async (req, res) => {
    const { amount, description } = req.body;
    const username = req.user.sub;
    const uid = req.user.uid;

    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid deposit amount.' });
    }

    const depositAmount = parseFloat(amount);

    try {
        // Update balance
        await pool.execute(
            'UPDATE KodUser SET balance = balance + ? WHERE username = ?',
            [depositAmount, username]
        );

        // Fetch updated balance
        const [rows] = await pool.execute(
            'SELECT balance FROM KodUser WHERE username = ?',
            [username]
        );

        const newBalance = parseFloat(rows[0].balance);

        // Log transaction
        await pool.execute(
            'INSERT INTO Transactions (uid, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
            [uid, 'deposit', depositAmount, newBalance, description || 'Deposit']
        );

        return res.status(200).json({
            success: true,
            message: `✅ ₹${depositAmount.toLocaleString('en-IN')} deposited successfully!`,
            balance: newBalance,
        });
    } catch (err) {
        console.error('Deposit error:', err);
        return res.status(500).json({ success: false, message: 'Deposit failed. Please try again.' });
    }
});

// =========================================================
// POST /api/withdraw - Withdraw Money (Protected)
// =========================================================
router.post('/withdraw', authMiddleware, async (req, res) => {
    const { amount, description } = req.body;
    const username = req.user.sub;
    const uid = req.user.uid;

    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid withdrawal amount.' });
    }

    const withdrawAmount = parseFloat(amount);

    try {
        // Fetch current balance
        const [rows] = await pool.execute(
            'SELECT balance FROM KodUser WHERE username = ?',
            [username]
        );

        const currentBalance = parseFloat(rows[0].balance);

        // Validate sufficient balance
        if (withdrawAmount > currentBalance) {
            return res.status(400).json({
                success: false,
                message: `Insufficient balance. Available: ₹${currentBalance.toLocaleString('en-IN')}`,
            });
        }

        // Update balance
        await pool.execute(
            'UPDATE KodUser SET balance = balance - ? WHERE username = ?',
            [withdrawAmount, username]
        );

        const newBalance = currentBalance - withdrawAmount;

        // Log transaction
        await pool.execute(
            'INSERT INTO Transactions (uid, type, amount, balance_after, description) VALUES (?, ?, ?, ?, ?)',
            [uid, 'withdraw', withdrawAmount, newBalance, description || 'Withdrawal']
        );

        return res.status(200).json({
            success: true,
            message: `✅ ₹${withdrawAmount.toLocaleString('en-IN')} withdrawn successfully!`,
            balance: newBalance,
        });
    } catch (err) {
        console.error('Withdraw error:', err);
        return res.status(500).json({ success: false, message: 'Withdrawal failed. Please try again.' });
    }
});

// =========================================================
// GET /api/transactions - Transaction History (Protected)
// =========================================================
router.get('/transactions', authMiddleware, async (req, res) => {
    const uid = req.user.uid;

    try {
        const [rows] = await pool.execute(
            `SELECT txid, type, amount, balance_after, description, created_at
       FROM Transactions
       WHERE uid = ?
       ORDER BY created_at DESC
       LIMIT 20`,
            [uid]
        );

        return res.status(200).json({
            success: true,
            transactions: rows,
        });
    } catch (err) {
        console.error('Transaction history error:', err);
        return res.status(500).json({ success: false, message: 'Could not retrieve transactions.' });
    }
});

// =========================================================
// GET /api/profile - Get User Profile (Protected)
// =========================================================
router.get('/profile', authMiddleware, async (req, res) => {
    const username = req.user.sub;

    try {
        const [rows] = await pool.execute(
            'SELECT uid, username, email, phone, role, balance, created_at FROM KodUser WHERE username = ?',
            [username]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found.' });
        }

        return res.status(200).json({ success: true, user: rows[0] });
    } catch (err) {
        console.error('Profile fetch error:', err);
        return res.status(500).json({ success: false, message: 'Could not retrieve profile.' });
    }
});

module.exports = router;
