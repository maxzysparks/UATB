const express = require('express');
const router = express.Router();
const { getSupabase } = require('../config/supabase');
const { body, validationResult } = require('express-validator');

/**
 * GET /api/v1/vendors
 * List all vendors
 */
router.get('/', async (req, res, next) => {
  try {
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from('vendors')
      .select('*')
      .order('domain');

    if (error) throw error;

    res.json({ vendors: data });

  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/vendors
 * Add a new vendor
 */
router.post('/',
  body('domain').isString().notEmpty(),
  body('metadata').optional().isObject(),
  body('risk_level').optional().isIn(['low', 'medium', 'high', 'critical', 'unknown']),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const supabase = getSupabase();
      const { domain, metadata, risk_level } = req.body;

      const { data, error } = await supabase
        .from('vendors')
        .insert({
          domain,
          metadata,
          risk_level: risk_level || 'unknown'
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
 * GET /api/v1/vendors/:id
 * Get vendor details
 */
router.get('/:id', async (req, res, next) => {
  try {
    const supabase = getSupabase();
    const { id } = req.params;

    const { data, error } = await supabase
      .from('vendors')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return res.status(404).json({ error: 'Vendor not found' });
      }
      throw error;
    }

    res.json(data);

  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/vendors/:id
 * Update vendor
 */
router.put('/:id',
  body('metadata').optional().isObject(),
  body('risk_level').optional().isIn(['low', 'medium', 'high', 'critical', 'unknown']),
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
        .from('vendors')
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

module.exports = router;
