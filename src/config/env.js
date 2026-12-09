// Loads backend/.env and stops the server early if a required key is missing.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../../.env"), quiet: true });

const required = ["MONGODB_URI", "JWT_SECRET", "CLIENT_URL"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error("Missing in backend/.env:", missing.join(", "));
  console.error("Copy backend/.env.example to backend/.env and fill in your values.");
  process.exit(1);
}

function parseClientUrl(value) {
  const urls = value
    .split(",")
    .map((u) => u.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  return urls.length === 1 ? urls[0] : urls;
}

module.exports = {
  port: process.env.PORT || 5000,
  clientUrl: parseClientUrl(process.env.CLIENT_URL),
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  isProduction: process.env.NODE_ENV === "production",
  geminiKey: (process.env.GEMINI_API_KEY || "").trim(),
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
};
