const http = require("http");
const env = require("./config/env"); // loads .env first
const logger = require("./config/logger");
const connectDB = require("./config/db");
const app = require("./app");
const { initSocket } = require("./sockets");

const server = http.createServer(app);
initSocket(server); // Socket.IO shares the same port as Express

connectDB()
  .then(() => {
    server.listen(env.port, () => logger.info(`API running on http://localhost:${env.port}`));
  })
  .catch((err) => {
    logger.error("MongoDB connection failed: " + err.message, { action: "db_error" });
    logger.error("Is MongoDB running? Check MONGODB_URI in backend/.env");
    process.exit(1);
  });

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") logger.error(`Port ${env.port} is already in use. Close the other server first.`);
  else logger.error(err.message);
  process.exit(1);
});
