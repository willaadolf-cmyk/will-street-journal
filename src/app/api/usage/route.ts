import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export const maxDuration = 30;

interface UsageRow {
  id: string;
  created_at: string;
  source: 'cron' | 'manual';
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_creation_tokens: number;
  cache_read_tokens: number;
  web_search_count: number;
  cost_usd: number;
  edition_date: string | null;
  success: boolean;
  error_message: string | null;
}

// Resolve the time window from query params.
// Supports: ?start=ISO&end=ISO, or ?days=N (default 30).
function resolveWindow(url: URL): { start: Date; end: Date; label: string } {
  const startStr = url.searchParams.get('start');
  const endStr = url.searchParams.get('end');
  if (startStr && endStr) {
    return {
      start: new Date(startStr),
      end: new Date(endStr),
      label: `${startStr}..${endStr}`,
    };
  }
  const days = Math.max(1, Math.min(365, Number(url.searchParams.get('days') ?? 30)));
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);
  return { start, end, label: `${days}d` };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const { start, end, label } = resolveWindow(url);

  const { data, error } = await getSupabase()
    .from('usage_log')
    .select('*')
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString())
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[usage] Supabase error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = (data ?? []) as UsageRow[];

  // Aggregates
  const totalCost = rows.reduce((s, r) => s + Number(r.cost_usd), 0);
  const totalCalls = rows.length;
  const successCalls = rows.filter((r) => r.success).length;
  const failureCalls = totalCalls - successCalls;
  const totalInput = rows.reduce((s, r) => s + r.input_tokens, 0);
  const totalOutput = rows.reduce((s, r) => s + r.output_tokens, 0);
  const totalCacheCreate = rows.reduce((s, r) => s + r.cache_creation_tokens, 0);
  const totalCacheRead = rows.reduce((s, r) => s + r.cache_read_tokens, 0);
  const totalSearches = rows.reduce((s, r) => s + r.web_search_count, 0);

  // Cost breakdown by source
  const bySource: Record<string, { cost: number; calls: number }> = {};
  for (const r of rows) {
    const k = r.source;
    if (!bySource[k]) bySource[k] = { cost: 0, calls: 0 };
    bySource[k].cost += Number(r.cost_usd);
    bySource[k].calls += 1;
  }

  // Daily cost series (convert UTC created_at to ET date)
  const byDay: Record<string, { cost: number; calls: number }> = {};
  for (const r of rows) {
    const etDate = new Date(r.created_at).toLocaleDateString('en-CA', {
      timeZone: 'America/New_York',
    });
    if (!byDay[etDate]) byDay[etDate] = { cost: 0, calls: 0 };
    byDay[etDate].cost += Number(r.cost_usd);
    byDay[etDate].calls += 1;
  }
  const daily = Object.entries(byDay)
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return NextResponse.json({
    range: {
      start: start.toISOString(),
      end: end.toISOString(),
      label,
    },
    totals: {
      cost_usd: totalCost,
      calls: totalCalls,
      success_calls: successCalls,
      failure_calls: failureCalls,
      input_tokens: totalInput,
      output_tokens: totalOutput,
      cache_creation_tokens: totalCacheCreate,
      cache_read_tokens: totalCacheRead,
      web_search_count: totalSearches,
      total_tokens:
        totalInput + totalOutput + totalCacheCreate + totalCacheRead,
    },
    by_source: bySource,
    daily,
    // Full event list, newest first (monthly views can be larger)
    events: rows,
  });
}
