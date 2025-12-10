const express = require('express');
const router = express.Router();
const { getSupabase } = require('../config/supabase');
const { body, query, validationResult } = require('express-validator');

/**
 * GET /api/v1/agents
 * List agents
 */
router.get('/',
  query('org_id').optional().isUUID(),
  query('status').optional().isIn(['active', 'inactive', 'suspended']),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, status } = req.query;

      let query = supabase
        .from('agents')
        .select('*')
        .order('last_seen', { ascending: false });

      if (org_id) query = query.eq('org_id', org_id);
      if (status) query = query.eq('status', status);

      const { data, error } = await query;

      if (error) throw error;

      res.json({ agents: data });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/agents
 * Register a new agent
 */
router.post('/',
  body('agent_id').isString().notEmpty(),
  body('org_id').isUUID(),
  body('version').optional().isString(),
  body('host').optional().isString(),
  body('config').optional().isObject(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { agent_id, org_id, version, host, config } = req.body;

      const { data, error } = await supabase
        .from('agents')
        .upsert({
          agent_id,
          org_id,
          version,
          host,
          config,
          last_seen: new Date().toISOString(),
          status: 'active'
        })
        .select()
        .single();

      if (error) throw error;

      res.status(201).json(data);

    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/agents/:agent_id
 * Get agent details
 */
router.get('/:agent_id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { agent_id } = req.params;

    const { data, error } = await supabase
      .from('agents')
      .select('*')
      .eq('agent_id', agent_id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Agent not found' });
      }
      throw error;
    }

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/agents/:agent_id/heartbeat
 * Update agent last_seen timestamp
 */
router.put('/:agent_id/heartbeat', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { agent_id } = req.params;

    const { data, error } = await supabase
      .from('agents')
      .update({ last_seen: new Date().toISOString() })
      .eq('agent_id', agent_id)
      .select()
      .single();

    if (error) throw error;

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/agents/:agent_id
 * Delete an agent
 */
router.delete('/:agent_id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { agent_id } = req.params;

    const { error } = await supabase
      .from('agents')
      .delete()
      .eq('agent_id', agent_id);

    if (error) throw error;

    res.json({ message: 'Agent deleted successfully' });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
