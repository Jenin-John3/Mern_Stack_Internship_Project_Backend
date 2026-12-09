const express = require("express");
const { listContacts, getHistory } = require("../controllers/chatController");
const { protect } = require("../middleware/auth");
const checkId = require("../middleware/checkId");

const router = express.Router();
router.param("userId", checkId);
router.use(protect);

router.get("/contacts", listContacts);
router.get("/:userId", getHistory);

module.exports = router;
