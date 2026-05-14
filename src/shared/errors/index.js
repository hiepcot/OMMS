/**
 * Shared error classes and API response helpers.
 *
 * Usage:
 *   const { AppError, ok, created, badRequest, notFound } = require('../../shared/errors');
 *
 *   // Throw a structured error (caught by errorHandler middleware):
 *   throw new AppError('Employee not found', 404);
 *
 *   // Send a successful response:
 *   return ok(res, { id: employee.id });
 *   return ok(res, rows, { total, page, limit });
 */

// ---------------------------------------------------------------------------
// AppError — structured error with HTTP status
// ---------------------------------------------------------------------------

class AppError extends Error {
  /**
   * @param {string} message  Human-readable error message.
   * @param {number} status   HTTP status code (default 500).
   * @param {string} [code]   Optional machine-readable error code (e.g. 'NOT_FOUND').
   * @param {object} [detail] Optional extra detail (safe to expose in dev, hidden in prod).
   */
  constructor(message, status = 500, code = null, detail = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.statusCode = status; // alias for express errorHandler compatibility
    this.code = code;
    this.detail = detail;
  }

  static notFound(msg = 'Not found', code = 'NOT_FOUND') {
    return new AppError(msg, 404, code);
  }

  static badRequest(msg = 'Bad request', code = 'BAD_REQUEST', detail = null) {
    return new AppError(msg, 400, code, detail);
  }

  static forbidden(msg = 'Insufficient permissions', code = 'FORBIDDEN') {
    return new AppError(msg, 403, code);
  }

  static conflict(msg = 'Conflict', code = 'CONFLICT', detail = null) {
    return new AppError(msg, 409, code, detail);
  }

  static unprocessable(msg = 'Unprocessable entity', code = 'UNPROCESSABLE') {
    return new AppError(msg, 422, code);
  }

  static internal(msg = 'Internal server error', code = 'INTERNAL_ERROR') {
    return new AppError(msg, 500, code);
  }
}

// ---------------------------------------------------------------------------
// Standard API response envelope helpers
//
// All responses follow:  { success, data, error, meta }
// ---------------------------------------------------------------------------

/**
 * 200 OK — success with data.
 * @param {object} res         Express response object.
 * @param {*}      data        Response payload (object, array, or primitive).
 * @param {object} [pagination] Optional pagination metadata (from paginationMeta()).
 *                              Attached as top-level `pagination` key to match frontend contract.
 */
function ok(res, data, pagination = undefined) {
  const body = { success: true, data };
  if (pagination !== undefined) body.pagination = pagination;
  return res.status(200).json(body);
}

/**
 * 201 Created — success after resource creation.
 * @param {object} res   Express response object.
 * @param {*}      data  The created resource.
 */
function created(res, data) {
  return res.status(201).json({ success: true, data });
}

/**
 * 204 No Content — success with no body (e.g. DELETE).
 * @param {object} res Express response object.
 */
function noContent(res) {
  return res.status(204).send();
}

/**
 * Build a standard paginated meta object from query pagination params.
 * Uses `totalPages` (not `pages`) to match the frontend pagination contract.
 * @param {number} total  Total row count from COUNT query.
 * @param {number} page   Current page number (1-indexed).
 * @param {number} limit  Page size.
 * @returns {{ total: number, page: number, limit: number, totalPages: number }}
 */
function paginationMeta(total, page, limit) {
  return {
    total:      Number(total),
    page:       Number(page),
    limit:      Number(limit),
    totalPages: Math.ceil(Number(total) / Number(limit)) || 1,
  };
}

/**
 * 400 Bad Request.
 * @param {object} res      Express response object.
 * @param {string} message  Error message.
 * @param {string} [code]   Machine-readable code.
 */
function badRequest(res, message = 'Bad request', code = 'BAD_REQUEST') {
  return res.status(400).json({ success: false, error: message, code });
}

/**
 * 401 Unauthorized.
 */
function unauthorized(res, message = 'Authentication required') {
  return res.status(401).json({ success: false, error: message, code: 'UNAUTHORIZED' });
}

/**
 * 403 Forbidden.
 */
function forbidden(res, message = 'Insufficient permissions') {
  return res.status(403).json({ success: false, error: message, code: 'FORBIDDEN' });
}

/**
 * 404 Not Found.
 * @param {object} res      Express response object.
 * @param {string} message  Error message.
 */
function notFound(res, message = 'Not found') {
  return res.status(404).json({ success: false, error: message, code: 'NOT_FOUND' });
}

/**
 * 409 Conflict.
 */
function conflict(res, message = 'Conflict', detail = undefined) {
  const body = { success: false, error: message, code: 'CONFLICT' };
  if (detail !== undefined) body.detail = detail;
  return res.status(409).json(body);
}

/**
 * 500 Internal Server Error.
 * Logs the error and returns a sanitized response.
 * @param {object} res      Express response object.
 * @param {Error}  err      The caught error.
 * @param {string} [ctx]    Context string for the log (e.g. 'POST /api/assets').
 */
function serverError(res, err, ctx = '') {
  const label = ctx ? `[${ctx}]` : '';
  console.error(`❌ ${label}`, err);
  const body = { success: false, error: 'Internal server error', code: 'INTERNAL_ERROR' };
  if (process.env.NODE_ENV !== 'production') {
    body.detail = err?.message;
    body.stack  = err?.stack;
  }
  return res.status(500).json(body);
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  AppError,
  badRequest,
  conflict,
  created,
  forbidden,
  noContent,
  notFound,
  ok,
  paginationMeta,
  serverError,
  unauthorized,
};
