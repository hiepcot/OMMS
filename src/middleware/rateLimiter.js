/**
 * Rate Limiter Middleware — The Kinetic Vault
 * Phase 0 Security Fix: Prevent brute-force attacks on login
 */

let rateLimit;
try {
  rateLimit = require('express-rate-limit');
} catch {
  rateLimit = null;
}

/**
 * Login rate limiter: 10 attempts per 15 minutes per IP
 */
const loginLimiter = rateLimit
  ? rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 10,
      message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => req.ip,
    })
  : (req, res, next) => next(); // passthrough if not installed

/**
 * General API rate limiter: 200 requests per minute per IP
 */
const apiLimiter = rateLimit
  ? rateLimit({
      windowMs: 60 * 1000,
      max: 200,
      message: { error: 'Too many requests. Please slow down.' },
      standardHeaders: true,
      legacyHeaders: false,
    })
  : (req, res, next) => next();

module.exports = { loginLimiter, apiLimiter };
