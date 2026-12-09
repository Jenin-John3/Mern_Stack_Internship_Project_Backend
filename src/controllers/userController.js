const logger = require("../config/logger");
const User = require("../models/User");
const Task = require("../models/Task");
const AppError = require("../utils/AppError");
const { publicUser } = require("./authController");
const { notify, getIo } = require("../utils/realtime");
const { getOnlineUserIds } = require("../sockets");

// Count tasks per status for one user (or for everyone when filter is {}).
async function countTasks(filter) {
  const rows = await Task.aggregate([{ $match: filter }, { $group: { _id: "$status", count: { $sum: 1 } } }]);
  const counts = { total: 0, Pending: 0, "In Progress": 0, Completed: 0 };
  rows.forEach((row) => {
    counts[row._id] = row.count;
    counts.total += row.count;
  });
  return counts;
}

// GET /api/users (admin) - every registered user with their task numbers
async function listUsers(req, res) {
  const users = await User.find().sort({ createdAt: 1 });
  const rows = await Task.aggregate([
    { $match: { assignedTo: { $ne: null } } },
    { $group: { _id: "$assignedTo", total: { $sum: 1 }, open: { $sum: { $cond: [{ $ne: ["$status", "Completed"] }, 1, 0] } } } },
  ]);
  const byUser = Object.fromEntries(rows.map((r) => [String(r._id), r]));
  const onlineIds = getOnlineUserIds();

  res.json({
    users: users.map((u) => ({
      ...publicUser(u),
      online: onlineIds.includes(String(u._id)),
      taskCount: byUser[u._id]?.total || 0,
      openCount: byUser[u._id]?.open || 0,
    })),
  });
}

// GET /api/users/:id (admin)
async function getUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError("User not found.", 404);
  const counts = await countTasks({ assignedTo: user._id });
  res.json({ user: publicUser(user), counts });
}

// GET /api/users/:id/tasks (admin) - tasks assigned to one member
async function getUserTasks(req, res) {
  const tasks = await Task.find({ assignedTo: req.params.id })
    .sort({ updatedAt: -1 })
    .populate("assignedTo createdBy", "name email");
  res.json({ tasks });
}

// PATCH /api/users/:id (admin) - change role and/or activate / deactivate
async function updateUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError("User not found.", 404);

  const isSelf = String(user._id) === String(req.user._id);
  if (isSelf) throw new AppError("You cannot change your own role or status.", 400);

  const { role, isActive } = req.body;

  // Never remove the last active admin.
  const losingAdmin = user.role === "admin" && (role === "member" || isActive === false);
  if (losingAdmin) {
    const admins = await User.countDocuments({ role: "admin", isActive: true });
    if (admins <= 1) throw new AppError("The workspace needs at least one active admin.", 400);
  }

  const changes = [];
  if (role !== undefined && role !== user.role) {
    user.role = role;
    changes.push(`role changed to ${role}`);
  }
  if (isActive !== undefined && isActive !== user.isActive) {
    user.isActive = isActive;
    changes.push(isActive ? "account activated" : "account deactivated");
  }
  await user.save();

  if (changes.length) {
    logger.audit("admin_update_user", req, { target: user.email, changes });
    if (user.isActive) await notify(user._id, `An admin updated your account: ${changes.join(", ")}.`);
    // Deactivated users are disconnected from live chat straight away.
    if (!user.isActive && getIo()) getIo().in(`user:${user._id}`).disconnectSockets(true);
  }

  res.json({ user: publicUser(user) });
}

// GET /api/users/directory (everyone) - active people, for chat and the assign dropdown
async function directory(req, res) {
  const users = await User.find({ isActive: true }).sort({ name: 1 });
  const onlineIds = getOnlineUserIds();
  res.json({
    users: users.map((u) => ({
      _id: u._id,
      name: u.name,
      role: u.role,
      title: u.title,
      online: onlineIds.includes(String(u._id)),
    })),
  });
}

// GET /api/users/me/profile (everyone)
async function getProfile(req, res) {
  const counts = await countTasks({ assignedTo: req.user._id });
  const created = await Task.countDocuments({ createdBy: req.user._id });
  res.json({ user: publicUser(req.user), counts, created });
}

// PATCH /api/users/me/profile
async function updateProfile(req, res) {
  req.user.name = req.body.name;
  req.user.title = req.body.title;
  await req.user.save();
  logger.audit("update_profile", req);
  res.json({ user: publicUser(req.user) });
}

// PATCH /api/users/me/password
async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select("+password");
  const ok = await user.checkPassword(req.body.currentPassword);
  if (!ok) throw new AppError("Current password is incorrect.", 400);

  user.password = req.body.newPassword; // hashed by the pre-save hook
  await user.save();
  logger.audit("change_password", req);
  res.json({ message: "Password updated." });
}

module.exports = {
  countTasks,
  listUsers,
  getUser,
  getUserTasks,
  updateUser,
  directory,
  getProfile,
  updateProfile,
  changePassword,
};
