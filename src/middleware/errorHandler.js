const multer = require("multer");
const AppError = require("../utils/AppError");
const logger = require("../config/logger");

// 404 for unknown API routes
function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// One place that turns every error into a clean JSON response.
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || "Something went wrong.";

  if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === "LIMIT_FILE_SIZE" ? "File is too large. Maximum size is 5 MB." : err.message;
  } else if (err.name === "CastError") {
    status = 400;
    message = "Invalid id.";
  } else if (err.code === 11000) {
    status = 409;
    message = "This email is already registered.";
  } else if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors)[0].message;
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Request body is not valid JSON.";
  }

  const details = { endpoint: `${req.method} ${req.originalUrl}`, user: req.user ? req.user.email : undefined, status };
  if (status >= 500) {
    logger.error(err.message, { action: "api_error", ...details, stack: err.stack });
    // Our own AppErrors have safe messages; unknown crashes get a generic one.
    if (!(err instanceof AppError)) message = "Server error. Please try again.";
  } else {
    logger.warn(message, { action: "api_error", ...details });
  }

  res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
