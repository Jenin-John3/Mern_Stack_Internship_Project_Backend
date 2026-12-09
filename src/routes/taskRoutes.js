const express = require("express");
const tasks = require("../controllers/taskController");
const { protect, allowRoles } = require("../middleware/auth");
const validate = require("../middleware/validate");
const checkId = require("../middleware/checkId");
const upload = require("../middleware/upload");
const { uploadLimiter } = require("../middleware/rateLimiters");
const { createTaskSchema, updateTaskSchema, assignSchema } = require("../validators/schemas");

const router = express.Router();
router.param("id", checkId);
router.param("attachmentId", checkId);
router.use(protect);

router.get("/", tasks.listTasks);
router.get("/stats", tasks.getStats);
router.get("/assigned", tasks.listAssignedToMe);
router.post("/", validate(createTaskSchema), tasks.createTask);

router.get("/:id", tasks.getTask);
router.patch("/:id", validate(updateTaskSchema), tasks.updateTask);
router.delete("/:id", allowRoles("admin"), tasks.deleteTask);
router.patch("/:id/assign", allowRoles("admin"), validate(assignSchema), tasks.assignTask);

router.post("/:id/attachments", uploadLimiter, upload.single("file"), tasks.uploadAttachment);
router.delete("/:id/attachments/:attachmentId", tasks.deleteAttachment);

module.exports = router;
