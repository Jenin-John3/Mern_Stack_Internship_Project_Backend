const rateLimit = require("express-rate-limit");

const message = (text) => ({ message: text });

// Every API route: 300 requests per 15 minutes per IP.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: message("Too many requests. Please slow down."),
});

// Login / register: 20 tries per 15 minutes (stops password guessing).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: message("Too many login attempts. Try again in 15 minutes."),
});

// AI summaries: 5 per minute per user (Gemini has its own limits too).
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  message: message("Too many AI requests. Please wait a minute."),
});

// Uploads: 20 per 10 minutes per user.
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: true,
  legacyHeaders: false,
  message: message("Too many uploads. Please wait a few minutes."),
});

module.exports = { apiLimiter, authLimiter, aiLimiter, uploadLimiter };
