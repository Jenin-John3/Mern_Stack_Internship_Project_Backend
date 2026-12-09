const mongoose = require("mongoose");

// One line in the workspace activity feed, e.g. "Asha completed 'Fix login bug'".
const activitySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    text: { type: String, required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: "Task" },
    // users (besides admins) allowed to see this line
    audience: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Activity", activitySchema);
