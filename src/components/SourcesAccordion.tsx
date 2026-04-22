'use client';

import { useState } from 'react';
import type { Edition, Story } from '@/lib/types';

/**
 * Expandable "Sources" section at the bottom of the main feed.
 * Lists every cited source across today's edition, grouped by story.
 */
export default function SourcesAccordion({ edition }: { edition: Edition }) {
  const [open, setOpen] = useState(false);

  const groups: Array<{ category: string; story: Story }> = [];
  for (const cat of ['market', 'economy', 'culture'] as const) {
    for (const story of edition[cat]?.stories ?? []) {
      if (story.sources && story.sources.length > 0) {
        groups.push({ category: cat, story });
      }
    }
  }

  if (groups.length === 0) return null;

  const totalSources = groups.reduce(
    (s, g) => s + (g.story.sources?.length ?? 0),
    0
  );

  return (
    <section className="border-t border-rule mt-6">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between py-4"
        aria-expanded={open}
      >
        <span className="font-body text-[10px] tracking-[0.25em] uppercase text-muted">
          Sources · {totalSources}
        </span>
        <svg
          className={`w-3.5 h-3.5 text-muted chevron ${open ? 'chevron-open' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
      <div className={`category-content ${open ? 'expanded' : ''}`}>
        <div>
          <div className="pb-6">
            {groups.map((g, i) => (
              <div
                key={`${g.category}-${i}`}
                className="py-3 border-t border-rule-light first:border-t-0"
              >
                <div className="flex items-baseline gap-2 mb-1.5">
                  <span className="font-body text-[9px] tracking-[0.2em] uppercase text-accent font-semibold">
                    {g.category}
                  </span>
                  <span className="font-body text-[12px] text-ink font-semibold flex-1 leading-snug">
                    {g.story.title}
                  </span>
                </div>
                <ul className="space-y-1 mt-1.5">
                  {g.story.sources?.map((src, j) => (
                    <li key={j} className="flex items-start gap-2">
                      <span
                        className="font-body text-[10px] text-muted mt-[3px]"
                        aria-hidden
                      >
                        ◆
                      </span>
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-body text-[12px] text-ink underline underline-offset-2 decoration-rule hover:decoration-ink break-all"
                      >
                        {src.title ?? src.domain ?? src.url}
                        {src.title && src.domain && (
                          <span className="text-muted no-underline ml-1">
                            · {src.domain}
                          </span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
