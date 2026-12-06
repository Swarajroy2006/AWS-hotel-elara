import rateLimit from "express-rate-limit";

export function rateLimitHandler(_request, response, _next, options) {
  response.status(options.statusCode).json({
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests, please try again later.",
    },
  });
}

export function createRateLimiter(options) {
  return rateLimit({
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...options,
    handler: rateLimitHandler,
  });
}
