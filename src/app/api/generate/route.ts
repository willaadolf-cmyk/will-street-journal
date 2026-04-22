import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { generateDailyEdition } from '@/lib/claude';
import { logUsage, logFailure } from '@/lib/usage';

export const maxDuration = 60;

export async function POST(request: Request) {
  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });

  // Parse override flag: ?override=true bypasses the already-exists guard
  const url = new URL(request.url);
  const override = url.searchParams.get('override') === 'true';

  try {
    // Guard: if today's edition already exists, refuse unless override=true
    if (!override) {
      const { data: existing } = await getSupabase()
        .from('editions')
        .select('id, date, headline, market, economy, culture, created_at')
        .eq('date', today)
        .maybeSingle();

      if (existing) {
        console.log('[generate] Edition already exists for', today, '— skipping');
        return NextResponse.json(
          {
            ...existing,
            _skipped: true,
            _message:
              'Edition already exists for today. Pass ?override=true to regenerate.',
          },
          { status: 200 }
        );
      }
    }

    console.log('[generate] Starting generation for', today, override ? '(override)' : '');
    const { edition, usage } = await generateDailyEdition();
    console.log('[generate] Claude returned headline:', edition.headline);
    console.log('[generate] Cost:', `$${usage.cost_usd.toFixed(4)}`);

    const { data, error } = await getSupabase()
      .from('editions')
      .upsert(
        {
          date: today,
          headline: edition.headline,
          market: edition.market,
          economy: edition.economy,
          culture: edition.culture,
        },
        { onConflict: 'date' }
      )
      .select()
      .single();

    if (error) {
      console.error('[generate] Supabase error:', JSON.stringify(error));
      await logUsage({
        source: 'manual',
        usage,
        edition_date: today,
        success: false,
        error_message: `Supabase: ${error.message}`,
      });
      return NextResponse.json(
        { error: 'Failed to save edition', details: error.message },
        { status: 500 }
      );
    }

    await logUsage({
      source: 'manual',
      usage,
      edition_date: today,
      success: true,
    });

    console.log('[generate] Saved to Supabase, id:', data?.id);
    return NextResponse.json(data);
  } catch (e) {
    console.error('Generation error:', e);
    const message = e instanceof Error ? e.message : String(e);
    await logFailure({
      source: 'manual',
      edition_date: today,
      error_message: message,
    });
    return NextResponse.json(
      { error: 'Failed to generate edition' },
      { status: 500 }
    );
  }
}
