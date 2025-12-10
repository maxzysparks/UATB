const express = require('express');
const router = express.Router();
const { getSupabase } = require('../config/supabase');
const { body, query, validationResult } = require('express-validator');

/**
 * GET /api/v1/policies
 * List policies with optional filters
 */
router.get('/',
  query('org_id').optional().isUUID(),
  query('active').optional().isBoolean(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, active } = req.query;

      let query = supabase
        .from('policies')
        .select('*')
        .order('created_at', { ascending: false });

      if (org_id) query = query.eq('org_id', org_id);
      if (active !== undefined) query = query.eq('active', active === 'true');

      const { data, error } = await query;

      if (error) throw error;

      res.json({ policies: data });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/policies
 * Create a new policy
 */
router.post('/',
  body('org_id').isUUID(),
  body('name').isString().notEmpty(),
  body('rego').isString().notEmpty(),
  body('description').optional().isString(),
  body('active').optional().isBoolean(),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { org_id, name, description, rego, active } = req.body;

      // Insert policy
      const { data: policy, error: policyError } = await supabase
        .from('policies')
        .insert({
          org_id,
          name,
          description,
          rego,
          active: active !== undefined ? active : true
        })
        .select()
        .single();

      if (policyError) throw policyError;

      // Create policy snapshot
      const { data: snapshot, error: snapshotError } = await supabase
        .from('policy_snapshots')
        .insert({
          policy_id: policy.id,
          rego,
          compiled_hash: `sha256:${require('crypto').createHash('sha256').update(rego).digest('hex')}`
        })
        .select()
        .single();

      if (snapshotError) throw snapshotError;

      res.status(201).json({
        policy,
        snapshot
      });

    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/policies/:id
 * Get a single policy
 */
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { data, error } = await supabase
      .from('policies')
      .select('*, policy_snapshots(*)')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Policy not found' });
      }
      throw error;
    }

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/policies/:id
 * Update a policy
 */
router.put('/:id',
  body('name').optional().isString(),
  body('description').optional().isString(),
  body('rego').optional().isString(),
  body('active').optional().isBoolean(),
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
        .from('policies')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return res.status(404).json({ error: 'Policy not found' });
        }
        throw error;
      }

      // If rego was updated, create new snapshot
      if (updates.rego) {
        await supabase
          .from('policy_snapshots')
          .insert({
            policy_id: id,
            rego: updates.rego,
            compiled_hash: `sha256:${require('crypto').createHash('sha256').update(updates.rego).digest('hex')}`
          });
      }

      res.json(data);

    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/v1/policies/:id
 * Delete a policy
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { error } = await supabase
      .from('policies')
      .delete()
      .eq('id', id);

    if (error) throw error;

    res.json({ message: 'Policy deleted successfully' });

  } catch (error) {
    next(error);
  }
});

module.exports = router;
