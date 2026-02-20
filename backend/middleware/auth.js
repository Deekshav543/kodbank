// middleware/auth.js - JWT Authentication Middleware
const jwt = require('jsonwebtoken');
require('dotenv').config();

const authMiddleware = (req, res, next) => {
    try {
        // Read token from httpOnly cookie
        const token = req.cookies?.kodbank_token;

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. No token provided. Please log in.',
            });
        }

        // Verify the JWT signature and expiry
        const decoded = jwt.verify(token, process.env.JWT_SECRET, {
            algorithms: ['HS256'],
        });

        // Attach user data (username, role) to the request object
        req.user = {
            sub: decoded.sub,       // username
            role: decoded.role,
            uid: decoded.uid,
        };

        next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: 'Session expired. Please log in again.',
                expired: true,
            });
        }

        if (err.name === 'JsonWebTokenError') {
            return res.status(401).json({
                success: false,
                message: 'Invalid token. Please log in again.',
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Authentication error.',
        });
    }
};

module.exports = authMiddleware;
