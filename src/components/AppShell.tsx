import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Compass,
  FileSearch,
  FolderCheck,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  ScanEye,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabaseClient';
import { BrandLogo } from './ui/BrandLogo';
import { ConfigBanner } from './ConfigBanner';
import type { NotificationItem } from '@shared/types';

const SIDEBAR_STORAGE_KEY = 'trace_ai_sidebar_collapsed';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const { session, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    }
    return false;
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!session || !profile) {
      setUnreadCount(0);
      return;
    }

    let mounted = true;
    const fetchUnread = () => {
      apiRequest<NotificationItem[]>('/notifications')
        .then((items) => {
          if (mounted) setUnreadCount(items.filter((n) => !n.is_read).length);
        })
        .catch(() => {});
    };

    fetchUnread();
    if (!supabase) return;

    const channel = supabase
      .channel(`sidebar-notifications-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${profile.id}`,
        },
        fetchUnread
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase?.removeChannel(channel);
    };
  }, [session, profile]);

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const navItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/explorer', label: 'Discover', icon: Compass },
    { to: '/vision-lab', label: 'AI Vision Lab', icon: ScanEye, tag: 'AI' },
    { to: '/report-lost', label: 'Report Lost', icon: FileSearch },
    { to: '/report-found', label: 'Report Found', icon: FolderCheck },
    { to: '/my-reports', label: 'My Reports', icon: Layers },
    { to: '/matches', label: 'AI Matches', icon: Sparkles },
    { to: '/verifications', label: 'Verification', icon: ShieldCheck },
    { to: '/messages', label: 'Messages', icon: MessageSquare },
    { to: '/recoveries', label: 'Recoveries', icon: PackageCheck },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { to: '/profile', label: 'Settings', icon: Settings },
  ];

  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/[\s@]+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const renderNavLink = (
    item: (typeof navItems)[number],
    isCollapsed: boolean
  ) => (
    <NavLink
      key={item.to}
      to={item.to}
      title={isCollapsed ? item.label : undefined}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors ${
          isActive
            ? 'text-[var(--primary)] font-semibold'
            : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)]'
        } ${isCollapsed ? 'justify-center px-2' : ''}`
      }
      style={({ isActive }) =>
        isActive
          ? {
              backgroundColor: 'var(--surface-muted)',
            }
          : undefined
      }
    >
      {({ isActive }) => (
        <>
          {isActive && !isCollapsed && (
            <span
              className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full"
              style={{ backgroundColor: 'var(--primary)' }}
            />
          )}
          <item.icon
            className="h-[17px] w-[17px] shrink-0"
            style={item.tag === 'AI' && !isActive ? { color: 'var(--accent)' } : undefined}
          />
          {!isCollapsed && <span className="truncate flex-1">{item.label}</span>}
          {!isCollapsed && item.tag && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                color: 'var(--accent)',
              }}
            >
              {item.tag}
            </span>
          )}
          {item.badge !== undefined && (
            <span
              className={`flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white ${
                isCollapsed ? 'absolute -right-0.5 -top-0.5 h-4 min-w-[1rem] text-[10px]' : ''
              }`}
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {item.badge > 9 ? '9+' : item.badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Collapsible Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 76 : 256 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="hidden lg:flex shrink-0 flex-col border-r sticky top-0 h-screen z-30"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex h-16 items-center justify-between px-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <Link to="/" aria-label="TRACE AI Home">
            <BrandLogo compact={collapsed} size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5"
          aria-label="Workspace navigation"
        >
          {navItems.map((item) => renderNavLink(item, collapsed))}

          {profile?.role === 'admin' && (
            <div className="pt-2.5 mt-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
              {renderNavLink(
                { to: '/admin', label: 'Admin Console', icon: ShieldAlert },
                collapsed
              )}
            </div>
          )}
        </nav>

        <div
          className="border-t p-3 space-y-2"
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)] cursor-pointer ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {!collapsed && (
              <span>{theme === 'light' ? 'Dark appearance' : 'Light appearance'}</span>
            )}
          </button>

          <div
            className={`flex items-center gap-2.5 rounded-xl border p-2 ${
              collapsed ? 'justify-center' : 'justify-between'
            }`}
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
          >
            <Link to="/profile" className="flex items-center gap-2.5 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--primary-indigo)' }}
              >
                {initials || 'U'}
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text)]">
                    {profile?.full_name || 'TRACE Member'}
                  </p>
                  <p className="truncate text-[11px] text-[var(--muted)]">
                    {profile?.email}
                  </p>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                title="Log out"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface)] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile Header */}
        <header
          className="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--surface) 90%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          <Link to="/dashboard">
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border"
              style={{ borderColor: 'var(--border)' }}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  {unreadCount}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </header>

        <ConfigBanner />

        <main className="flex-1 pb-20 lg:pb-10">{children}</main>

        {/* Mobile Bottom Quick Nav */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t h-16 px-1 backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--surface) 94%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          {[
            { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
            { to: '/explorer', label: 'Discover', icon: Compass },
            { to: '/vision-lab', label: 'Vision Lab', icon: ScanEye },
            { to: '/report-lost', label: 'Report', icon: PlusCircle },
            { to: '/matches', label: 'Matches', icon: Sparkles },
          ].map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium px-2 py-1 rounded-lg ${
                  isActive ? 'text-[var(--primary)] font-semibold' : 'text-[var(--muted)]'
                }`
              }
            >
              <tab.icon className="h-5 w-5" />
              <span>{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-black/45"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r h-full p-4 space-y-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between">
                <BrandLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation"
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-0.5">
                {navItems.map((item) => renderNavLink(item, false))}
                {profile?.role === 'admin' &&
                  renderNavLink(
                    { to: '/admin', label: 'Admin Console', icon: ShieldAlert },
                    false
                  )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="trace-btn-secondary w-full text-[var(--danger)]"
              >
                <LogOut className="h-4 w-4" /> Log out
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
