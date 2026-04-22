'use client';

import type { CategoryData, Story } from '@/lib/types';

interface CategorySectionProps {
  name: string;
  data: CategoryData;
  expanded: boolean;
  onToggle: () => void;
  onStorySelect: (story: Story) => void;
}

export default function CategorySection({
  name,
  data,
  expanded,
  onToggle,
  onStorySelect,
}: CategorySectionProps) {
  return (
    <div className="border-b border-rule-light">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between py-4"
      >
        <span className="font-body text-[11px] tracking-[0.25em] uppercase font-semibold text-ink">
          {name}
        </span>
        <svg
          className={`w-3.5 h-3.5 text-muted chevron ${expanded ? 'chevron-open' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      <div className={`category-content ${expanded ? 'expanded' : ''}`}>
        <div>
          {data.stories.map((story, i) => (
            <button
              key={i}
              onClick={() => onStorySelect(story)}
              className="w-full text-left py-3 border-t border-rule-light/60"
            >
              {story.tag && (
                <span className="text-[10px] font-body tracking-[0.15em] text-accent font-semibold uppercase">
                  {story.tag}
                </span>
              )}
              <h3 className="font-headline text-[15px] font-semibold leading-snug mt-0.5">
                {story.title}
              </h3>
              <p className="font-body text-[13px] text-ink-light leading-relaxed mt-1">
                {story.summary}
              </p>
            </button>
          ))}
          <div className="h-1" />
        </div>
      </div>
    </div>
  );
}
