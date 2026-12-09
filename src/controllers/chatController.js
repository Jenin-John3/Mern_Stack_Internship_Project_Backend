const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { getOnlineUserIds } = require("../sockets");

// GET /api/chat/contacts - people you can message, with unread counts
async function listContacts(req, res) {
  const me = req.user._id;
  const users = await User.find({ isActive: true, _id: { $ne: me } }).sort({ name: 1 });

  const unreadRows = await Message.aggregate([
    { $match: { to: new mongoose.Types.ObjectId(String(me)), read: false } },
    { $group: { _id: "$from", count: { $sum: 1 } } },
  ]);
  const unread = Object.fromEntries(unreadRows.map((r) => [String(r._id), r.count]));
  const onlineIds = getOnlineUserIds();

  res.json({
    contacts: users.map((u) => ({
      _id: u._id,
      name: u.name,
      role: u.role,
      title: u.title,
      online: onlineIds.includes(String(u._id)),
      unread: unread[String(u._id)] || 0,
    })),
  });
}

// GET /api/chat/:userId - message history between you and one person
async function getHistory(req, res) {
  const other = await User.findById(req.params.userId);
  if (!other) throw new AppError("User not found.", 404);

  const me = req.user._id;
  const messages = await Message.find({
    $or: [
      { from: me, to: other._id },
      { from: other._id, to: me },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(100);

  await Message.updateMany({ from: other._id, to: me, read: false }, { read: true });
  res.json({ messages: messages.reverse() });
}

module.exports = { listContacts, getHistory };
