const AppError = require("../utils/AppError");

// validate(schema) checks req.body with a Zod schema.
// Bad data -> 400 with a clear message. Good data -> req.body is replaced with the cleaned data.
function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || {});
    if (!result.success) {
      const first = result.error.issues[0];
      const field = first.path.join(".");
      throw new AppError(field ? `${field}: ${first.message}` : first.message, 400);
    }
    req.body = result.data;
    next();
  };
}

module.exports = validate;
