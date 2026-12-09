// Helpers that save notifications / activity in MongoDB and push them live with Socket.IO.
const Notification = require("../models/Notification");
const Activity = require("../models/Activity");

let io = null;

function setIo(socketServer) {
  io = socketServer;
}

function getIo() {
  return io;
}

// Every user joins a private room called "user:<id>" when they connect.
function emitToUser(userId, event, data) {
  if (io && userId) io.to(`user:${userId}`).emit(event, data);
}

async function notify(userId, text, taskId) {
  if (!userId) return;
  const notification = await Notification.create({ user: userId, text, task: taskId });
  emitToUser(userId, "notification:new", notification);
}

// audience = users who may see this line (admins always see everything).
async function addActivity({ actor, text, task, audience = [] }) {
  const ids = [...new Set(audience.filter(Boolean).map(String))];
  const activity = await Activity.create({ actor: actor._id, text, task, audience: ids });
  const payload = { ...activity.toObject(), actor: { _id: actor._id, name: actor.name } };

  if (!io) return;
  let target = io.to("admins");
  ids.forEach((id) => (target = target.to(`user:${id}`)));
  target.emit("activity:new", payload);
}

module.exports = { setIo, getIo, emitToUser, notify, addActivity };
