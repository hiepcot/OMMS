const crypto = require('crypto');
const morgan = require('morgan');

function requestContext(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

function productionLogger() {
  return morgan((tokens, req, res) => JSON.stringify({
    at: new Date().toISOString(),
    level: 'info',
    type: 'http_request',
    request_id: req.requestId,
    method: tokens.method(req, res),
    url: tokens.url(req, res),
    status: Number(tokens.status(req, res)),
    response_ms: Number(tokens['response-time'](req, res)),
    content_length: tokens.res(req, res, 'content-length') || 0,
    remote_addr: tokens['remote-addr'](req, res),
    user_id: req.user?.id || null,
    factory_id: req.factoryId || null,
  }));
}

module.exports = { requestContext, productionLogger };
