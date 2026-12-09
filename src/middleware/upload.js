const multer = require("multer");
const AppError = require("../utils/AppError");

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

// Files stay in memory (not on disk) and are sent straight to Cloudinary.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new AppError("Only PNG, JPG, WEBP or PDF files are allowed.", 400));
  },
});

module.exports = upload;
