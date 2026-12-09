const Activity = require("../models/Activity");

// GET /api/activity - admins see the whole workspace, members see activity on their own tasks
async function listActivity(req, res) {
  const filter = req.user.role === "admin" ? {} : { audience: req.user._id };
  const activity = await Activity.find(filter).sort({ createdAt: -1 }).limit(30).populate("actor", "name");
  res.json({ activity });
}

module.exports = { listActivity };
