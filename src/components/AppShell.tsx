import React, { useRef, useState } from 'react';
import {
  Home,
  ClipboardCheck,
  Target,
  MessageSquare,
  BarChart3,
  Settings,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../lib/AuthContext';
import { useTheme } from '../lib/ThemeContext';
import { useToast } from '../lib/ToastContext';
import { updateUserProfile } from '../lib/dataService';
import { logOut } from '../lib/firebase';
import type { NotificationItem } from '../shared/types';

export type NavSection =
  | 'dashboard'
  | 'review'
  | 'goals'
  | 'habits'
  | 'calendar'
  | 'coach'
  | 'analytics'
  | 'reports'
  | 'settings';

type PrimaryGroup = 'home' | 'checkin' | 'plan' | 'coach' | 'progress' | 'settings';

function getPrimaryGroup(section: NavSection): PrimaryGroup {
  switch (section) {
    case 'dashboard':
      return 'home';
    case 'review':
    case 'calendar':
      return 'checkin';
    case 'goals':
    case 'habits':
      return 'plan';
    case 'coach':
      return 'coach';
    case 'analytics':
    case 'reports':
      return 'progress';
    case 'settings':
      return 'settings';
  }
}

const PRIMARY_NAV: Array<{
  group: PrimaryGroup;
  target: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { group: 'home', target: 'dashboard', label: 'Home', shortLabel: 'Home', icon: Home },
  { group: 'checkin', target: 'review', label: 'Weekly Check-In', shortLabel: 'Check-In', icon: ClipboardCheck },
  { group: 'plan', target: 'goals', label: 'Goals & Habits', shortLabel: 'Goals', icon: Target },
  { group: 'coach', target: 'coach', label: 'AI Coach', shortLabel: 'Coach', icon: MessageSquare },
  { group: 'progress', target: 'analytics', label: 'Progress', shortLabel: 'Progress', icon: BarChart3 },
];

const GROUP_LABELS: Record<PrimaryGroup, string> = {
  home: 'Home',
  checkin: 'Weekly Check-In',
  plan: 'Goals & Habits',
  coach: 'AI Coach',
  progress: 'Progress',
  settings: 'Settings',
};

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  children: React.ReactNode;
}

export function AppShell({
  activeSection,
  onNavigate,
  notifications,
  onMarkNotificationRead,
  children,
}: AppShellProps) {
  const { user, profile, refreshProfile } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const themeWriteSeqRef = useRef(0);

  const activeGroup = getPrimaryGroup(activeSection);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleToggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    showToast({ message: next === 'dark' ? 'Night mode turned on.' : 'Day mode turned on.' });
    if (user?.uid && profile) {
      const seq = ++themeWriteSeqRef.current;
      void updateUserProfile(user.uid, { theme: next })
        .then(() => {
          if (themeWriteSeqRef.current === seq) {
            return refreshProfile();
          }
          return undefined;
        })
        .catch(() => {});
    }
  };

  const handleSelectNav = (section: NavSection) => {
    onNavigate(section);
    setMoreOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar — 5 simple everyday items + Settings pinned at bottom */}
      <aside
        className={`hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleSelectNav('dashboard')}
              className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate whitespace-nowrap"
            >
              Weekly Review
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeGroup === item.group;
            return (
              <button
                key={item.group}
                type="button"
                onClick={() => handleSelectNav(item.target)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={() => handleSelectNav('settings')}
            title={collapsed ? 'Settings' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeGroup === 'settings'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Settings</span>}
          </button>

          <div className="flex items-center gap-3 px-2 py-2 mt-1">
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0 overflow-hidden">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                (profile?.displayName || user?.email || 'M').slice(0, 1).toUpperCase()
              )}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {profile?.displayName || user?.displayName || 'Member'}
                </div>
                <button
                  type="button"
                  onClick={() => void logOut()}
                  className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
          {collapsed && (
            <button
              type="button"
              onClick={() => void logOut()}
              aria-label="Sign out"
              title="Sign out"
              className="w-full flex items-center justify-center p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile "More" Drawer (Progress, Settings, Sign Out) */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMoreOpen(false)}
          />
          <aside className="relative ml-auto w-72 max-w-[82vw] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-base font-bold">More</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              <button
                type="button"
                onClick={() => handleSelectNav('habits')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Daily Habits
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('calendar')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Past Weeks
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('analytics')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Progress Charts
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('reports')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Print & Downloads
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('settings')}
                className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={handleToggleTheme}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-4 h-4 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 shrink-0" />
                )}
                <span>{resolvedTheme === 'dark' ? 'Switch to Day Mode' : 'Switch to Night Mode'}</span>
              </button>
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <div className="px-3 py-2 text-xs text-slate-500 truncate">
                {profile?.displayName || user?.displayName || user?.email}
              </div>
              <button
                type="button"
                onClick={() => void logOut()}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 lg:h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display font-bold text-base lg:hidden text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Weekly Review
            </span>
            <span className="hidden lg:inline font-semibold text-sm text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
              {GROUP_LABELS[activeGroup]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Reminders"
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono tabular-nums flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-4 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Reminders
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No reminders yet. Your next check-in reminder is set for {profile?.reminderDay || 'Sunday'} at {profile?.reminderTime || '19:00'}.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                              {n.title}
                            </div>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => onMarkNotificationRead(n.id)}
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                              >
                                Got it
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
              title={resolvedTheme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline">{resolvedTheme === 'dark' ? 'Day' : 'Night'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectNav('review')}
              className="hidden sm:inline-flex px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Weekly Check-In
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          {/* Simple inline sub-tabs for grouped sections */}
          {activeGroup === 'checkin' && (
            <div className="mb-6 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit no-print">
              <button
                type="button"
                onClick={() => handleSelectNav('review')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'review'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('calendar')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'calendar'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Past Weeks
              </button>
            </div>
          )}

          {activeGroup === 'plan' && (
            <div className="mb-6 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit no-print">
              <button
                type="button"
                onClick={() => handleSelectNav('goals')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'goals'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Goals
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('habits')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'habits'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Daily Habits
              </button>
            </div>
          )}

          {activeGroup === 'progress' && (
            <div className="mb-6 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit no-print">
              <button
                type="button"
                onClick={() => handleSelectNav('analytics')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'analytics'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Charts
              </button>
              <button
                type="button"
                onClick={() => handleSelectNav('reports')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'reports'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Print & Downloads
              </button>
            </div>
          )}

          {children}
        </main>

        {/* Thumb-friendly Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center no-print"
        >
          {PRIMARY_NAV.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = activeGroup === item.group;
            return (
              <button
                key={item.group}
                type="button"
                onClick={() => handleSelectNav(item.target)}
                className={`flex flex-col items-center justify-center gap-1 h-full text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-1">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-1 h-full text-[11px] font-medium transition-colors ${
              activeGroup === 'progress' || activeGroup === 'settings'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
