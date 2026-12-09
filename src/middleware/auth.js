const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const AppError = require("../utils/AppError");

// 1. protect: only logged-in users get past this point.
// The JWT lives in an HttpOnly cookie called "token" (JavaScript in the browser cannot read it).
async function protect(req, res, next) {
  const token = req.cookies.token;
  if (!token) throw new AppError("Please log in to continue.", 401);

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    if (err.name === "TokenExpiredError") throw new AppError("Your session has expired. Please log in again.", 401);
    throw new AppError("Invalid session. Please log in again.", 401);
  }

  // Load the user from the database so role changes / deactivation apply immediately.
  const user = await User.findById(payload.id);
  if (!user) throw new AppError("User no longer exists.", 401);
  if (!user.isActive) throw new AppError("Your account has been deactivated. Contact an admin.", 403);

  req.user = user;
  next();
}

// 2. allowRoles("admin"): only the listed roles get past this point.
function allowRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new AppError("You do not have permission to do this.", 403);
    }
    next();
  };
}

module.exports = { protect, allowRoles };
