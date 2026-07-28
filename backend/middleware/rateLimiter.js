const rateLimit = require('express-rate-limit');

/**
 * Limits repeated login/signup attempts from the same IP to slow down
 * brute-force / credential-stuffing attacks. Doesn't touch any other route.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                  // 10 attempts per IP per window
  standardHeaders: true,    // Return rate limit info in RateLimit-* headers
  legacyHeaders: false,
  message: { error: 'Too many attempts from this device. Please try again in 15 minutes.' },
});

module.exports = { authLimiter };