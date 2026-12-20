import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { ThemeProvider, useTheme } from './lib/ThemeContext';
import { ToastProvider } from './lib/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthModal, type AuthMode } from './components/AuthModal';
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
import { authFetch, logOut } from './lib/firebase';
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
  const { user, authReady, profile, profileLoading, profileError, refreshProfile } = useAuth();
  const { setTheme } = useTheme();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() =>
    getWeekBoundsForDate(new Date(), 'UTC').weekStart,
  );

  const [loadingData, setLoadingData] = useState(false);
  const [workspaceLoadedUid, setWorkspaceLoadedUid] = useState<string | null>(null);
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

  const uid = user && user.emailVerified ? user.uid : null;
  const syncedWeekUidRef = useRef<string | null>(null);
  const syncedThemeKeyRef = useRef<string | null>(null);
  const lastAutomationKeyRef = useRef<string | null>(null);

  // Sync theme and default selected week when the signed-in profile changes
  useEffect(() => {
    if (profile) {
      const themeKey = `${profile.uid}:${profile.theme || 'light'}`;
      if (syncedThemeKeyRef.current !== themeKey) {
        syncedThemeKeyRef.current = themeKey;
        setTheme(profile.theme || 'light');
      }
      if (syncedWeekUidRef.current !== profile.uid) {
        syncedWeekUidRef.current = profile.uid;
        const bounds = getWeekBoundsForDate(new Date(), profile.timezone || 'UTC');
        setSelectedWeekStart(bounds.weekStart);
      }
    } else {
      syncedWeekUidRef.current = null;
      syncedThemeKeyRef.current = null;
      lastAutomationKeyRef.current = null;
    }
  }, [profile?.uid, profile?.timezone, profile?.theme, setTheme]);

  const loadWorkspaceData = useCallback(async () => {
    if (!uid) return;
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
      setWorkspaceLoadedUid(uid);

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
    if (!uid || !profile) return;
    try {
      const completedWeeks = reviews
        .filter((r) => r.status === 'completed' || r.status === 'skipped')
        .map((r) => r.weekStart);

      const res = await authFetch('/api/automation/check', {
        method: 'POST',
        body: JSON.stringify({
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
    if (uid) {
      void loadWorkspaceData();
    } else {
      setReviews([]);
      setGoals([]);
      setHabits([]);
      setHabitLogs([]);
      setInsights([]);
      setCoachMessages([]);
      setNotifications([]);
      setJournalEntries([]);
      setBadges([]);
      setWorkspaceLoadedUid(null);
      setWorkspaceError(null);
    }
  }, [uid, loadWorkspaceData]);

  useEffect(() => {
    if (uid && profile && workspaceLoadedUid === uid && !loadingData) {
      const key = [
        uid,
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
    uid,
    profile?.timezone,
    profile?.reminderDay,
    profile?.reminderTime,
    profile?.emailNotifications,
    profile?.inAppNotifications,
    profile?.followUpReminder,
    workspaceLoadedUid,
    loadingData,
  ]);

  const handleNavigate = (section: NavSection, weekStart?: string) => {
    if (weekStart) {
      setSelectedWeekStart(weekStart);
    }
    setActiveSection(section);
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (!uid) return;
    try {
      await markNotificationRead(uid, notifId);
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  if (!authReady || (user && user.emailVerified && profileLoading && !profile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm text-slate-500 font-mono">Loading workspace...</div>
      </div>
    );
  }

  if (uid && !profile && profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Could not open your workspace
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            There was a problem loading or initializing your profile. Please retry or sign in again.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show Landing Page + Auth Modal if unauthenticated or unverified
  if (!uid || !profile) {
    const showVerifyModal = Boolean(user && !user.emailVerified);
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthMode(mode);
            setAuthModalOpen(true);
          }}
        />
        <AuthModal
          open={authModalOpen || showVerifyModal}
          initialMode={authMode}
          onClose={() => setAuthModalOpen(false)}
        />
      </>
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
            Unable to sync some workspace records: {workspaceError}
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold shrink-0"
          >
            Retry Sync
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
          <AuthProvider>
            <WorkspaceApp />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
