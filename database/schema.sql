-- UATB Database Schema for Supabase (Postgres)
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Organizations table
CREATE TABLE IF NOT EXISTS public.orgs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  billing_info jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Users table (maps Auth0 sub to user)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth0_sub text UNIQUE NOT NULL,
  org_id uuid REFERENCES public.orgs(id) ON DELETE SET NULL,
  email text,
  role text CHECK (role IN ('admin', 'security', 'devops', 'auditor')),
  meta jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_users_auth0_sub ON public.users(auth0_sub);
CREATE INDEX idx_users_org_id ON public.users(org_id);

-- Agents table (installed sidecars/SDKs)
CREATE TABLE IF NOT EXISTS public.agents (
  agent_id text PRIMARY KEY,
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  version text,
  host text,
  last_seen timestamptz,
  config jsonb,
  status text DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_agents_org_id ON public.agents(org_id);
CREATE INDEX idx_agents_last_seen ON public.agents(last_seen DESC);

-- Vendors table (external APIs)
CREATE TABLE IF NOT EXISTS public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain text UNIQUE NOT NULL,
  metadata jsonb,
  risk_level text DEFAULT 'unknown' CHECK (risk_level IN ('low', 'medium', 'high', 'critical', 'unknown')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_vendors_domain ON public.vendors(domain);
CREATE INDEX idx_vendors_risk_level ON public.vendors(risk_level);

-- Policies table
CREATE TABLE IF NOT EXISTS public.policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  rego text NOT NULL,
  active boolean DEFAULT true,
  created_by uuid REFERENCES public.users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_policies_org_id ON public.policies(org_id);
CREATE INDEX idx_policies_active ON public.policies(active);

-- Policy snapshots table
CREATE TABLE IF NOT EXISTS public.policy_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid REFERENCES public.policies(id) ON DELETE CASCADE,
  compiled_hash text,
  rego text NOT NULL,
  signature text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_policy_snapshots_policy_id ON public.policy_snapshots(policy_id);
CREATE INDEX idx_policy_snapshots_created_at ON public.policy_snapshots(created_at DESC);

-- Attestation keys table (public keys published)
CREATE TABLE IF NOT EXISTS public.attestation_keys (
  key_id text PRIMARY KEY,
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  public_key text NOT NULL,
  algorithm text DEFAULT 'Ed25519',
  status text DEFAULT 'active' CHECK (status IN ('active', 'rotated', 'revoked')),
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz
);

CREATE INDEX idx_attestation_keys_org_id ON public.attestation_keys(org_id);
CREATE INDEX idx_attestation_keys_status ON public.attestation_keys(status);

-- Events table (API call events)
CREATE TABLE IF NOT EXISTS public.events (
  id bigserial PRIMARY KEY,
  event_date date DEFAULT (now()::date),
  request_id text,
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  agent_id text,
  vendor text,
  url text,
  method text,
  status_code int,
  latency_ms int,
  policy_id uuid REFERENCES public.policies(id) ON DELETE SET NULL,
  decision text CHECK (decision IN ('allow', 'deny', 'monitor')),
  attestation_payload jsonb,
  attestation_signature text,
  error_message text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_events_org_id_created_at ON public.events(org_id, created_at DESC);
CREATE INDEX idx_events_vendor ON public.events(vendor);
CREATE INDEX idx_events_decision ON public.events(decision);
CREATE INDEX idx_events_event_date ON public.events(event_date);
CREATE INDEX idx_events_request_id ON public.events(request_id);

-- Remediations table
CREATE TABLE IF NOT EXISTS public.remediations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  type text CHECK (type IN ('block_vendor', 'rate_limit', 'alert', 'quarantine')),
  params jsonb,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'failed')),
  created_by uuid REFERENCES public.users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  expires_at timestamptz
);

CREATE INDEX idx_remediations_org_id ON public.remediations(org_id);
CREATE INDEX idx_remediations_status ON public.remediations(status);
CREATE INDEX idx_remediations_type ON public.remediations(type);

-- Audit log table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id bigserial PRIMARY KEY,
  org_id uuid REFERENCES public.orgs(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text,
  resource_id text,
  details jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_audit_logs_org_id_created_at ON public.audit_logs(org_id, created_at DESC);
CREATE INDEX idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_orgs_updated_at BEFORE UPDATE ON public.orgs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_agents_updated_at BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_vendors_updated_at BEFORE UPDATE ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_policies_updated_at BEFORE UPDATE ON public.policies
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_remediations_updated_at BEFORE UPDATE ON public.remediations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security (RLS)
ALTER TABLE public.orgs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attestation_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remediations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies (permissive for MVP - tighten in production)
-- Service role bypasses RLS, so these are for anon/authenticated roles

-- Allow users to read their own org data
CREATE POLICY "Users can view their org" ON public.orgs
  FOR SELECT USING (
    id IN (SELECT org_id FROM public.users WHERE auth0_sub = auth.jwt()->>'sub')
  );

CREATE POLICY "Users can view their org users" ON public.users
  FOR SELECT USING (
    org_id IN (SELECT org_id FROM public.users WHERE auth0_sub = auth.jwt()->>'sub')
  );

CREATE POLICY "Users can view their org agents" ON public.agents
  FOR SELECT USING (
    org_id IN (SELECT org_id FROM public.users WHERE auth0_sub = auth.jwt()->>'sub')
  );

CREATE POLICY "Users can view vendors" ON public.vendors
  FOR SELECT USING (true);

CREATE POLICY "Users can view their org policies" ON public.policies
  FOR SELECT USING (
    org_id IN (SELECT org_id FROM public.users WHERE auth0_sub = auth.jwt()->>'sub')
  );

CREATE POLICY "Users can view their org events" ON public.events
  FOR SELECT USING (
    org_id IN (SELECT org_id FROM public.users WHERE auth0_sub = auth.jwt()->>'sub')
  );

-- Comments for documentation
COMMENT ON TABLE public.orgs IS 'Organizations/tenants in the system';
COMMENT ON TABLE public.users IS 'Users mapped from Auth0 identity';
COMMENT ON TABLE public.agents IS 'Deployed agents/sidecars/SDKs';
COMMENT ON TABLE public.vendors IS 'External API vendors being monitored';
COMMENT ON TABLE public.policies IS 'OPA policies for enforcement';
COMMENT ON TABLE public.policy_snapshots IS 'Immutable policy versions';
COMMENT ON TABLE public.attestation_keys IS 'Public keys for attestation verification';
COMMENT ON TABLE public.events IS 'API call events and attestations';
COMMENT ON TABLE public.remediations IS 'Remediation actions and their status';
COMMENT ON TABLE public.audit_logs IS 'Audit trail of all system actions';
