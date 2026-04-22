'use client';

interface NavigationProps {
  activeTab: 'today' | 'archive';
  onTabChange: (tab: 'today' | 'archive') => void;
}

export default function Navigation({ activeTab, onTabChange }: NavigationProps) {
  return (
    <nav className="flex border-b border-rule px-5">
      {(['today', 'archive'] as const).map((tab) => (
        <button
          key={tab}
          onClick={() => onTabChange(tab)}
          className={`flex-1 py-3 text-[11px] font-body tracking-[0.2em] uppercase text-center transition-colors ${
            activeTab === tab
              ? 'text-ink border-b-2 border-ink -mb-px font-semibold'
              : 'text-muted'
          }`}
        >
          {tab === 'today' ? 'Today' : 'Archive'}
        </button>
      ))}
    </nav>
  );
}
