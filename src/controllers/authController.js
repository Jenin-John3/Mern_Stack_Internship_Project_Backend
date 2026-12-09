const jwt = require("jsonwebtoken");
const env = require("../config/env");
const logger = require("../config/logger");
const User = require("../models/User");
const AppError = require("../utils/AppError");

const ONE_DAY = 24 * 60 * 60 * 1000;

function cookieOptions() {
  return {
    httpOnly: true, // JavaScript cannot read the cookie -> safer against XSS
    secure: env.isProduction, // HTTPS only in production
    sameSite: env.isProduction ? "none" : "lax", // "none" required for cross-site cookies (Vercel -> Render)
    path: "/",
  };
}

// Create a JWT and put it in an HttpOnly cookie.
function sendToken(res, user) {
  const token = jwt.sign({ id: user._id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
  res.cookie("token", token, { ...cookieOptions(), maxAge: ONE_DAY });
}

// Only send safe fields to the browser (never the password).
function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
  };
}

// POST /api/auth/register
async function register(req, res) {
  const { name, email, password } = req.body;

  const exists = await User.findOne({ email });
  if (exists) throw new AppError("This email is already registered.", 409);

  // The very first account becomes the workspace Admin. Everyone after is a Member.
  const isFirstUser = (await User.countDocuments()) === 0;
  const user = await User.create({ name, email, password, role: isFirstUser ? "admin" : "member" });

  sendToken(res, user);
  req.user = user;
  logger.audit("register", req, { role: user.role });
  res.status(201).json({ user: publicUser(user) });
}

// POST /api/auth/login
async function login(req, res) {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select("+password");
  const passwordOk = user ? await user.checkPassword(password) : false;

  if (!user || !passwordOk) {
    logger.warn("login_failed", { action: "login_failed", email, endpoint: "POST /api/auth/login" });
    throw new AppError("Invalid email or password.", 401);
  }
  if (!user.isActive) throw new AppError("Your account has been deactivated. Contact an admin.", 403);

  user.lastLogin = new Date();
  await user.save();

  sendToken(res, user);
  req.user = user;
  logger.audit("login", req);
  res.json({ user: publicUser(user) });
}

// POST /api/auth/logout
function logout(req, res) {
  res.clearCookie("token", cookieOptions());
  logger.audit("logout", req);
  res.json({ message: "Logged out." });
}

// GET /api/auth/me
function me(req, res) {
  res.json({ user: publicUser(req.user) });
}

module.exports = { register, login, logout, me, publicUser };
