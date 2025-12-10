const express = require('express');
const router = express.Router();
const { getSupabase } = require('../config/supabase');
const { body, query, validationResult } = require('express-validator');

/**
 * GET /api/v1/remediations
 * List remediations
 */
router.get('/',
  query('org_id').optional().isUUID(),
  query('status').optional().isIn(['pending', 'active', 'completed', 'failed']),
  query('type').optional().isIn(['block_vendor', 'rate_limit', 'alert', 'quarantine']),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, status, type } = req.query;

      let query = supabase
        .from('remediations')
        .select('*')
        .order('created_at', { ascending: false });

      if (org_id) query = query.eq('org_id', org_id);
      if (status) query = query.eq('status', status);
      if (type) query = query.eq('type', type);

      const { data, error } = await query;

      if (error) throw error;

      res.json({ remediations: data });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/remediations
 * Create a new remediation action
 */
router.post('/',
  body('org_id').isUUID(),
  body('type').isIn(['block_vendor', 'rate_limit', 'alert', 'quarantine']),
  body('params').isObject(),
  body('expires_at').optional().isISO8601(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, type, params, expires_at } = req.body;

      const { data, error } = await supabase
        .from('remediations')
        .insert({
          org_id,
          type,
          params,
          status: 'pending',
          expires_at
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
 * GET /api/v1/remediations/:id
 * Get remediation details
 */
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { data, error } = await supabase
      .from('remediations')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Remediation not found' });
      }
      throw error;
    }

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/remediations/:id
 * Update remediation status
 */
router.put('/:id',
  body('status').optional().isIn(['pending', 'active', 'completed', 'failed']),
  body('params').optional().isObject(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { id } = req.params;
      const updates = req.body;

      const { data, error } = await supabase
        .from('remediations')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      res.json(data);

    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/v1/remediations/:id
 * Delete a remediation
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { error } = await supabase
      .from('remediations')
      .delete()
      .eq('id', id);

    if (error) throw error;

    res.json({ message: 'Remediation deleted successfully' });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
