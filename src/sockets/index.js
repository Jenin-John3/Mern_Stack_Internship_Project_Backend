const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const env = require("../config/env");
const logger = require("../config/logger");
const User = require("../models/User");
const Message = require("../models/Message");
const { setIo } = require("../utils/realtime");

// userId -> number of open tabs (a user can be connected from more than one tab)
const online = new Map();

function readCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const found = cookieHeader.split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : null;
}

const messageSchema = z.object({
  to: z.string().regex(/^[a-f\d]{24}$/i),
  text: z.string().trim().min(1).max(2000),
});

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrl, credentials: true },
  });
  setIo(io);

  // Authenticate every socket with the same JWT cookie used by the REST API.
  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, "token");
      if (!token) return next(new Error("Not logged in"));
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.id);
      if (!user || !user.isActive) return next(new Error("Not allowed"));
      socket.user = user;
      next();
    } catch (err) {
      next(new Error("Invalid session"));
    }
  });

  io.on("connection", (socket) => {
    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);
    if (socket.user.role === "admin") socket.join("admins");

    online.set(userId, (online.get(userId) || 0) + 1);
    io.emit("presence:update", [...online.keys()]);

    // Private message: save it, then deliver to the receiver and the sender's other tabs.
    socket.on("message:send", async (data, reply = () => {}) => {
      const parsed = messageSchema.safeParse(data);
      if (!parsed.success) return reply({ error: "Message must be 1-2000 characters." });

      try {
        const receiver = await User.findById(parsed.data.to);
        if (!receiver || !receiver.isActive) return reply({ error: "This user is not available." });

        const message = await Message.create({ from: userId, to: receiver._id, text: parsed.data.text });
        const payload = message.toObject();
        io.to(`user:${receiver._id}`).to(`user:${userId}`).emit("message:new", payload);
        reply({ message: payload });
      } catch (err) {
        logger.error("Socket message failed", { action: "socket_error", user: socket.user.email, error: err.message });
        reply({ error: "Could not send message." });
      }
    });

    socket.on("message:read", async (fromId) => {
      if (typeof fromId !== "string" || !/^[a-f\d]{24}$/i.test(fromId)) return;
      await Message.updateMany({ from: fromId, to: userId, read: false }, { read: true });
    });

    socket.on("disconnect", () => {
      const count = (online.get(userId) || 1) - 1;
      if (count <= 0) online.delete(userId);
      else online.set(userId, count);
      io.emit("presence:update", [...online.keys()]);
    });
  });

  return io;
}

function getOnlineUserIds() {
  return [...online.keys()];
}

module.exports = { initSocket, getOnlineUserIds };
