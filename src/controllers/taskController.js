const logger = require("../config/logger");
const Task = require("../models/Task");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { uploadBuffer, deleteFile } = require("../config/cloudinary");
const { notify, addActivity, emitToUser, getIo } = require("../utils/realtime");
const { countTasks } = require("./userController");

const PRIORITY_ORDER = { High: 3, Medium: 2, Low: 1 };
const isAdmin = (user) => user.role === "admin";
const idOf = (value) => (value && value._id ? String(value._id) : value ? String(value) : null);

// ---------- permission helpers ----------

// Which tasks can this user see?  Admin: all.  Member: assigned to them or created by them.
function visibleFilter(user) {
  if (isAdmin(user)) return {};
  return { $or: [{ assignedTo: user._id }, { createdBy: user._id }] };
}

function canAccess(task, user) {
  if (isAdmin(user)) return true;
  const me = String(user._id);
  return idOf(task.assignedTo) === me || idOf(task.createdBy) === me;
}

// Load a task and make sure the current user is allowed to touch it.
async function findTaskFor(req) {
  const task = await Task.findById(req.params.id);
  if (!task) throw new AppError("Task not found.", 404);
  if (!canAccess(task, req.user)) throw new AppError("You do not have access to this task.", 403);
  return task;
}

async function checkAssignee(userId) {
  if (!userId) return null;
  const user = await User.findById(userId);
  if (!user || !user.isActive) throw new AppError("You can only assign tasks to active users.", 400);
  return user;
}

function populateTask(query) {
  return query.populate("assignedTo createdBy attachments.uploadedBy", "name email role");
}

// Tell everyone who can see the task that it changed, so their screens refresh.
function broadcastTaskChange(task, type) {
  const io = getIo();
  if (!io) return;
  let target = io.to("admins");
  [idOf(task.assignedTo), idOf(task.createdBy)].filter(Boolean).forEach((id) => (target = target.to(`user:${id}`)));
  target.emit("task:changed", { type, taskId: String(task._id) });
}

const toDate = (value) => (value ? new Date(value + "T00:00:00") : null);
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- CRUD ----------

// GET /api/tasks?search=&status=&priority=&sort=&assignedTo=
async function listTasks(req, res) {
  const { search, status, priority, sort, assignedTo } = req.query;
  const filter = { ...visibleFilter(req.user) };

  if (typeof search === "string" && search.trim()) {
    filter.title = { $regex: escapeRegex(search.trim().slice(0, 100)), $options: "i" };
  }
  if (["Pending", "In Progress", "Completed"].includes(status)) filter.status = status;
  if (["Low", "Medium", "High"].includes(priority)) filter.priority = priority;
  if (isAdmin(req.user) && typeof assignedTo === "string" && /^[a-f\d]{24}$/i.test(assignedTo)) {
    filter.assignedTo = assignedTo;
  }

  let tasks = await populateTask(Task.find(filter).sort({ updatedAt: -1 }).limit(300));

  if (sort === "priority") {
    tasks.sort((a, b) => PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority]);
  } else if (sort === "dueDate") {
    // tasks without a due date go last
    tasks.sort((a, b) => (a.dueDate ? a.dueDate.getTime() : Infinity) - (b.dueDate ? b.dueDate.getTime() : Infinity));
  } else if (sort === "newest") {
    tasks.sort((a, b) => b.createdAt - a.createdAt);
  }

  res.json({ tasks });
}

// GET /api/tasks/assigned - tasks assigned to the logged-in user
async function listAssignedToMe(req, res) {
  const tasks = await populateTask(Task.find({ assignedTo: req.user._id }).sort({ dueDate: 1 }));
  res.json({ tasks });
}

// GET /api/tasks/stats - numbers for the dashboard
async function getStats(req, res) {
  const filter = visibleFilter(req.user);
  const counts = await countTasks(filter);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue = await Task.countDocuments({ ...filter, status: { $ne: "Completed" }, dueDate: { $lt: today } });

  const recent = await populateTask(Task.find(filter).sort({ updatedAt: -1 }).limit(6));
  const upcoming = await populateTask(
    Task.find({ ...filter, status: { $ne: "Completed" }, dueDate: { $gte: today } }).sort({ dueDate: 1 }).limit(5)
  );

  const result = { scope: isAdmin(req.user) ? "workspace" : "personal", counts, overdue, recent, upcoming };

  // Workspace-level numbers only for admins
  if (isAdmin(req.user)) {
    const [totalUsers, activeUsers, unassigned] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      Task.countDocuments({ assignedTo: null, status: { $ne: "Completed" } }),
    ]);
    const workload = await Task.aggregate([
      { $match: { assignedTo: { $ne: null }, status: { $ne: "Completed" } } },
      { $group: { _id: "$assignedTo", open: { $sum: 1 } } },
      { $sort: { open: -1 } },
      { $limit: 5 },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user" } },
      { $unwind: "$user" },
      { $project: { open: 1, name: "$user.name" } },
    ]);
    result.workspace = { totalUsers, activeUsers, unassigned, workload };
  }

  res.json(result);
}

// GET /api/tasks/:id
async function getTask(req, res) {
  await findTaskFor(req);
  const task = await populateTask(Task.findById(req.params.id));
  res.json({ task });
}

// POST /api/tasks
async function createTask(req, res) {
  const data = req.body;
  let assignee = null;

  if (isAdmin(req.user)) {
    assignee = await checkAssignee(data.assignedTo);
  } else {
    // Members cannot assign work to other people - their tasks are assigned to themselves.
    if (data.assignedTo && data.assignedTo !== String(req.user._id)) {
      throw new AppError("Only admins can assign tasks to other people.", 403);
    }
    assignee = req.user;
  }

  const task = await Task.create({
    title: data.title,
    description: data.description,
    priority: data.priority,
    status: data.status,
    dueDate: toDate(data.dueDate),
    assignedTo: assignee ? assignee._id : null,
    createdBy: req.user._id,
  });

  logger.audit("task_create", req, { taskId: String(task._id), title: task.title });
  await addActivity({ actor: req.user, text: `created "${task.title}"`, task: task._id, audience: [task.assignedTo, req.user._id] });

  if (assignee && String(assignee._id) !== String(req.user._id)) {
    logger.audit("task_assign", req, { taskId: String(task._id), assignedTo: assignee.email });
    await notify(assignee._id, `${req.user.name} assigned you "${task.title}"`, task._id);
  }

  broadcastTaskChange(task, "created");
  res.status(201).json({ task: await populateTask(Task.findById(task._id)) });
}

// PATCH /api/tasks/:id
async function updateTask(req, res) {
  const task = await findTaskFor(req);
  const data = req.body;
  const before = { status: task.status, assignedTo: idOf(task.assignedTo) };

  // Assignment rules
  if (data.assignedTo !== undefined) {
    const newId = data.assignedTo || null;
    if (newId !== before.assignedTo) {
      if (!isAdmin(req.user)) throw new AppError("Only admins can assign tasks.", 403);
      await checkAssignee(newId);
      task.assignedTo = newId;
    }
  }

  ["title", "description", "priority", "status"].forEach((field) => {
    if (data[field] !== undefined) task[field] = data[field];
  });
  if (data.dueDate !== undefined) task.dueDate = toDate(data.dueDate);

  // If the description changes, the old AI summary is no longer correct.
  if (data.description !== undefined && task.isModified("description")) task.aiSummary = "";

  await task.save();
  logger.audit("task_update", req, { taskId: String(task._id), fields: Object.keys(data) });

  const people = [idOf(task.assignedTo), idOf(task.createdBy), before.assignedTo];
  const others = (ids) => [...new Set(ids.filter((id) => id && id !== String(req.user._id)))];

  if (before.status !== task.status) {
    await addActivity({ actor: req.user, text: `moved "${task.title}" to ${task.status}`, task: task._id, audience: people });
    for (const id of others([idOf(task.assignedTo), idOf(task.createdBy)])) {
      await notify(id, `${req.user.name} moved "${task.title}" to ${task.status}`, task._id);
    }
  } else {
    await addActivity({ actor: req.user, text: `updated "${task.title}"`, task: task._id, audience: people });
    for (const id of others([idOf(task.assignedTo)])) {
      if (id === before.assignedTo) await notify(id, `${req.user.name} updated "${task.title}"`, task._id);
    }
  }

  if (idOf(task.assignedTo) !== before.assignedTo) {
    logger.audit("task_assign", req, { taskId: String(task._id), assignedTo: idOf(task.assignedTo) });
    if (task.assignedTo && idOf(task.assignedTo) !== String(req.user._id)) {
      await notify(task.assignedTo, `${req.user.name} assigned you "${task.title}"`, task._id);
    }
    if (before.assignedTo && before.assignedTo !== String(req.user._id)) {
      await notify(before.assignedTo, `You were unassigned from "${task.title}"`, task._id);
    }
  }

  broadcastTaskChange(task, "updated");
  if (before.assignedTo && before.assignedTo !== idOf(task.assignedTo)) {
    emitToUser(before.assignedTo, "task:changed", { type: "updated", taskId: String(task._id) });
  }

  res.json({ task: await populateTask(Task.findById(task._id)) });
}

// PATCH /api/tasks/:id/assign (admin) - { assignedTo: userId | null }
async function assignTask(req, res) {
  req.body = { assignedTo: req.body.assignedTo };
  return updateTask(req, res);
}

// DELETE /api/tasks/:id (admin)
async function deleteTask(req, res) {
  const task = await Task.findById(req.params.id);
  if (!task) throw new AppError("Task not found.", 404);

  for (const file of task.attachments) {
    await deleteFile(file.publicId, file.resourceType).catch((err) =>
      logger.warn("Could not delete file from Cloudinary", { action: "cloudinary_delete", error: err.message })
    );
  }
  await task.deleteOne();

  logger.audit("task_delete", req, { taskId: String(task._id), title: task.title });
  await addActivity({ actor: req.user, text: `deleted "${task.title}"`, audience: [task.assignedTo, task.createdBy] });
  if (task.assignedTo && idOf(task.assignedTo) !== String(req.user._id)) {
    await notify(task.assignedTo, `${req.user.name} deleted "${task.title}"`);
  }

  broadcastTaskChange(task, "deleted");
  res.json({ message: "Task deleted." });
}

// ---------- attachments ----------

// POST /api/tasks/:id/attachments  (form-data field name: "file")
async function uploadAttachment(req, res) {
  const task = await findTaskFor(req);
  if (!req.file) throw new AppError("Please choose a file to upload.", 400);
  if (task.attachments.length >= 5) throw new AppError("A task can have at most 5 attachments.", 400);

  const isPdf = req.file.mimetype === "application/pdf";
  let result;
  try {
    result = await uploadBuffer(req.file.buffer, isPdf);
  } catch (err) {
    logger.error("Cloudinary upload failed", { action: "upload_error", error: err.message, user: req.user.email });
    const reason = /signature|api_secret|api_key/i.test(err.message || "")
      ? "Cloudinary keys are wrong. Copy the API key and secret again into backend/.env."
      : "Upload to cloud storage failed. Please try again.";
    throw new AppError(reason, 502);
  }

  task.attachments.push({
    url: result.secure_url, // only the HTTPS link is stored in MongoDB, not the file
    publicId: result.public_id,
    resourceType: result.resource_type,
    name: req.file.originalname.slice(0, 120),
    size: req.file.size,
    mimeType: req.file.mimetype,
    uploadedBy: req.user._id,
  });
  await task.save();

  logger.audit("attachment_upload", req, { taskId: String(task._id), file: req.file.originalname });
  await addActivity({ actor: req.user, text: `attached a file to "${task.title}"`, task: task._id, audience: [task.assignedTo, task.createdBy] });

  broadcastTaskChange(task, "updated");
  res.status(201).json({ task: await populateTask(Task.findById(task._id)) });
}

// DELETE /api/tasks/:id/attachments/:attachmentId (admin or the uploader)
async function deleteAttachment(req, res) {
  const task = await findTaskFor(req);
  const file = task.attachments.id(req.params.attachmentId);
  if (!file) throw new AppError("Attachment not found.", 404);
  if (!isAdmin(req.user) && String(file.uploadedBy) !== String(req.user._id)) {
    throw new AppError("Only an admin or the uploader can remove this file.", 403);
  }

  await deleteFile(file.publicId, file.resourceType).catch(() => {});
  file.deleteOne();
  await task.save();

  logger.audit("attachment_delete", req, { taskId: String(task._id), file: file.name });
  broadcastTaskChange(task, "updated");
  res.json({ task: await populateTask(Task.findById(task._id)) });
}

module.exports = {
  findTaskFor,
  listTasks,
  listAssignedToMe,
  getStats,
  getTask,
  createTask,
  updateTask,
  assignTask,
  deleteTask,
  uploadAttachment,
  deleteAttachment,
};
