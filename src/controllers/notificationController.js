const Notification = require("../models/Notification");
const AppError = require("../utils/AppError");

// GET /api/notifications
async function listNotifications(req, res) {
  const notifications = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  const unread = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ notifications, unread });
}

// PATCH /api/notifications/read-all
async function markAllRead(req, res) {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ message: "All notifications marked as read." });
}

// PATCH /api/notifications/:id/read  (only your own notifications)
async function markRead(req, res) {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { read: true },
    { new: true }
  );
  if (!notification) throw new AppError("Notification not found.", 404);
  res.json({ notification });
}

module.exports = { listNotifications, markAllRead, markRead };
