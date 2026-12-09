const express = require("express");
const { listActivity } = require("../controllers/activityController");
const { protect } = require("../middleware/auth");

const router = express.Router();
router.get("/", protect, listActivity);

module.exports = router;
