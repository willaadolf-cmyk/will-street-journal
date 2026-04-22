'use client';

import { useEffect, useMemo, useState } from 'react';

type TabId = 'today' | '7d' | 'monthly';

interface UsageEvent {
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

interface LocalUsage {
  range: { start: string; end: string; label: string };
  totals: {
    cost_usd: number;
    calls: number;
    success_calls: number;
    failure_calls: number;
    input_tokens: number;
    output_tokens: number;
    cache_creation_tokens: number;
    cache_read_tokens: number;
    web_search_count: number;
    total_tokens: number;
  };
  by_source: Record<string, { cost: number; calls: number }>;
  daily: Array<{ date: string; cost: number; calls: number }>;
  events: UsageEvent[];
}

interface AdminUsage {
  range: { starting_at: string; ending_at: string };
  note?: string;
  total_cost_usd: number;
  daily: Array<{ date: string; cost: number }>;
  by_description: Record<string, number>;
  by_model: Record<string, number>;
  by_workspace: Record<string, number>;
  by_cost_type: Record<string, number>;
  bucket_count: number;
  has_more?: boolean;
  raw: unknown;
  error?: string;
  hint?: string;
}

const fmtMoney = (n: number) =>
  n < 0.01
    ? `$${n.toFixed(4)}`
    : n < 1
      ? `$${n.toFixed(3)}`
      : `$${n.toFixed(2)}`;

const fmtTokens = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
};

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

// Find the UTC instant corresponding to midnight (America/New_York) for the
// ET-date of the provided reference. DST-safe via offset probing.
function etMidnightUTC(ref: Date): Date {
  const etDateStr = ref.toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });
  const [y, m, d] = etDateStr.split('-').map(Number);
  // ET is UTC-4 (EDT) or UTC-5 (EST). Try both and pick the one that lands
  // on 00:00 when rendered back in ET.
  for (const offsetHours of [4, 5]) {
    const guess = new Date(Date.UTC(y, m - 1, d, offsetHours, 0, 0));
    const rendered = guess.toLocaleString('en-US', {
      timeZone: 'America/New_York',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    });
    if (rendered.startsWith('00:00')) return guess;
  }
  // Fallback: naive UTC midnight
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
}

// Build the [start, end) window for each tab
function windowFor(tab: TabId, monthOffset: number): {
  start: Date;
  end: Date;
  label: string;
} {
  const now = new Date();
  if (tab === 'today') {
    const start = etMidnightUTC(now);
    const end = new Date();
    return { start, end, label: 'Today' };
  }
  if (tab === '7d') {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 7);
    return { start, end, label: 'Last 7 days' };
  }
  // Monthly: first day of target month → first day of next month (local clock)
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const start = new Date(target.getFullYear(), target.getMonth(), 1);
  const end = new Date(target.getFullYear(), target.getMonth() + 1, 1);
  const label = target.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  return { start, end, label };
}

export default function DevDashboard({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<TabId>('today');
  // 0 = current month, -1 = previous, etc.
  const [monthOffset, setMonthOffset] = useState(0);

  const [local, setLocal] = useState<LocalUsage | null>(null);
  const [admin, setAdmin] = useState<AdminUsage | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generateMsg, setGenerateMsg] = useState<string | null>(null);

  const [expandedStat, setExpandedStat] = useState<string | null>(null);
  const [showRawAdmin, setShowRawAdmin] = useState(false);

  const range = useMemo(
    () => windowFor(tab, tab === 'monthly' ? monthOffset : 0),
    [tab, monthOffset]
  );

  const load = async () => {
    setLoading(true);
    setLocalError(null);
    setAdminError(null);
    const qs = `start=${encodeURIComponent(range.start.toISOString())}&end=${encodeURIComponent(range.end.toISOString())}`;
    const [lr, ar] = await Promise.allSettled([
      fetch(`/api/usage?${qs}`).then((r) => r.json()),
      fetch(`/api/usage/admin?${qs}`).then((r) => r.json()),
    ]);
    if (lr.status === 'fulfilled' && !lr.value.error) {
      setLocal(lr.value);
    } else {
      setLocalError(
        lr.status === 'fulfilled' ? lr.value.error : 'Failed to load local usage'
      );
    }
    if (ar.status === 'fulfilled' && !ar.value.error) {
      setAdmin(ar.value);
    } else {
      setAdminError(
        ar.status === 'fulfilled'
          ? ar.value.hint ?? ar.value.error
          : 'Failed to load admin usage'
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, monthOffset]);

  const handleGenerate = async (override: boolean) => {
    if (
      !confirm(
        override
          ? 'Regenerate today\u2019s edition? This spends money.'
          : 'Generate today\u2019s edition now?'
      )
    )
      return;
    setGenerating(true);
    setGenerateMsg(null);
    try {
      const qs = override ? '?override=true' : '';
      const res = await fetch(`/api/generate${qs}`, { method: 'POST' });
      const data = await res.json();
      if (data._skipped) {
        setGenerateMsg('Already generated today. Use Override to force.');
      } else if (res.ok) {
        setGenerateMsg('Edition generated.');
        await load();
      } else {
        setGenerateMsg(`Error: ${data.error ?? 'Failed'}`);
      }
    } catch (e) {
      setGenerateMsg(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setGenerating(false);
    }
  };

  const localMax = Math.max(1e-6, ...(local?.daily.map((d) => d.cost) ?? [0]));
  const adminMax = Math.max(1e-6, ...(admin?.daily.map((d) => d.cost) ?? [0]));

  // Monthly navigation: disable forward past current month
  const canGoForward = tab === 'monthly' && monthOffset < 0;

  // Build "what happened" summary line
  const summaryLine = useMemo(() => {
    if (!local || local.events.length === 0) return null;
    const events = local.events;
    const manualCount = events.filter((e) => e.source === 'manual').length;
    const cronCount = events.filter((e) => e.source === 'cron').length;
    const failCount = events.filter((e) => !e.success).length;
    const parts: string[] = [];
    parts.push(
      `${events.length} generation${events.length === 1 ? '' : 's'} in ${range.label.toLowerCase()}`
    );
    if (cronCount) parts.push(`${cronCount} scheduled`);
    if (manualCount) parts.push(`${manualCount} manual`);
    if (failCount) parts.push(`${failCount} errored`);
    return parts.join(' · ');
  }, [local, range.label]);

  return (
    <div className="fixed inset-0 bg-cream z-40 overflow-y-auto">
      {/* Top bar */}
      <div className="sticky top-0 bg-cream border-b border-rule px-5 pt-safe z-10">
        <div className="border-t-[3px] border-ink" />
        <div className="py-3 flex items-center justify-between">
          <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted">
            Developer · Usage
          </p>
          <button
            onClick={onClose}
            className="font-body text-[11px] tracking-[0.15em] uppercase text-ink"
          >
            Close
          </button>
        </div>
      </div>

      <div className="px-5 pb-safe">
        {/* Tabs */}
        <div className="flex border-b border-rule-light mt-1">
          {([
            { id: 'today', label: 'Today' },
            { id: '7d', label: '7 Days' },
            { id: 'monthly', label: 'Monthly' },
          ] as Array<{ id: TabId; label: string }>).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setMonthOffset(0);
              }}
              className={`flex-1 py-3 font-body text-[11px] tracking-[0.2em] uppercase ${
                tab === t.id
                  ? 'text-ink font-semibold border-b-2 border-ink -mb-px'
                  : 'text-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Month navigation (only for monthly tab) */}
        {tab === 'monthly' && (
          <div className="flex items-center justify-between py-3 border-b border-rule-light">
            <button
              onClick={() => setMonthOffset((m) => m - 1)}
              className="font-body text-[12px] text-ink px-3 py-1"
              aria-label="Previous month"
            >
              ← Prev
            </button>
            <span className="font-headline text-[14px] font-semibold">
              {range.label}
            </span>
            <button
              onClick={() => canGoForward && setMonthOffset((m) => m + 1)}
              disabled={!canGoForward}
              className="font-body text-[12px] text-ink px-3 py-1 disabled:opacity-30"
              aria-label="Next month"
            >
              Next →
            </button>
          </div>
        )}

        {loading && (
          <p className="font-body text-[13px] text-muted py-6">Loading…</p>
        )}

        {/* Total spend */}
        {local && (
          <section className="py-6 border-b border-rule">
            <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted">
              This app’s spend · {range.label}
            </p>
            <p className="font-headline text-[44px] font-black leading-none mt-2">
              {fmtMoney(local.totals.cost_usd)}
            </p>
            <p className="font-body text-[11px] text-muted mt-2 leading-snug">
              Total cost logged from this app’s own generations in the selected
              range. Sourced from the local {local.events.length === 0 ? 'usage log (empty)' : 'usage log'}.
            </p>

            {/* Clickable stats */}
            <div className="grid grid-cols-3 gap-3 mt-5">
              <ClickableStat
                label="Attempts"
                value={local.totals.calls.toString()}
                isOpen={expandedStat === 'attempts'}
                onToggle={() =>
                  setExpandedStat(expandedStat === 'attempts' ? null : 'attempts')
                }
                explanation="Every time the app tried to generate an edition, whether it succeeded or not. Cron runs and manual triggers both count."
              />
              <ClickableStat
                label="Saved editions"
                value={local.totals.success_calls.toString()}
                isOpen={expandedStat === 'saved'}
                onToggle={() =>
                  setExpandedStat(expandedStat === 'saved' ? null : 'saved')
                }
                explanation="Attempts where Claude returned valid JSON and Supabase saved it successfully."
              />
              <ClickableStat
                label="Errored attempts"
                value={local.totals.failure_calls.toString()}
                isOpen={expandedStat === 'errored'}
                onToggle={() =>
                  setExpandedStat(expandedStat === 'errored' ? null : 'errored')
                }
                explanation="Attempts that failed — API errors, malformed output, or DB write errors. These still cost money because Claude bills for tokens on errors."
              />
            </div>
          </section>
        )}

        {/* What happened */}
        {local && (
          <section className="py-5 border-b border-rule-light">
            <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-3">
              What happened
            </p>
            {local.events.length === 0 ? (
              <p className="font-body text-[13px] text-muted">
                No generations in this range yet. The next scheduled run is 6:00 AM
                ET.
              </p>
            ) : (
              <>
                {summaryLine && (
                  <p className="font-body text-[12px] text-ink mb-4 leading-snug">
                    {summaryLine}. Total tokens:{' '}
                    <span className="font-semibold">
                      {fmtTokens(local.totals.total_tokens)}
                    </span>
                    .
                  </p>
                )}
                <div className="space-y-3">
                  {local.events.map((e) => {
                    const tokens =
                      e.input_tokens +
                      e.output_tokens +
                      e.cache_creation_tokens +
                      e.cache_read_tokens;
                    return (
                      <div
                        key={e.id}
                        className="border-b border-rule-light pb-3 last:border-b-0"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-body text-[12px] font-semibold">
                            {fmtTime(e.created_at)}
                          </span>
                          <span className="font-body text-[12px] font-semibold">
                            {fmtMoney(Number(e.cost_usd))}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span
                            className={`font-body text-[9px] tracking-[0.2em] uppercase px-1.5 py-0.5 ${
                              e.source === 'cron'
                                ? 'bg-ink text-cream'
                                : 'border border-rule text-ink'
                            }`}
                          >
                            {e.source}
                          </span>
                          {!e.success && (
                            <span className="font-body text-[9px] tracking-[0.2em] uppercase text-red-600">
                              Errored
                            </span>
                          )}
                          <span className="font-body text-[10px] text-muted">
                            {fmtTokens(tokens)} tokens · {e.web_search_count}{' '}
                            search{e.web_search_count === 1 ? '' : 'es'}
                          </span>
                        </div>
                        {e.error_message && (
                          <p className="font-body text-[11px] text-red-700 mt-1">
                            {e.error_message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {/* Daily chart */}
        {local && local.daily.length > 0 && (
          <section className="py-5 border-b border-rule-light">
            <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-3">
              Daily spend
            </p>
            <div className="flex items-end gap-1 h-24">
              {local.daily.map((d) => {
                const h = Math.max(2, (d.cost / localMax) * 96);
                return (
                  <div
                    key={d.date}
                    className="flex-1 bg-ink"
                    style={{ height: `${h}px` }}
                    title={`${d.date}: ${fmtMoney(d.cost)} (${d.calls} calls)`}
                  />
                );
              })}
            </div>
            <div className="flex justify-between mt-1">
              <span className="font-body text-[10px] text-muted">
                {local.daily[0]?.date}
              </span>
              <span className="font-body text-[10px] text-muted">
                {local.daily[local.daily.length - 1]?.date}
              </span>
            </div>
          </section>
        )}

        {/* Cost breakdown */}
        {local && local.totals.cost_usd > 0 && (
          <section className="py-5 border-b border-rule-light">
            <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-3">
              Where the money goes
            </p>
            <CostBreakdown totals={local.totals} />
          </section>
        )}

        {/* By source */}
        {local && Object.keys(local.by_source).length > 0 && (
          <section className="py-5 border-b border-rule-light">
            <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-3">
              By source
            </p>
            {Object.entries(local.by_source).map(([k, v]) => (
              <Row
                key={k}
                label={k}
                value={`${fmtMoney(v.cost)} · ${v.calls} call${v.calls === 1 ? '' : 's'}`}
              />
            ))}
          </section>
        )}

        {localError && (
          <section className="py-5 border-b border-rule-light">
            <p className="font-body text-[11px] text-red-700">
              Local usage error: {localError}
            </p>
          </section>
        )}

        {/* Admin API section */}
        <section className="py-5 border-b border-rule">
          <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-1">
            Anthropic Console (admin API)
          </p>
          <p className="font-body text-[11px] text-muted mb-3 leading-snug">
            Org-wide cost from Anthropic’s billing API, same range.
          </p>

          {admin && !adminError ? (
            <>
              <p className="font-headline text-[32px] font-black leading-none">
                {fmtMoney(admin.total_cost_usd)}
              </p>

              {admin.daily.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-end gap-1 h-20">
                    {admin.daily.map((d) => {
                      const h = Math.max(2, (d.cost / adminMax) * 80);
                      return (
                        <div
                          key={d.date}
                          className="flex-1 bg-accent"
                          style={{ height: `${h}px` }}
                          title={`${d.date}: ${fmtMoney(d.cost)}`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {Object.keys(admin.by_model).length > 0 && (
                <div className="mt-4">
                  <p className="font-body text-[10px] tracking-[0.2em] uppercase text-muted mb-2">
                    By model
                  </p>
                  {Object.entries(admin.by_model)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <Row key={k} label={k} value={fmtMoney(v)} />
                    ))}
                </div>
              )}

              {Object.keys(admin.by_description).length > 0 && (
                <div className="mt-4">
                  <p className="font-body text-[10px] tracking-[0.2em] uppercase text-muted mb-2">
                    By line item
                  </p>
                  {Object.entries(admin.by_description)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <Row key={k} label={k} value={fmtMoney(v)} />
                    ))}
                </div>
              )}

              {Object.keys(admin.by_workspace).length > 0 && (
                <div className="mt-4">
                  <p className="font-body text-[10px] tracking-[0.2em] uppercase text-muted mb-2">
                    By workspace
                  </p>
                  {Object.entries(admin.by_workspace)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <Row key={k} label={k === 'default' ? '(default workspace)' : k} value={fmtMoney(v)} />
                    ))}
                </div>
              )}

              {Object.keys(admin.by_cost_type).length > 0 && (
                <div className="mt-4">
                  <p className="font-body text-[10px] tracking-[0.2em] uppercase text-muted mb-2">
                    By cost type
                  </p>
                  {Object.entries(admin.by_cost_type)
                    .sort((a, b) => b[1] - a[1])
                    .map(([k, v]) => (
                      <Row key={k} label={k} value={fmtMoney(v)} />
                    ))}
                </div>
              )}

              {admin.note && (
                <p className="font-body text-[10px] text-muted mt-4 leading-snug italic">
                  {admin.note}
                </p>
              )}

              {/* Raw response for debugging */}
              <div className="mt-5 border-t border-rule-light pt-3">
                <button
                  onClick={() => setShowRawAdmin((s) => !s)}
                  className="font-body text-[10px] tracking-[0.2em] uppercase text-muted"
                >
                  {showRawAdmin ? '\u2212' : '+'} Raw response ({admin.bucket_count} buckets)
                </button>
                {showRawAdmin && (
                  <pre className="font-mono text-[9px] text-ink-light mt-2 bg-rule-light/40 p-2 overflow-x-auto max-h-96">
                    {JSON.stringify(admin.raw, null, 2)}
                  </pre>
                )}
              </div>
            </>
          ) : (
            <p className="font-body text-[12px] text-muted">
              {adminError ?? 'Loading…'}
            </p>
          )}
        </section>

        {/* Manual actions */}
        <section className="py-5">
          <p className="font-body text-[10px] tracking-[0.25em] uppercase text-muted mb-3">
            Actions
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => handleGenerate(false)}
              disabled={generating}
              className="font-body text-[12px] tracking-[0.15em] uppercase font-semibold py-2.5 border border-ink text-ink disabled:opacity-40"
            >
              {generating ? 'Working…' : 'Generate today (if missing)'}
            </button>
            <button
              onClick={() => handleGenerate(true)}
              disabled={generating}
              className="font-body text-[11px] tracking-[0.15em] uppercase py-2.5 border border-rule text-muted disabled:opacity-40"
            >
              Override · Regenerate today
            </button>
            {generateMsg && (
              <p className="font-body text-[11px] text-muted">{generateMsg}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function ClickableStat({
  label,
  value,
  isOpen,
  onToggle,
  explanation,
}: {
  label: string;
  value: string;
  isOpen: boolean;
  onToggle: () => void;
  explanation: string;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        className="text-left w-full active:opacity-60"
        aria-expanded={isOpen}
      >
        <p className="font-body text-[9px] tracking-[0.2em] uppercase text-muted flex items-center gap-1">
          {label}
          <span className="text-[8px]" aria-hidden>
            {isOpen ? '\u25bc' : '\u25b8'}
          </span>
        </p>
        <p className="font-headline text-[20px] font-semibold mt-0.5">{value}</p>
      </button>
      {isOpen && (
        <p className="font-body text-[10px] text-muted leading-snug mt-1.5">
          {explanation}
        </p>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between py-1.5 border-b border-rule-light last:border-b-0">
      <span className="font-body text-[12px] text-ink break-all pr-2">{label}</span>
      <span className="font-body text-[12px] font-semibold shrink-0">{value}</span>
    </div>
  );
}

function CostBreakdown({ totals }: { totals: LocalUsage['totals'] }) {
  const inputCost = (totals.input_tokens * 3) / 1_000_000;
  const outputCost = (totals.output_tokens * 15) / 1_000_000;
  const cacheCreateCost = (totals.cache_creation_tokens * 3.75) / 1_000_000;
  const cacheReadCost = (totals.cache_read_tokens * 0.3) / 1_000_000;
  const searchCost = totals.web_search_count * (10 / 1000);
  const total =
    inputCost + outputCost + cacheCreateCost + cacheReadCost + searchCost;

  const items = [
    { label: 'Output tokens', cost: outputCost, detail: fmtTokens(totals.output_tokens) },
    { label: 'Input tokens', cost: inputCost, detail: fmtTokens(totals.input_tokens) },
    { label: 'Web searches', cost: searchCost, detail: `${totals.web_search_count}` },
    {
      label: 'Cache writes',
      cost: cacheCreateCost,
      detail: fmtTokens(totals.cache_creation_tokens),
    },
    {
      label: 'Cache reads',
      cost: cacheReadCost,
      detail: fmtTokens(totals.cache_read_tokens),
    },
  ]
    .filter((i) => i.cost > 0)
    .sort((a, b) => b.cost - a.cost);

  return (
    <div className="space-y-2">
      {items.map((i) => {
        const pct = total > 0 ? (i.cost / total) * 100 : 0;
        return (
          <div key={i.label}>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-[12px] text-ink">{i.label}</span>
              <span className="font-body text-[12px] font-semibold">
                {fmtMoney(i.cost)}{' '}
                <span className="text-muted font-normal">({pct.toFixed(0)}%)</span>
              </span>
            </div>
            <div className="h-[3px] bg-rule-light mt-1">
              <div
                className="h-full bg-ink"
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>
            <p className="font-body text-[10px] text-muted mt-0.5">{i.detail}</p>
          </div>
        );
      })}
      {items.length === 0 && (
        <p className="font-body text-[12px] text-muted">No activity yet.</p>
      )}
    </div>
  );
}
