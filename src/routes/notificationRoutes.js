const express = require("express");
const { listNotifications, markAllRead, markRead } = require("../controllers/notificationController");
const { protect } = require("../middleware/auth");
const checkId = require("../middleware/checkId");

const router = express.Router();
router.param("id", checkId);
router.use(protect);

router.get("/", listNotifications);
router.patch("/read-all", markAllRead);
router.patch("/:id/read", markRead);

module.exports = router;
