const mongoose = require("mongoose");
const env = require("./env");
const logger = require("./logger");

// Query injection (e.g. { "$gt": "" }) is prevented because:
//  - every request body is checked by a Zod schema (only plain strings/numbers get through)
//  - Express 5 parses query strings as plain strings, and we whitelist every query value
//  - strictQuery drops unknown fields from filters
mongoose.set("strictQuery", true);

async function connectDB() {
  await mongoose.connect(env.mongoUri);
  logger.info("Connected to MongoDB", { action: "db_connect" });
}

module.exports = connectDB;
