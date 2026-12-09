const express = require("express");
const users = require("../controllers/userController");
const { protect, allowRoles } = require("../middleware/auth");
const validate = require("../middleware/validate");
const checkId = require("../middleware/checkId");
const { updateUserSchema, updateProfileSchema, changePasswordSchema } = require("../validators/schemas");

const router = express.Router();
router.param("id", checkId);
router.use(protect); // every route below needs a logged-in user

// Any logged-in user
router.get("/directory", users.directory);
router.get("/me/profile", users.getProfile);
router.patch("/me/profile", validate(updateProfileSchema), users.updateProfile);
router.patch("/me/password", validate(changePasswordSchema), users.changePassword);

// Admin only
router.get("/", allowRoles("admin"), users.listUsers);
router.get("/:id", allowRoles("admin"), users.getUser);
router.get("/:id/tasks", allowRoles("admin"), users.getUserTasks);
router.patch("/:id", allowRoles("admin"), validate(updateUserSchema), users.updateUser);

module.exports = router;
