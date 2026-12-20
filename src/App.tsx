import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WorkspaceProvider, useWorkspace } from './lib/WorkspaceContext';
import { ThemeProvider, useTheme } from './lib/ThemeContext';
import { ToastProvider } from './lib/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell, type NavSection } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { WeeklyReviewView } from './components/WeeklyReviewView';
import { GoalsView } from './components/GoalsView';
import { HabitsView } from './components/HabitsView';
import { CalendarView } from './components/CalendarView';
import { AiCoachView } from './components/AiCoachView';
import { AnalyticsView } from './components/AnalyticsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import {
  createNotificationIfMissing,
  evaluateAndAwardBadges,
  listAchievements,
  listAiInsights,
  listCoachMessages,
  listGoals,
  listHabitLogs,
  listHabits,
  listJournalEntries,
  listNotifications,
  listWeeklyReviews,
  markNotificationRead,
} from './lib/dataService';
import { getWeekBoundsForDate } from './shared/weekUtils';
import type {
  AchievementBadge,
  AiWeeklyInsight,
  CoachMessage,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  NotificationItem,
  WeeklyReview,
} from './shared/types';

function WorkspaceApp() {
  const { uid, profile, profileLoading } = useWorkspace();
  const { setTheme } = useTheme();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() =>
    getWeekBoundsForDate(new Date(), 'UTC').weekStart,
  );

  const [loadingData, setLoadingData] = useState(false);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<WeeklyReview[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [insights, setInsights] = useState<AiWeeklyInsight[]>([]);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);

  const syncedWeekRef = useRef(false);
  const syncedThemeKeyRef = useRef<string | null>(null);
  const lastAutomationKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    const themeKey = `${profile.uid}:${profile.theme || 'light'}`;
    if (syncedThemeKeyRef.current !== themeKey) {
      syncedThemeKeyRef.current = themeKey;
      setTheme(profile.theme || 'light');
    }
    if (!syncedWeekRef.current) {
      syncedWeekRef.current = true;
      const bounds = getWeekBoundsForDate(new Date(), profile.timezone || 'UTC');
      setSelectedWeekStart(bounds.weekStart);
    }
  }, [profile?.uid, profile?.timezone, profile?.theme, setTheme]);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    setWorkspaceError(null);
    try {
      const [rev, gls, hbs, logs, ins, msgs, notifs, jrnl, bdg] = await Promise.all([
        listWeeklyReviews(uid),
        listGoals(uid),
        listHabits(uid),
        listHabitLogs(uid),
        listAiInsights(uid),
        listCoachMessages(uid),
        listNotifications(uid),
        listJournalEntries(uid),
        listAchievements(uid),
      ]);
      setReviews(rev);
      setGoals(gls);
      setHabits(hbs);
      setHabitLogs(logs);
      setInsights(ins);
      setCoachMessages(msgs);
      setNotifications(notifs);
      setJournalEntries(jrnl);
      setBadges(bdg);
      setWorkspaceLoaded(true);

      try {
        const updatedBadges = await evaluateAndAwardBadges({
          uid,
          reviews: rev,
          goals: gls,
          habitLogs: logs,
          existingBadges: bdg,
        });
        setBadges(updatedBadges);
      } catch (badgeErr) {
        console.error('Failed to evaluate badges:', badgeErr);
      }
    } catch (err) {
      console.error('Failed to load workspace data:', err);
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, [uid]);

  const syncAutomationCheck = useCallback(async () => {
    if (!profile) return;
    try {
      const completedWeeks = reviews
        .filter((r) => r.status === 'completed' || r.status === 'skipped')
        .map((r) => r.weekStart);

      const res = await fetch('/api/automation/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: profile.email || '',
          displayName: profile.displayName,
          timezone: profile.timezone || 'UTC',
          reminderDay: profile.reminderDay || 'Sunday',
          reminderTime: profile.reminderTime || '19:00',
          emailNotifications: profile.emailNotifications,
          inAppNotifications: profile.inAppNotifications,
          browserNotifications: profile.browserNotifications,
          followUpReminder: profile.followUpReminder,
          completedWeeks,
        }),
      });
      if (!res.ok) return;

      const data = (await res.json()) as {
        deliveries?: Array<{
          weekStart: string;
          type: 'sunday_prompt' | 'follow_up';
          channel: 'in_app' | 'email';
          title: string;
          message: string;
          deliveryStatus: 'sent' | 'failed' | 'suppressed';
          retryCount: number;
        }>;
      };

      if (data.deliveries && data.deliveries.length > 0) {
        for (const d of data.deliveries) {
          const id = `${d.type}_${d.channel}_${d.weekStart}`;
          const created = await createNotificationIfMissing(uid, {
            id,
            weekStart: d.weekStart,
            type: d.type,
            title: d.title,
            message: d.message,
            channel: d.channel,
            deliveryStatus: d.deliveryStatus,
            read: false,
            retryCount: d.retryCount,
          });
          if (
            created &&
            profile.browserNotifications &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification(d.title, { body: d.message });
          }
        }
        const refreshedNotifs = await listNotifications(uid);
        setNotifications(refreshedNotifs);
      }
    } catch (err) {
      console.error('Automation check failed:', err);
    }
  }, [uid, profile, reviews]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (profile && workspaceLoaded && !loadingData) {
      const key = [
        profile.email || '',
        profile.timezone || 'UTC',
        profile.reminderDay || 'Sunday',
        profile.reminderTime || '19:00',
        profile.emailNotifications,
        profile.inAppNotifications,
        profile.followUpReminder,
      ].join('|');
      if (lastAutomationKeyRef.current !== key) {
        lastAutomationKeyRef.current = key;
        void syncAutomationCheck();
      }
    }
  }, [
    profile?.email,
    profile?.timezone,
    profile?.reminderDay,
    profile?.reminderTime,
    profile?.emailNotifications,
    profile?.inAppNotifications,
    profile?.followUpReminder,
    workspaceLoaded,
    loadingData,
    syncAutomationCheck,
  ]);

  const handleNavigate = (section: NavSection, weekStart?: string) => {
    if (weekStart) {
      setSelectedWeekStart(weekStart);
    }
    setActiveSection(section);
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await markNotificationRead(uid, notifId);
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  if (profileLoading && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm text-slate-500 font-mono">Loading workspace...</div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
        <div className="text-sm text-slate-600 dark:text-slate-400">
          Unable to initialize local workspace. Please ensure browser storage is enabled and refresh.
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activeSection={activeSection}
      onNavigate={(sec) => handleNavigate(sec)}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotificationRead}
    >
      {workspaceError && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-red-700 dark:text-red-300 break-words">
            Unable to load some workspace records: {workspaceError}
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {activeSection === 'dashboard' && (
        <DashboardView
          uid={uid}
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
          journalEntries={journalEntries}
          badges={badges}
          onNavigate={handleNavigate}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'review' && (
        <WeeklyReviewView
          uid={uid}
          profile={profile}
          selectedWeekStart={selectedWeekStart}
          onSelectWeek={setSelectedWeekStart}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'goals' && (
        <GoalsView uid={uid} profile={profile} goals={goals} onRefresh={loadWorkspaceData} />
      )}

      {activeSection === 'habits' && (
        <HabitsView
          uid={uid}
          profile={profile}
          habits={habits}
          habitLogs={habitLogs}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'calendar' && (
        <CalendarView
          profile={profile}
          reviews={reviews}
          goals={goals}
          insights={insights}
          onOpenWeekReview={(ws) => handleNavigate('review', ws)}
        />
      )}

      {activeSection === 'coach' && (
        <AiCoachView
          uid={uid}
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          messages={coachMessages}
          onRefresh={loadWorkspaceData}
        />
      )}

      {activeSection === 'analytics' && (
        <AnalyticsView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          badges={badges}
        />
      )}

      {activeSection === 'reports' && (
        <ReportsView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
        />
      )}

      {activeSection === 'settings' && (
        <SettingsView
          uid={uid}
          profile={profile}
          onRefresh={loadWorkspaceData}
          onTriggerSchedulerCheck={syncAutomationCheck}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <WorkspaceProvider>
            <WorkspaceApp />
          </WorkspaceProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
