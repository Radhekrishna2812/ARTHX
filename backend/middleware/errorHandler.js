export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  // Postgres unique constraint violation
  if (err?.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'A record with that unique value already exists.',
    });
  }

  // Postgres invalid UUID / input syntax
  if (err?.code === '22P02') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier or input format.',
    });
  }

  // Postgres foreign key violation
  if (err?.code === '23503') {
    return res.status(400).json({
      success: false,
      message: 'Referenced record does not exist.',
    });
  }

  const statusCode = err?.statusCode || 500;
  if (statusCode >= 500) {
    console.error('ARTHX API Error:', err);
  }

  return res.status(statusCode).json({
    success: false,
    message: err?.message || 'An unexpected server error occurred.',
  });
}

export class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
