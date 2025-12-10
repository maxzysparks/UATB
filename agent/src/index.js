const fetch = require('node-fetch');
const crypto = require('crypto');
const { AbortController } = require('abort-controller');

/**
 * Helper to fetch with timeout using AbortController
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    if (error.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeoutMs}ms`);
    }
    throw error;
  }
}

/**
 * UATB Agent SDK
 * Wraps API calls with attestation headers and event logging
 */
class UATBAgent {
  constructor(config = {}) {
    this.agentId = config.agentId || process.env.AGENT_ID || 'agent-default';
    this.orgId = config.orgId || process.env.ORG_ID || 'org-default';
    this.attestationServiceUrl = config.attestationServiceUrl || process.env.ATTESTATION_SERVICE_URL || 'http://localhost:3001';
    this.eventIngestUrl = config.eventIngestUrl || process.env.EVENT_INGEST_URL || 'http://localhost:3000/api/v1/events';
    this.agentSecret = config.agentSecret || process.env.AGENT_SECRET;
    this.mode = config.mode || 'enforce'; // 'enforce', 'monitor', 'disabled'
    
    // Event buffering
    this.eventBuffer = [];
    this.eventBatchSize = config.eventBatchSize || 100;
    this.eventFlushInterval = config.eventFlushInterval || 5000; // ms
    
    // Start flush timer
    if (this.mode !== 'disabled') {
      this.startEventFlusher();
    }
  }

  /**
   * Make an attested API call
   * @param {string} url - Target URL
   * @param {Object} options - Fetch options (method, body, headers, etc.)
   * @returns {Promise<Response>}
   */
  async call(url, options = {}) {
    const startTime = Date.now();
    const requestId = crypto.randomUUID();
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body || null;

    // Validate URL
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch (urlError) {
      throw new Error(`Invalid URL: ${urlError.message}`);
    }

    try {
      // Generate attestation header
      let attestationHeader = null;
      if (this.mode !== 'disabled') {
        attestationHeader = await this.generateAttestation({
          requestId,
          method,
          url,
          body
        });
      }

      // Add attestation header to request
      const headers = {
        ...options.headers,
        ...(attestationHeader && { 'X-UATB-Attestation': attestationHeader })
      };

      // Make the actual API call
      const response = await fetch(url, {
        ...options,
        method,
        headers
      });

      const latency = Date.now() - startTime;

      // Buffer event for logging
      this.bufferEvent({
        request_id: requestId,
        org_id: this.orgId,
        agent_id: this.agentId,
        vendor: parsedUrl.hostname,
        url,
        method,
        status_code: response.status,
        latency_ms: latency,
        decision: this.mode === 'enforce' ? 'allow' : 'monitor',
        attestation_payload: attestationHeader ? { requestId, method, url } : null,
        attestation_signature: attestationHeader ? attestationHeader.split('.')[1] : null
      });

      return response;

    } catch (error) {
      const latency = Date.now() - startTime;

      // Log error event
      this.bufferEvent({
        request_id: requestId,
        org_id: this.orgId,
        agent_id: this.agentId,
        vendor: parsedUrl.hostname,
        url,
        method,
        status_code: 0,
        latency_ms: latency,
        decision: 'deny',
        error_message: error.message
      });

      throw error;
    }
  }

  /**
   * Generate attestation header
   */
  async generateAttestation({ requestId, method, url, body }) {
    const bodyDigest = body 
      ? `sha256:${crypto.createHash('sha256').update(typeof body === 'string' ? body : JSON.stringify(body)).digest('hex')}`
      : 'sha256:empty';

    const payload = {
      agent_id: this.agentId,
      org_id: this.orgId,
      request_id: requestId,
      ts: new Date().toISOString(),
      method,
      url,
      body_digest: bodyDigest,
      nonce: crypto.randomBytes(16).toString('hex'),
      ttl: 30
    };

    // Retry logic for attestation service
    const maxRetries = 2;
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetchWithTimeout(`${this.attestationServiceUrl}/v1/attest`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(this.agentSecret && { 'Authorization': `Bearer ${this.agentSecret}` })
          },
          body: JSON.stringify(payload)
        }, 5000);

        if (!response.ok) {
          const errorText = await response.text().catch(() => 'Unknown error');
          throw new Error(`Attestation service error: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        
        if (!data.attestation_header) {
          throw new Error('Invalid response from attestation service: missing attestation_header');
        }

        return data.attestation_header;

      } catch (error) {
        lastError = error;
        console.error(`Attestation attempt ${attempt + 1} failed:`, error.message);
        
        // Don't retry on client errors (4xx)
        if (error.message.includes('400') || error.message.includes('401') || error.message.includes('403')) {
          break;
        }

        // Wait before retry (exponential backoff)
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 100));
        }
      }
    }

    // All retries failed
    console.error('Failed to generate attestation after retries:', lastError);
    if (this.mode === 'enforce') {
      throw new Error(`Attestation failed: ${lastError.message}`);
    }
    return null; // In monitor mode, continue without attestation
  }

  /**
   * Buffer an event for batch sending
   */
  bufferEvent(event) {
    this.eventBuffer.push({
      ...event,
      created_at: new Date().toISOString()
    });

    // Flush if buffer is full
    if (this.eventBuffer.length >= this.eventBatchSize) {
      this.flushEvents();
    }
  }

  /**
   * Start periodic event flusher
   */
  startEventFlusher() {
    this.flushTimer = setInterval(() => {
      this.flushEvents();
    }, this.eventFlushInterval);
  }

  /**
   * Flush buffered events to backend
   */
  async flushEvents() {
    if (this.eventBuffer.length === 0) {
      return;
    }

    const events = [...this.eventBuffer];
    this.eventBuffer = [];

    try {
      const response = await fetchWithTimeout(this.eventIngestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.agentSecret && { 'Authorization': `Bearer ${this.agentSecret}` })
        },
        body: JSON.stringify({ events })
      }, 10000);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.error(`Failed to flush events: ${response.status} ${errorText}`);
        // Re-buffer events on failure (with limit to prevent memory issues)
        if (this.eventBuffer.length < 1000) {
          this.eventBuffer.unshift(...events); // Add to front to maintain order
        } else {
          console.warn(`Event buffer full, dropping ${events.length} events`);
        }
      } else {
        console.log(`✅ Flushed ${events.length} events`);
      }

    } catch (error) {
      console.error('Error flushing events:', error.message);
      // Re-buffer events on error (with limit)
      if (this.eventBuffer.length < 1000) {
        this.eventBuffer.unshift(...events);
      } else {
        console.warn(`Event buffer full, dropping ${events.length} events`);
      }
    }
  }

  /**
   * Graceful shutdown - flush remaining events
   */
  async shutdown() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    await this.flushEvents();
  }
}

module.exports = UATBAgent;
