import { NextResponse } from 'next/server';

export const maxDuration = 30;

// Proxy to the Anthropic Admin API cost_report endpoint.
// Requires an admin key in env: ANTHROPIC_ADMIN_KEY.
//
// IMPORTANT: The cost_report endpoint returns `amount` in LOWEST CURRENCY
// UNITS (cents for USD). "347.00" USD = $3.47. We divide by 100 here so the
// rest of the app can treat costs as dollars.
//
// Bucket width is "1d" and the API snaps buckets to UTC-day boundaries. We
// align our starting_at/ending_at to UTC-day boundaries too so we don't drop
// partial days at the edges.

function floorUtcDay(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0)
  );
}

function ceilUtcDay(d: Date): Date {
  const floored = floorUtcDay(d);
  if (floored.getTime() === d.getTime()) return floored;
  floored.setUTCDate(floored.getUTCDate() + 1);
  return floored;
}

// Resolve window: ?start=ISO&end=ISO or ?days=N (default 30). Returns
// UTC-day-aligned [starting_at, ending_at) in RFC 3339.
function resolveWindow(url: URL): {
  starting_at: string;
  ending_at: string;
} {
  const startStr = url.searchParams.get('start');
  const endStr = url.searchParams.get('end');
  if (startStr && endStr) {
    const start = floorUtcDay(new Date(startStr));
    const end = ceilUtcDay(new Date(endStr));
    return {
      starting_at: start.toISOString().slice(0, 19) + 'Z',
      ending_at: end.toISOString().slice(0, 19) + 'Z',
    };
  }
  const days = Math.max(1, Math.min(90, Number(url.searchParams.get('days') ?? 30)));
  const now = new Date();
  const ending = ceilUtcDay(now);
  const starting = new Date(ending);
  starting.setUTCDate(starting.getUTCDate() - days);
  return {
    starting_at: starting.toISOString().slice(0, 19) + 'Z',
    ending_at: ending.toISOString().slice(0, 19) + 'Z',
  };
}

// Convert cents-string to USD number
function centsToUsd(amount: string | number | undefined): number {
  const n =
    typeof amount === 'string' ? parseFloat(amount) : Number(amount ?? 0);
  if (!Number.isFinite(n)) return 0;
  return n / 100;
}

export async function GET(request: Request) {
  const adminKey = process.env.ANTHROPIC_ADMIN_KEY;
  if (!adminKey) {
    return NextResponse.json(
      {
        error: 'ANTHROPIC_ADMIN_KEY not set',
        hint: 'Create an Admin Key at console.anthropic.com → Settings → Admin Keys and add ANTHROPIC_ADMIN_KEY to env.',
      },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const { starting_at, ending_at } = resolveWindow(url);

  // Build query. URLSearchParams supports duplicate keys for array params
  // (group_by[]=...). The endpoint accepts `workspace_id` and `description`.
  const params = new URLSearchParams();
  params.set('starting_at', starting_at);
  params.set('ending_at', ending_at);
  params.set('bucket_width', '1d');
  params.append('group_by[]', 'description');
  params.append('group_by[]', 'workspace_id');
  params.set('limit', '31');

  try {
    const res = await fetch(
      `https://api.anthropic.com/v1/organizations/cost_report?${params.toString()}`,
      {
        headers: {
          'x-api-key': adminKey,
          'anthropic-version': '2023-06-01',
        },
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      const body = await res.text();
      return NextResponse.json(
        { error: 'Admin API error', status: res.status, body },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      data?: Array<{
        starting_at: string;
        ending_at: string;
        results?: Array<{
          amount?: string | number;
          currency?: string;
          cost_type?: string;
          description?: string;
          context_window?: string;
          model?: string;
          service_tier?: string;
          token_type?: string;
          workspace_id?: string | null;
        }>;
      }>;
      has_more?: boolean;
      next_page?: string;
    };

    const buckets = data.data ?? [];
    let total = 0;
    const daily: Array<{ date: string; cost: number }> = [];
    const byDescription: Record<string, number> = {};
    const byModel: Record<string, number> = {};
    const byWorkspace: Record<string, number> = {};
    const byCostType: Record<string, number> = {};

    for (const b of buckets) {
      let bucketTotal = 0;
      for (const r of b.results ?? []) {
        const usd = centsToUsd(r.amount);
        if (usd === 0) continue;
        bucketTotal += usd;

        // Friendly description: prefer `description`, fall back to cost_type.
        const desc = r.description ?? r.cost_type ?? 'other';
        byDescription[desc] = (byDescription[desc] ?? 0) + usd;

        if (r.model) byModel[r.model] = (byModel[r.model] ?? 0) + usd;

        const ws = r.workspace_id ?? '(default workspace)';
        byWorkspace[ws] = (byWorkspace[ws] ?? 0) + usd;

        const ct = r.cost_type ?? 'other';
        byCostType[ct] = (byCostType[ct] ?? 0) + usd;
      }
      total += bucketTotal;
      daily.push({
        date: b.starting_at.slice(0, 10),
        cost: bucketTotal,
      });
    }

    return NextResponse.json({
      range: { starting_at, ending_at },
      note:
        'Amounts converted from cents to USD per Anthropic Admin API spec. Bucket width is 1d aligned to UTC day boundaries.',
      total_cost_usd: total,
      daily,
      by_description: byDescription,
      by_model: byModel,
      by_workspace: byWorkspace,
      by_cost_type: byCostType,
      bucket_count: buckets.length,
      has_more: data.has_more ?? false,
      raw: data,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
