'use client';

import { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Navigation from '@/components/Navigation';
import CategorySection from '@/components/CategorySection';
import StoryDetail from '@/components/StoryDetail';
import PasswordModal from '@/components/PasswordModal';
import DevDashboard from '@/components/DevDashboard';
import SourcesAccordion from '@/components/SourcesAccordion';
import type { Edition, Story } from '@/lib/types';

const DASH_AUTH_KEY = 'wsj_dev_dash_auth';

export default function Home() {
  const [tab, setTab] = useState<'today' | 'archive'>('today');
  const [todayEdition, setTodayEdition] = useState<Edition | null>(null);
  const [todayLoading, setTodayLoading] = useState(true);
  const [selectedStory, setSelectedStory] = useState<{
    story: Story;
    category: string;
  } | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set()
  );

  // Archive state
  const [archiveDate, setArchiveDate] = useState('');
  const [archiveEdition, setArchiveEdition] = useState<Edition | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveNotFound, setArchiveNotFound] = useState(false);

  // Dev dashboard state
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);

  const getToday = () =>
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  useEffect(() => {
    fetchTodayEdition();
  }, []);

  const fetchTodayEdition = async () => {
    setTodayLoading(true);
    try {
      const res = await fetch(`/api/edition/${getToday()}`);
      if (res.ok) {
        setTodayEdition(await res.json());
      }
    } catch (e) {
      console.error('Failed to fetch edition:', e);
    } finally {
      setTodayLoading(false);
    }
  };

  const fetchArchiveEdition = async (date: string) => {
    setArchiveLoading(true);
    setArchiveNotFound(false);
    setArchiveEdition(null);
    try {
      const res = await fetch(`/api/edition/${date}`);
      if (res.ok) {
        setArchiveEdition(await res.json());
      } else {
        setArchiveNotFound(true);
      }
    } catch {
      setArchiveNotFound(true);
    } finally {
      setArchiveLoading(false);
    }
  };

  const handleSecretTap = () => {
    if (
      typeof window !== 'undefined' &&
      sessionStorage.getItem(DASH_AUTH_KEY) === '1'
    ) {
      setShowDashboard(true);
    } else {
      setShowPasswordModal(true);
    }
  };

  const handlePasswordSuccess = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(DASH_AUTH_KEY, '1');
    }
    setShowPasswordModal(false);
    setShowDashboard(true);
  };

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  // Dashboard view
  if (showDashboard) {
    return <DevDashboard onClose={() => setShowDashboard(false)} />;
  }

  // Story detail view
  if (selectedStory) {
    return (
      <StoryDetail
        story={selectedStory.story}
        category={selectedStory.category}
        onBack={() => setSelectedStory(null)}
      />
    );
  }

  const currentEdition = tab === 'today' ? todayEdition : archiveEdition;

  return (
    <div className="min-h-dvh flex flex-col">
      <Header
        headline={currentEdition?.headline}
        onSecretTap={handleSecretTap}
      />
      <Navigation
        activeTab={tab}
        onTabChange={(t) => {
          setTab(t);
          setExpandedCategories(new Set());
        }}
      />

      <main className="flex-1 px-5 pb-safe">
        {tab === 'today' ? (
          <>
            {/* Timestamp */}
            <div className="py-3 border-b border-rule-light">
              <span className="text-[11px] text-muted font-body tracking-wide">
                {todayEdition
                  ? `Updated ${new Date(todayEdition.created_at).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`
                  : 'Today’s edition publishes at 6:00 am ET'}
              </span>
            </div>

            {todayLoading ? (
              <LoadingState />
            ) : todayEdition ? (
              <CategoryList
                edition={todayEdition}
                expandedCategories={expandedCategories}
                onToggle={toggleCategory}
                onStorySelect={(story, cat) =>
                  setSelectedStory({ story, category: cat })
                }
              />
            ) : (
              <EmptyState />
            )}
          </>
        ) : (
          <>
            {/* Date picker */}
            <div className="py-4 border-b border-rule-light">
              <label className="block text-[11px] font-body text-muted tracking-[0.2em] uppercase mb-2">
                Select Date
              </label>
              <input
                type="date"
                value={archiveDate}
                max={getToday()}
                onChange={(e) => {
                  setArchiveDate(e.target.value);
                  if (e.target.value) {
                    setExpandedCategories(new Set());
                    fetchArchiveEdition(e.target.value);
                  }
                }}
                className="w-full font-body text-ink bg-cream border border-rule px-3 py-2.5 text-[15px]"
              />
            </div>

            {archiveLoading ? (
              <LoadingState />
            ) : archiveEdition ? (
              <CategoryList
                edition={archiveEdition}
                expandedCategories={expandedCategories}
                onToggle={toggleCategory}
                onStorySelect={(story, cat) =>
                  setSelectedStory({ story, category: cat })
                }
              />
            ) : archiveNotFound ? (
              <div className="flex items-center justify-center py-20">
                <p className="font-body text-[14px] text-muted">
                  No edition for this date.
                </p>
              </div>
            ) : !archiveDate ? (
              <div className="flex items-center justify-center py-20">
                <p className="font-body text-[14px] text-muted">
                  Select a date to view a past edition.
                </p>
              </div>
            ) : null}
          </>
        )}
      </main>

      {showPasswordModal && (
        <PasswordModal
          onSuccess={handlePasswordSuccess}
          onCancel={() => setShowPasswordModal(false)}
        />
      )}
    </div>
  );
}

function CategoryList({
  edition,
  expandedCategories,
  onToggle,
  onStorySelect,
}: {
  edition: Edition;
  expandedCategories: Set<string>;
  onToggle: (cat: string) => void;
  onStorySelect: (story: Story, category: string) => void;
}) {
  return (
    <div className="mt-1">
      {(['market', 'economy', 'culture'] as const).map((cat) => (
        <CategorySection
          key={cat}
          name={cat}
          data={edition[cat]}
          expanded={expandedCategories.has(cat)}
          onToggle={() => onToggle(cat)}
          onStorySelect={(story) => onStorySelect(story, cat)}
        />
      ))}
      <SourcesAccordion edition={edition} />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex items-center gap-2">
        <svg
          className="w-4 h-4 spinner text-muted"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path d="M12 2v4m0 12v4m-7.07-3.93l2.83-2.83m8.48-8.48l2.83-2.83M2 12h4m12 0h4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83" />
        </svg>
        <p className="font-body text-[14px] text-muted">Loading...</p>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
      <p className="font-body text-[14px] text-muted">
        No edition for today yet.
      </p>
      <p className="font-body text-[11px] text-muted tracking-wide">
        New editions publish automatically at 6:00 am ET.
      </p>
    </div>
  );
}
