-- UATB Seed Data for Development/Testing
-- Run this after schema.sql to populate sample data

-- Insert sample organizations
INSERT INTO public.orgs (id, name, billing_info) VALUES
  ('550e8400-e29b-41d4-a716-446655440001', 'Acme Corp', '{"plan": "enterprise", "seats": 50}'::jsonb),
  ('550e8400-e29b-41d4-a716-446655440002', 'TechStart Inc', '{"plan": "pro", "seats": 10}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Insert sample users (you'll need to replace auth0_sub with real Auth0 user IDs)
INSERT INTO public.users (id, auth0_sub, org_id, email, role) VALUES
  ('650e8400-e29b-41d4-a716-446655440001', 'auth0|demo-admin-1', '550e8400-e29b-41d4-a716-446655440001', 'admin@acme.com', 'admin'),
  ('650e8400-e29b-41d4-a716-446655440002', 'auth0|demo-security-1', '550e8400-e29b-41d4-a716-446655440001', 'security@acme.com', 'security'),
  ('650e8400-e29b-41d4-a716-446655440003', 'auth0|demo-admin-2', '550e8400-e29b-41d4-a716-446655440002', 'admin@techstart.com', 'admin')
ON CONFLICT (auth0_sub) DO NOTHING;

-- Insert sample agents
INSERT INTO public.agents (agent_id, org_id, version, host, last_seen, config, status) VALUES
  ('agent-acme-prod-01', '550e8400-e29b-41d4-a716-446655440001', '0.1.0', 'prod-server-01.acme.com', now(), '{"mode": "enforce"}'::jsonb, 'active'),
  ('agent-acme-prod-02', '550e8400-e29b-41d4-a716-446655440001', '0.1.0', 'prod-server-02.acme.com', now(), '{"mode": "enforce"}'::jsonb, 'active'),
  ('agent-techstart-dev-01', '550e8400-e29b-41d4-a716-446655440002', '0.1.0', 'dev-server-01.techstart.com', now(), '{"mode": "monitor"}'::jsonb, 'active')
ON CONFLICT (agent_id) DO NOTHING;

-- Insert sample vendors
INSERT INTO public.vendors (domain, metadata, risk_level) VALUES
  ('api.stripe.com', '{"category": "payment", "description": "Payment processing"}'::jsonb, 'low'),
  ('api.twilio.com', '{"category": "communication", "description": "SMS and voice"}'::jsonb, 'low'),
  ('api.openai.com', '{"category": "ai", "description": "AI/ML services"}'::jsonb, 'medium'),
  ('analytics.example.com', '{"category": "analytics", "description": "Anonymous analytics"}'::jsonb, 'high'),
  ('api.unknown-vendor.com', '{"category": "unknown", "description": "Unverified vendor"}'::jsonb, 'critical')
ON CONFLICT (domain) DO NOTHING;

-- Insert sample policies
INSERT INTO public.policies (id, org_id, name, description, rego, active, created_by) VALUES
  (
    '750e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440001',
    'Block PII to Analytics',
    'Prevent sending PII fields to analytics vendors',
    'package uatb.policy

default allow = true

deny[msg] {
  input.vendor == "analytics.example.com"
  input.body_fields[_] == "ssn"
  msg = "PII (SSN) not allowed to analytics.example.com"
}

deny[msg] {
  input.vendor == "analytics.example.com"
  input.body_fields[_] == "credit_card"
  msg = "PII (credit card) not allowed to analytics.example.com"
}

allow = true {
  not deny[_]
}',
    true,
    '650e8400-e29b-41d4-a716-446655440001'
  ),
  (
    '750e8400-e29b-41d4-a716-446655440002',
    '550e8400-e29b-41d4-a716-446655440001',
    'Rate Limit External APIs',
    'Enforce rate limits on external API calls',
    'package uatb.policy

default allow = true

deny[msg] {
  input.rate_limit_exceeded == true
  msg = "Rate limit exceeded for this vendor"
}

allow = true {
  not deny[_]
}',
    true,
    '650e8400-e29b-41d4-a716-446655440001'
  ),
  (
    '750e8400-e29b-41d4-a716-446655440003',
    '550e8400-e29b-41d4-a716-446655440002',
    'Monitor Only',
    'Allow all requests but log for monitoring',
    'package uatb.policy

default allow = true',
    true,
    '650e8400-e29b-41d4-a716-446655440003'
  )
ON CONFLICT (id) DO NOTHING;

-- Insert policy snapshots
INSERT INTO public.policy_snapshots (policy_id, compiled_hash, rego) VALUES
  ('750e8400-e29b-41d4-a716-446655440001', 'sha256:abc123...', (SELECT rego FROM public.policies WHERE id = '750e8400-e29b-41d4-a716-446655440001')),
  ('750e8400-e29b-41d4-a716-446655440002', 'sha256:def456...', (SELECT rego FROM public.policies WHERE id = '750e8400-e29b-41d4-a716-446655440002')),
  ('750e8400-e29b-41d4-a716-446655440003', 'sha256:ghi789...', (SELECT rego FROM public.policies WHERE id = '750e8400-e29b-41d4-a716-446655440003'))
ON CONFLICT DO NOTHING;

-- Insert sample attestation keys
INSERT INTO public.attestation_keys (key_id, org_id, public_key, algorithm, status) VALUES
  ('key-acme-2025-01', '550e8400-e29b-41d4-a716-446655440001', 'ed25519:AAAAC3NzaC1lZDI1NTE5AAAAIExample...', 'Ed25519', 'active'),
  ('key-techstart-2025-01', '550e8400-e29b-41d4-a716-446655440002', 'ed25519:AAAAC3NzaC1lZDI1NTE5AAAAIExample...', 'Ed25519', 'active')
ON CONFLICT (key_id) DO NOTHING;

-- Insert sample events
INSERT INTO public.events (request_id, org_id, agent_id, vendor, url, method, status_code, latency_ms, policy_id, decision, attestation_payload, attestation_signature) VALUES
  (
    'req-001',
    '550e8400-e29b-41d4-a716-446655440001',
    'agent-acme-prod-01',
    'api.stripe.com',
    'https://api.stripe.com/v1/charges',
    'POST',
    200,
    145,
    '750e8400-e29b-41d4-a716-446655440001',
    'allow',
    '{"agent_id":"agent-acme-prod-01","org_id":"550e8400-e29b-41d4-a716-446655440001","request_id":"req-001"}'::jsonb,
    'signature-base64-encoded'
  ),
  (
    'req-002',
    '550e8400-e29b-41d4-a716-446655440001',
    'agent-acme-prod-01',
    'analytics.example.com',
    'https://analytics.example.com/track',
    'POST',
    403,
    23,
    '750e8400-e29b-41d4-a716-446655440001',
    'deny',
    '{"agent_id":"agent-acme-prod-01","org_id":"550e8400-e29b-41d4-a716-446655440001","request_id":"req-002"}'::jsonb,
    'signature-base64-encoded'
  ),
  (
    'req-003',
    '550e8400-e29b-41d4-a716-446655440001',
    'agent-acme-prod-02',
    'api.openai.com',
    'https://api.openai.com/v1/chat/completions',
    'POST',
    200,
    1250,
    '750e8400-e29b-41d4-a716-446655440001',
    'allow',
    '{"agent_id":"agent-acme-prod-02","org_id":"550e8400-e29b-41d4-a716-446655440001","request_id":"req-003"}'::jsonb,
    'signature-base64-encoded'
  ),
  (
    'req-004',
    '550e8400-e29b-41d4-a716-446655440002',
    'agent-techstart-dev-01',
    'api.twilio.com',
    'https://api.twilio.com/2010-04-01/Accounts/ACxxx/Messages.json',
    'POST',
    201,
    320,
    '750e8400-e29b-41d4-a716-446655440003',
    'monitor',
    '{"agent_id":"agent-techstart-dev-01","org_id":"550e8400-e29b-41d4-a716-446655440002","request_id":"req-004"}'::jsonb,
    'signature-base64-encoded'
  )
ON CONFLICT DO NOTHING;

-- Insert sample remediations
INSERT INTO public.remediations (org_id, type, params, status, created_by) VALUES
  (
    '550e8400-e29b-41d4-a716-446655440001',
    'block_vendor',
    '{"vendor": "api.unknown-vendor.com", "duration": 3600, "reason": "Unverified vendor detected"}'::jsonb,
    'active',
    '650e8400-e29b-41d4-a716-446655440001'
  ),
  (
    '550e8400-e29b-41d4-a716-446655440001',
    'rate_limit',
    '{"vendor": "api.openai.com", "limit": 100, "window": 60, "reason": "Cost control"}'::jsonb,
    'active',
    '650e8400-e29b-41d4-a716-446655440001'
  )
ON CONFLICT DO NOTHING;

-- Insert sample audit logs
INSERT INTO public.audit_logs (org_id, user_id, action, resource_type, resource_id, details) VALUES
  (
    '550e8400-e29b-41d4-a716-446655440001',
    '650e8400-e29b-41d4-a716-446655440001',
    'policy.created',
    'policy',
    '750e8400-e29b-41d4-a716-446655440001',
    '{"policy_name": "Block PII to Analytics"}'::jsonb
  ),
  (
    '550e8400-e29b-41d4-a716-446655440001',
    '650e8400-e29b-41d4-a716-446655440001',
    'remediation.created',
    'remediation',
    null,
    '{"type": "block_vendor", "vendor": "api.unknown-vendor.com"}'::jsonb
  ),
  (
    '550e8400-e29b-41d4-a716-446655440002',
    '650e8400-e29b-41d4-a716-446655440003',
    'agent.registered',
    'agent',
    'agent-techstart-dev-01',
    '{"host": "dev-server-01.techstart.com"}'::jsonb
  )
ON CONFLICT DO NOTHING;
