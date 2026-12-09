// An error with an HTTP status code. Throw it anywhere and the error handler sends it.
class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

module.exports = AppError;
