/**
 * Simple logging utility
 * In production, use Winston or Pino
 */

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

const currentLevel = LOG_LEVELS[process.env.LOG_LEVEL || 'info'];

function formatMessage(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

function error(message, meta = {}) {
  if (currentLevel >= LOG_LEVELS.error) {
    console.error(formatMessage('error', message, meta));
  }
}

function warn(message, meta = {}) {
  if (currentLevel >= LOG_LEVELS.warn) {
    console.warn(formatMessage('warn', message, meta));
  }
}

function info(message, meta = {}) {
  if (currentLevel >= LOG_LEVELS.info) {
    console.log(formatMessage('info', message, meta));
  }
}

function debug(message, meta = {}) {
  if (currentLevel >= LOG_LEVELS.debug) {
    console.log(formatMessage('debug', message, meta));
  }
}

/**
 * Log HTTP request
 */
function logRequest(req, res, duration) {
  const logData = {
    method: req.method,
    path: req.path,
    status: res.statusCode,
    duration: `${duration}ms`,
    ip: req.ip || req.connection.remoteAddress
  };

  if (res.statusCode >= 500) {
    error('HTTP Request', logData);
  } else if (res.statusCode >= 400) {
    warn('HTTP Request', logData);
  } else {
    info('HTTP Request', logData);
  }
}

module.exports = {
  error,
  warn,
  info,
  debug,
  logRequest
};
