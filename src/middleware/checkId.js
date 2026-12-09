const AppError = require("../utils/AppError");

// Used with router.param(...) so every :id in a URL must look like a MongoDB id.
function checkId(req, res, next, value) {
  if (!/^[a-f\d]{24}$/i.test(value)) throw new AppError("Invalid id.", 400);
  next();
}

module.exports = checkId;
