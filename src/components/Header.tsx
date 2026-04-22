'use client';

import { useRef } from 'react';

export default function Header({
  headline,
  onSecretTap,
}: {
  headline?: string;
  onSecretTap?: () => void;
}) {
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/New_York',
  });

  // 5-tap gesture: must all occur within a short window
  const tapsRef = useRef<{ count: number; lastAt: number }>({
    count: 0,
    lastAt: 0,
  });

  const handleMastheadTap = () => {
    if (!onSecretTap) return;
    const now = Date.now();
    const state = tapsRef.current;
    // Reset if > 1.5s since last tap
    if (now - state.lastAt > 1500) {
      state.count = 1;
    } else {
      state.count += 1;
    }
    state.lastAt = now;

    if (state.count >= 5) {
      state.count = 0;
      state.lastAt = 0;
      onSecretTap();
    }
  };

  return (
    <header className="px-5 pt-safe">
      <div className="border-t-[3px] border-ink" />

      {/* Masthead */}
      <div
        className="py-2.5 border-b border-rule select-none"
        onClick={handleMastheadTap}
      >
        <h1 className="font-headline text-center text-[24px] font-black tracking-[-0.02em] leading-none">
          Will Street Journal
        </h1>
        <p className="font-body text-center text-[11px] text-muted mt-1 tracking-wide">
          {today}
        </p>
      </div>

      {/* Top headline */}
      {headline && (
        <div className="py-3 border-b border-rule-light">
          <p className="font-headline text-center text-[15px] leading-snug font-semibold px-2">
            {headline}
          </p>
        </div>
      )}
    </header>
  );
}
