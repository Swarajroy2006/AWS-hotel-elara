export class AppError extends Error {
  constructor(status, message, code = 'REQUEST_FAILED', options = {}) {
    super(message, options);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}
