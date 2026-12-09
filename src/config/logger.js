// Winston logger: prints to the terminal and saves to backend/logs/*.log
const path = require("path");
const winston = require("winston");

const logDir = path.join(__dirname, "../../logs");

const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [
    new winston.transports.File({ filename: path.join(logDir, "error.log"), level: "error" }),
    new winston.transports.File({ filename: path.join(logDir, "app.log") }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp({ format: "HH:mm:ss" }),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          const extra = Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
          return `${timestamp} ${level}: ${message}${extra}`;
        })
      ),
    }),
  ],
});

// Small helper so every important event is logged the same way.
logger.audit = (action, req, details = {}) => {
  logger.info(action, {
    action,
    user: req.user ? req.user.email : undefined,
    endpoint: `${req.method} ${req.originalUrl}`,
    ...details,
  });
};

module.exports = logger;
