import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> }
) {
  const { date } = await params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'Invalid date format' }, { status: 400 });
  }

  const { data, error } = await getSupabase()
    .from('editions')
    .select('*')
    .eq('date', date)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'Edition not found' }, { status: 404 });
  }

  return NextResponse.json(data);
}
