/**
 * Authentication middleware for API routes
 * 
 * Current status:
 * - Agent auth: Basic bearer token length check (replace with DB lookup or HMAC validation)
 * - User auth: Placeholder for Auth0 JWT validation (integrate jwks-rsa + express-jwt)
 * - Rate limiting: In-memory (replace with Redis for multi-instance)
 * 
 * See README for production hardening steps.
 */

/**
 * Authentication middleware for API routes
 * Validates agent secrets and Auth0 JWT tokens
 */

/**
 * Simple agent authentication using bearer token
 * For production, use proper JWT validation
 */
function authenticateAgent(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      error: 'Missing authorization header',
      message: 'Please provide Authorization: Bearer <token>'
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({
      error: 'Invalid authorization format',
      message: 'Expected: Authorization: Bearer <token>'
    });
  }

  const token = parts[1];

  // In production, validate against database or JWT
  // For now, just check if token exists
  if (!token || token.length < 10) {
    return res.status(401).json({
      error: 'Invalid token',
      message: 'Token must be at least 10 characters'
    });
  }

  // Attach token to request for later use
  req.agentToken = token;
  next();
}

/**
 * Optional authentication - doesn't fail if no auth provided
 * Useful for endpoints that work with or without auth
 */
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader) {
    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0] === 'Bearer') {
      req.agentToken = parts[1];
    }
  }

  next();
}

/**
 * Validate Auth0 JWT token (for dashboard users)
 * This is a placeholder - implement proper Auth0 JWT validation
 */
function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      error: 'Authentication required',
      message: 'Please provide a valid Auth0 token'
    });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({
      error: 'Invalid authorization format'
    });
  }

  const token = parts[1];

  // TODO: Implement Auth0 JWT validation
  // For now, just check token exists
  if (!token) {
    return res.status(401).json({
      error: 'Invalid token'
    });
  }

  // In production, decode and validate JWT, extract user info
  req.user = {
    sub: 'user-placeholder',
    org_id: null // Extract from JWT claims
  };

  next();
}

/**
 * Rate limiting by IP address
 * Simple in-memory implementation - use Redis in production
 */
const rateLimitStore = new Map();

function rateLimit(options = {}) {
  const {
    windowMs = 60000, // 1 minute
    maxRequests = 100,
    message = 'Too many requests, please try again later'
  } = options;

  return (req, res, next) => {
    const key = req.ip || req.connection.remoteAddress;
    const now = Date.now();

    if (!rateLimitStore.has(key)) {
      rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
      return next();
    }

    const record = rateLimitStore.get(key);

    if (now > record.resetTime) {
      // Reset window
      record.count = 1;
      record.resetTime = now + windowMs;
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit exceeded',
        message,
        retryAfter: Math.ceil((record.resetTime - now) / 1000)
      });
    }

    record.count++;
    next();
  };
}

// Cleanup old rate limit entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000); // Clean up every minute

module.exports = {
  authenticateAgent,
  authenticateUser,
  optionalAuth,
  rateLimit
};
