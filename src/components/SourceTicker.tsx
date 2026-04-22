'use client';

import { useState } from 'react';
import type { Source } from '@/lib/types';

/**
 * Thin right-to-left scrolling ticker of source citations.
 * - Tap an individual source → opens the link in a new tab
 * - Tap the empty background → toggles pause/resume
 */
export default function SourceTicker({ sources }: { sources: Source[] }) {
  const [paused, setPaused] = useState(false);

  if (!sources || sources.length === 0) return null;

  // Duplicate the list so the marquee loops seamlessly
  const loop = [...sources, ...sources];

  // Speed: roughly 40 chars per second. Rough estimate of total char width
  // gives us a duration that feels consistent regardless of source count.
  const totalChars = sources.reduce(
    (s, src) => s + (src.title?.length ?? src.domain?.length ?? src.url.length) + 4,
    0
  );
  const durationSec = Math.max(20, Math.min(90, totalChars / 4));

  return (
    <div
      className="source-ticker border-t border-rule-light bg-cream/80 backdrop-blur-sm"
      onClick={() => setPaused((p) => !p)}
      role="region"
      aria-label="Source citations"
    >
      <div className="flex items-center h-8 overflow-hidden">
        <span className="shrink-0 px-3 font-body text-[9px] tracking-[0.25em] uppercase text-muted border-r border-rule-light h-full flex items-center">
          Sources
        </span>
        <div className="flex-1 overflow-hidden relative">
          <div
            className="ticker-track flex items-center whitespace-nowrap"
            style={{
              animationDuration: `${durationSec}s`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          >
            {loop.map((src, i) => {
              const label =
                src.domain ??
                src.title ??
                src.url.replace(/^https?:\/\//, '').slice(0, 40);
              return (
                <span
                  key={`${i}-${src.url}`}
                  className="flex items-center shrink-0"
                >
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="font-body text-[11px] text-ink px-2 py-1"
                    title={src.title ?? src.url}
                  >
                    {label}
                  </a>
                  <span
                    className="font-body text-[10px] text-muted select-none"
                    aria-hidden
                  >
                    ◆
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
