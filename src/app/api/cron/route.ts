import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { generateDailyEdition } from '@/lib/claude';
import { logUsage, logFailure } from '@/lib/usage';

export const maxDuration = 60;

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });

  try {
    // Guard: if today's edition already exists, skip. Cron should never
    // double-spend on regeneration.
    const { data: existing } = await getSupabase()
      .from('editions')
      .select('id')
      .eq('date', today)
      .maybeSingle();

    if (existing) {
      console.log('[cron] Edition already exists for', today, '— skipping');
      return NextResponse.json({ success: true, date: today, skipped: true });
    }

    const { edition, usage } = await generateDailyEdition();

    const { error } = await getSupabase()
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
      );

    if (error) {
      console.error('Supabase error:', error);
      await logUsage({
        source: 'cron',
        usage,
        edition_date: today,
        success: false,
        error_message: `Supabase: ${error.message}`,
      });
      return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
    }

    await logUsage({
      source: 'cron',
      usage,
      edition_date: today,
      success: true,
    });

    return NextResponse.json({ success: true, date: today, cost_usd: usage.cost_usd });
  } catch (e) {
    console.error('Cron generation error:', e);
    const message = e instanceof Error ? e.message : String(e);
    await logFailure({
      source: 'cron',
      edition_date: today,
      error_message: message,
    });
    return NextResponse.json(
      { error: 'Failed to generate' },
      { status: 500 }
    );
  }
}
