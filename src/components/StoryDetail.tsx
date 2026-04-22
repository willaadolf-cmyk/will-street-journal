'use client';

import type { Story } from '@/lib/types';
import SourceTicker from '@/components/SourceTicker';

interface StoryDetailProps {
  story: Story;
  category: string;
  onBack: () => void;
}

export default function StoryDetail({ story, category, onBack }: StoryDetailProps) {
  const paragraphs = story.detail.split('\n\n').filter(Boolean);
  const sources = story.sources ?? [];

  return (
    <div className="min-h-dvh flex flex-col story-detail-enter">
      <div className="px-5 pt-safe">
        <button
          onClick={onBack}
          className="flex items-center gap-1 py-4 font-body text-[13px] text-muted active:text-ink transition-colors"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
      </div>

      <article className="flex-1 px-5 pb-12">
        <div className="flex items-center gap-2 mb-3">
          {story.tag && (
            <span className="text-[10px] font-body tracking-[0.2em] text-accent font-semibold uppercase">
              {story.tag}
            </span>
          )}
          <span className="text-[10px] font-body tracking-[0.2em] text-muted uppercase">
            {category}
          </span>
        </div>

        <h1 className="font-headline text-[24px] font-bold leading-tight mb-5">
          {story.title}
        </h1>

        <div className="border-t-2 border-ink pt-5">
          {paragraphs.map((p, i) => (
            <p
              key={i}
              className="font-body text-[16px] leading-[1.8] mb-4 text-ink-light"
            >
              {p}
            </p>
          ))}
        </div>
      </article>

      {/* Sticky source ticker at bottom */}
      {sources.length > 0 && (
        <div className="sticky bottom-0 pb-safe">
          <SourceTicker sources={sources} />
        </div>
      )}
    </div>
  );
}
