const express = require("express");
const { summarizeTask } = require("../controllers/aiController");
const { protect } = require("../middleware/auth");
const { aiLimiter } = require("../middleware/rateLimiters");
const checkId = require("../middleware/checkId");

const router = express.Router();
router.param("id", checkId);

router.post("/tasks/:id/summary", protect, aiLimiter, summarizeTask);

module.exports = router;
