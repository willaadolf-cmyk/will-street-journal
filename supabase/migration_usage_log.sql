-- Run this in Supabase SQL editor to add the usage_log table
-- (This is a MIGRATION for an existing database. The full schema.sql already includes it.)

CREATE TABLE usage_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at timestamptz DEFAULT now() NOT NULL,
  source text NOT NULL,           -- 'cron' | 'manual'
  model text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cache_creation_tokens integer NOT NULL DEFAULT 0,
  cache_read_tokens integer NOT NULL DEFAULT 0,
  web_search_count integer NOT NULL DEFAULT 0,
  cost_usd numeric(10, 6) NOT NULL DEFAULT 0,
  edition_date date,
  success boolean NOT NULL DEFAULT true,
  error_message text
);

CREATE INDEX idx_usage_log_created_at ON usage_log (created_at DESC);
ALTER TABLE usage_log DISABLE ROW LEVEL SECURITY;
