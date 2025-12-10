const express = require('express');
const router = express.Router();
const signer = require('../services/signer');
const { getSupabase } = require('../config/supabase');
const crypto = require('crypto');

// Initialize signer on first request
let signerInitialized = false;

async function ensureSignerInitialized() {
  if (!signerInitialized) {
    await signer.init();
    signerInitialized = true;
  }
}

/**
 * POST /v1/attest
 * Sign an attestation payload
 * 
 * Body:
 * {
 *   agent_id: string,
 *   org_id: string,
 *   request_id: string,
 *   ts: ISO timestamp,
 *   method: string,
 *   url: string,
 *   path: string,
 *   body_digest: string,
 *   headers_digest: string,
 *   policy_snapshot_id: string (optional),
 *   nonce: string,
 *   ttl: number (seconds)
 * }
 */
router.post('/attest', async (req, res, next) => {
  try {
    await ensureSignerInitialized();

    const {
      agent_id,
      org_id,
      request_id,
      ts,
      method,
      url,
      path,
      body_digest,
      headers_digest,
      policy_snapshot_id,
      nonce,
      ttl
    } = req.body;

    // Validate required fields
    if (!agent_id || !org_id || !request_id || !method || !url) {
      return res.status(400).json({
        error: 'Missing required fields',
        required: ['agent_id', 'org_id', 'request_id', 'method', 'url']
      });
    }

    // Validate URL format
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch (urlError) {
      return res.status(400).json({
        error: 'Invalid URL format',
        details: urlError.message
      });
    }

    // Validate method
    const validMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    if (!validMethods.includes(method.toUpperCase())) {
      return res.status(400).json({
        error: 'Invalid HTTP method',
        valid_methods: validMethods
      });
    }

    // Validate TTL (max 300 seconds = 5 minutes)
    const validatedTtl = ttl ? Math.min(Math.max(parseInt(ttl), 10), 300) : 30;

    // Build attestation payload
    const payload = {
      agent_id,
      org_id,
      request_id,
      ts: ts || new Date().toISOString(),
      method: method.toUpperCase(),
      url,
      path: path || parsedUrl.pathname,
      body_digest: body_digest || 'sha256:empty',
      headers_digest: headers_digest || 'sha256:empty',
      policy_snapshot_id: policy_snapshot_id || null,
      nonce: nonce || crypto.randomBytes(16).toString('hex'),
      ttl: validatedTtl
    };

    // Sign the payload
    const { payload: payloadBase64, signature } = await signer.sign(payload);

    // Create attestation header
    const attestationHeader = `${payloadBase64}.${signature}`;

    // Log signing event to Supabase (optional, non-blocking)
    setImmediate(async () => {
      try {
        const supabase = getSupabase();
        if (supabase) {
          await supabase.from('audit_logs').insert({
            org_id,
            action: 'attestation.signed',
            resource_type: 'attestation',
            resource_id: request_id,
            details: {
              agent_id,
              method: payload.method,
              url: url.substring(0, 100) // truncate for storage
            }
          });
        }
      } catch (logError) {
        console.error('Failed to log signing event:', logError);
      }
    });

    res.json({
      attestation_header: attestationHeader,
      payload: payload,
      expires_at: new Date(Date.now() + (validatedTtl * 1000)).toISOString()
    });

  } catch (error) {
    console.error('Attestation error:', error);
    next(error);
  }
});

/**
 * GET /v1/public-key
 * Get the public key for verification (local mode only)
 */
router.get('/public-key', async (req, res, next) => {
  try {
    await ensureSignerInitialized();

    const publicKey = signer.getPublicKey();
    
    if (!publicKey) {
      return res.status(404).json({
        error: 'Public key not available in current mode'
      });
    }

    res.json({
      public_key: publicKey,
      algorithm: 'Ed25519',
      format: 'base64'
    });

  } catch (error) {
    next(error);
  }
});

/**
 * POST /v1/verify
 * Verify an attestation (for testing, local mode only)
 */
router.post('/verify', async (req, res, next) => {
  try {
    await ensureSignerInitialized();

    const { attestation_header } = req.body;

    if (!attestation_header) {
      return res.status(400).json({
        error: 'Missing attestation_header'
      });
    }

    const parts = attestation_header.split('.');
    if (parts.length !== 2) {
      return res.status(400).json({
        error: 'Invalid attestation_header format. Expected: base64payload.base64signature'
      });
    }

    const [payloadBase64, signature] = parts;

    if (!payloadBase64 || !signature) {
      return res.status(400).json({
        error: 'Invalid attestation_header format'
      });
    }

    let payload;
    try {
      const payloadJson = Buffer.from(payloadBase64, 'base64').toString('utf8');
      payload = JSON.parse(payloadJson);
    } catch (parseError) {
      return res.status(400).json({
        error: 'Failed to parse attestation payload',
        details: parseError.message
      });
    }

    // Verify signature
    let isValid = false;
    try {
      isValid = signer.verify(payloadBase64, signature);
    } catch (verifyError) {
      return res.status(400).json({
        error: 'Signature verification failed',
        details: verifyError.message
      });
    }

    // Check TTL
    const now = Date.now();
    const issuedAt = new Date(payload.ts).getTime();
    
    if (isNaN(issuedAt)) {
      return res.status(400).json({
        error: 'Invalid timestamp in payload'
      });
    }

    const expiresAt = issuedAt + ((payload.ttl || 30) * 1000);
    const isExpired = now > expiresAt;

    res.json({
      valid: isValid && !isExpired,
      signature_valid: isValid,
      expired: isExpired,
      payload: payload,
      issued_at: payload.ts,
      expires_at: new Date(expiresAt).toISOString()
    });

  } catch (error) {
    console.error('Verification error:', error);
    next(error);
  }
});

module.exports = router;
