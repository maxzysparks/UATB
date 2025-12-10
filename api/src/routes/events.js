const express = require('express');
const router = express.Router();
const { getSupabase } = require('../config/supabase');
const { body, query, validationResult } = require('express-validator');

/**
 * POST /api/v1/events
 * Ingest events from agents (batch or single)
 */
router.post('/', 
  body('events').optional().isArray(),
  body('events.*.request_id').optional().isString(),
  body('events.*.org_id').optional().isUUID(),
  body('events.*.agent_id').optional().isString(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      
      // Handle both single event and batch
      let events = req.body.events || [req.body];
      
      // Validate and sanitize events
      const validEvents = [];
      const invalidEvents = [];

      events.forEach((event, index) => {
        // Check required fields
        if (!event.org_id || !event.agent_id) {
          invalidEvents.push({ index, reason: 'Missing org_id or agent_id' });
          return;
        }

        // Sanitize and validate event
        const sanitizedEvent = {
          request_id: event.request_id || null,
          org_id: event.org_id,
          agent_id: event.agent_id,
          vendor: event.vendor ? String(event.vendor).substring(0, 255) : null,
          url: event.url ? String(event.url).substring(0, 2048) : null,
          method: event.method ? String(event.method).toUpperCase().substring(0, 10) : null,
          status_code: event.status_code ? parseInt(event.status_code) : null,
          latency_ms: event.latency_ms ? parseInt(event.latency_ms) : null,
          policy_id: event.policy_id || null,
          decision: event.decision || 'monitor',
          attestation_payload: event.attestation_payload || null,
          attestation_signature: event.attestation_signature || null,
          error_message: event.error_message ? String(event.error_message).substring(0, 1000) : null,
          created_at: event.created_at || new Date().toISOString()
        };

        validEvents.push(sanitizedEvent);
      });

      if (validEvents.length === 0) {
        return res.status(400).json({ 
          error: 'No valid events to insert',
          invalid_events: invalidEvents
        });
      }

      // Insert events in batches (Supabase has limits)
      const batchSize = 1000;
      const insertedEvents = [];
      
      for (let i = 0; i < validEvents.length; i += batchSize) {
        const batch = validEvents.slice(i, i + batchSize);
        
        const { data, error } = await supabase
          .from('events')
          .insert(batch)
          .select();

        if (error) {
          console.error('Batch insert error:', error);
          throw error;
        }

        if (data) {
          insertedEvents.push(...data);
        }
      }

      res.status(201).json({
        message: 'Events ingested successfully',
        count: insertedEvents.length,
        invalid_count: invalidEvents.length,
        events: insertedEvents
      });

    } catch (error) {
      console.error('Event ingestion error:', error);
      next(error);
    }
  }
);

/**
 * GET /api/v1/events
 * Query events with filters
 */
router.get('/',
  query('org_id').optional().isUUID(),
  query('agent_id').optional().isString(),
  query('vendor').optional().isString(),
  query('decision').optional().isIn(['allow', 'deny', 'monitor']),
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  query('limit').optional().isInt({ min: 1, max: 1000 }),
  query('offset').optional().isInt({ min: 0 }),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const {
        org_id,
        agent_id,
        vendor,
        decision,
        from,
        to,
        limit = 100,
        offset = 0
      } = req.query;

      let query = supabase
        .from('events')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      // Apply filters
      if (org_id) query = query.eq('org_id', org_id);
      if (agent_id) query = query.eq('agent_id', agent_id);
      if (vendor) query = query.eq('vendor', vendor);
      if (decision) query = query.eq('decision', decision);
      if (from) query = query.gte('created_at', from);
      if (to) query = query.lte('created_at', to);

      const { data, error, count } = await query;

      if (error) {
        throw error;
      }

      res.json({
        events: data,
        total: count,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/events/:id
 * Get a single event by ID
 */
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Event not found' });
      }
      throw error;
    }

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/events/stats/summary
 * Get event statistics
 */
router.get('/stats/summary', 
  query('org_id').optional().isUUID(),
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, from, to } = req.query;

      // Build base query
      let query = supabase.from('events').select('decision, vendor, status_code', { count: 'exact' });
      
      if (org_id) query = query.eq('org_id', org_id);
      if (from) query = query.gte('created_at', from);
      if (to) query = query.lte('created_at', to);

      const { data, error, count } = await query;

      if (error) {
        console.error('Stats query error:', error);
        throw error;
      }

      // Calculate stats
      const stats = {
        total: count || 0,
        by_decision: {},
        by_vendor: {},
        by_status: {
          success: 0,
          client_error: 0,
          server_error: 0,
          other: 0
        },
        success_rate: 0
      };

      if (data && data.length > 0) {
        data.forEach(event => {
          // Count by decision
          const decision = event.decision || 'unknown';
          stats.by_decision[decision] = (stats.by_decision[decision] || 0) + 1;
          
          // Count by vendor
          if (event.vendor) {
            stats.by_vendor[event.vendor] = (stats.by_vendor[event.vendor] || 0) + 1;
          }

          // Count by status code category
          if (event.status_code) {
            if (event.status_code >= 200 && event.status_code < 300) {
              stats.by_status.success++;
            } else if (event.status_code >= 400 && event.status_code < 500) {
              stats.by_status.client_error++;
            } else if (event.status_code >= 500) {
              stats.by_status.server_error++;
            } else {
              stats.by_status.other++;
            }
          }
        });

        // Calculate success rate (2xx status codes)
        stats.success_rate = count > 0 ? ((stats.by_status.success / count) * 100).toFixed(2) : 0;
      }

      res.json(stats);

    } catch (error) {
      console.error('Stats error:', error);
      next(error);
    }
  }
);

module.exports = router;
