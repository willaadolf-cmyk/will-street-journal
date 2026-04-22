import { getSupabase } from '@/lib/supabase';
import type { UsageInfo } from '@/lib/claude';

export async function logUsage(params: {
  source: 'cron' | 'manual';
  usage: UsageInfo;
  edition_date: string | null;
  success: boolean;
  error_message?: string | null;
}): Promise<void> {
  try {
    await getSupabase().from('usage_log').insert({
      source: params.source,
      model: params.usage.model,
      input_tokens: params.usage.input_tokens,
      output_tokens: params.usage.output_tokens,
      cache_creation_tokens: params.usage.cache_creation_tokens,
      cache_read_tokens: params.usage.cache_read_tokens,
      web_search_count: params.usage.web_search_count,
      cost_usd: params.usage.cost_usd,
      edition_date: params.edition_date,
      success: params.success,
      error_message: params.error_message ?? null,
    });
  } catch (e) {
    // Never let logging break the request
    console.error('[usage] Failed to log usage:', e);
  }
}

export async function logFailure(params: {
  source: 'cron' | 'manual';
  edition_date: string | null;
  error_message: string;
}): Promise<void> {
  try {
    await getSupabase().from('usage_log').insert({
      source: params.source,
      model: 'claude-sonnet-4-20250514',
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_tokens: 0,
      cache_read_tokens: 0,
      web_search_count: 0,
      cost_usd: 0,
      edition_date: params.edition_date,
      success: false,
      error_message: params.error_message,
    });
  } catch (e) {
    console.error('[usage] Failed to log failure:', e);
  }
}
