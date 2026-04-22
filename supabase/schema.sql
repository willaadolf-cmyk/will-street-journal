-- Will Street Journal — Supabase Schema
-- Run this in the Supabase SQL editor to set up the database

CREATE TABLE editions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  date date UNIQUE NOT NULL,
  headline text NOT NULL,
  market jsonb NOT NULL DEFAULT '{"stories": []}',
  economy jsonb NOT NULL DEFAULT '{"stories": []}',
  culture jsonb NOT NULL DEFAULT '{"stories": []}',
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX idx_editions_date ON editions (date);

-- Disable RLS (personal app, no public access)
ALTER TABLE editions DISABLE ROW LEVEL SECURITY;

-- Usage log: every Claude API call from this app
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
