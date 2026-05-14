const { AppError } = require('../shared/errors');

function logError(err, req, status) {
  const payload = {
    at: new Date().toISOString(),
    level: status >= 500 ? 'error' : 'warn',
    type: 'application_error',
    request_id: req.requestId,
    method: req.method,
    path: req.originalUrl,
    status,
    code: err.code || err.name || 'ERROR',
    message: err.message,
    user_id: req.user?.id || null,
    factory_id: req.factoryId || null,
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
  };

  console.error(JSON.stringify(payload));

  if (process.env.ERROR_MONITOR_WEBHOOK_URL && status >= 500 && typeof fetch === 'function') {
    fetch(process.env.ERROR_MONITOR_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }
}

function withRequestId(body, req) {
  if (req.requestId) return { ...body, request_id: req.requestId };
  return body;
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof AppError) {
    const body = { success: false, error: err.message, code: err.code || undefined };
    if (err.detail && process.env.NODE_ENV !== 'production') body.detail = err.detail;
    logError(err, req, err.status);
    return res.status(err.status).json(withRequestId(body, req));
  }

  if (err.code === '23505') {
    logError(err, req, 409);
    return res.status(409).json(withRequestId({ success: false, error: 'Duplicate entry', code: 'CONFLICT', detail: err.detail }, req));
  }

  if (err.code === '23503') {
    logError(err, req, 400);
    return res.status(400).json(withRequestId({ success: false, error: 'Referenced record not found', code: 'FK_VIOLATION', detail: err.detail }, req));
  }

  if (err.code === '23502') {
    logError(err, req, 400);
    return res.status(400).json(withRequestId({ success: false, error: 'Required field missing', code: 'NULL_VIOLATION', detail: err.detail }, req));
  }

  if (err.type === 'entity.too.large' || err.code === 'LIMIT_FILE_SIZE') {
    logError(err, req, 413);
    return res.status(413).json(withRequestId({ success: false, error: 'File too large', code: 'FILE_TOO_LARGE' }, req));
  }

  const status = err.statusCode || err.status || 500;
  const body = { success: false, error: err.message || 'Internal server error', code: 'INTERNAL_ERROR' };
  if (process.env.NODE_ENV !== 'production') body.stack = err.stack;
  logError(err, req, status);
  return res.status(status).json(withRequestId(body, req));
}

module.exports = errorHandler;
