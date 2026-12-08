import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Compass, Menu, Moon, PlusCircle, ScanEye, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './ui/BrandLogo';

export function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { session } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const isLanding = location.pathname === '/';

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
      isLanding
        ? isActive
          ? 'text-[#27DCC0] bg-white/10 font-semibold'
          : 'text-[#B7A6FF] hover:text-white hover:bg-white/10'
        : isActive
          ? 'text-[var(--primary)] bg-[var(--surface-muted)] font-semibold'
          : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-subtle)]'
    }`;

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={
        isLanding
          ? {
              backgroundColor: 'rgba(17, 19, 41, 0.88)',
              borderColor: 'rgba(183, 166, 255, 0.14)',
            }
          : {
              backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)',
              borderColor: 'var(--border)',
            }
      }
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link to="/" aria-label="TRACE AI Home">
            <BrandLogo tone={isLanding ? 'light' : 'auto'} />
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Public navigation">
            <NavLink to="/vision-lab" className={linkClass}>
              <ScanEye className="h-4 w-4 text-[#27DCC0]" />
              AI Vision Lab
            </NavLink>
            <NavLink to="/explorer" className={linkClass}>
              Discover Items
            </NavLink>
            <NavLink to="/report-lost" className={linkClass}>
              Report Lost
            </NavLink>
            <NavLink to="/report-found" className={linkClass}>
              Report Found
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer"
            style={
              isLanding
                ? {
                    borderColor: 'rgba(183, 166, 255, 0.25)',
                    color: '#F7F7FC',
                    backgroundColor: 'rgba(255,255,255,0.05)',
                  }
                : { borderColor: 'var(--border)', color: 'var(--text)' }
            }
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {session ? (
            <Link to="/dashboard" className="hidden sm:inline-flex trace-btn-primary py-2 px-4">
              Open Workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isLanding
                    ? 'text-[#F7F7FC] border border-white/20 hover:bg-white/10'
                    : 'trace-btn-secondary py-2 px-4'
                }`}
              >
                Log in
              </Link>
              <Link to="/signup" className="trace-btn-primary py-2 px-4">
                Get Started
              </Link>
            </div>
          )}

          <button
            type="button"
            className="md:hidden flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer"
            style={
              isLanding
                ? { borderColor: 'rgba(255,255,255,0.2)', color: '#F7F7FC' }
                : { borderColor: 'var(--border)', color: 'var(--text)' }
            }
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden overflow-hidden border-t px-4 py-4 space-y-2"
            style={{
              backgroundColor: isLanding ? '#111329' : 'var(--surface)',
              borderColor: isLanding ? 'rgba(183,166,255,0.14)' : 'var(--border)',
              color: isLanding ? '#F7F7FC' : 'var(--text)',
            }}
          >
            <NavLink
              to="/vision-lab"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
              onClick={() => setMobileOpen(false)}
            >
              <ScanEye className="h-4 w-4 text-[#27DCC0]" /> AI Vision Lab
            </NavLink>
            <NavLink
              to="/explorer"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
              onClick={() => setMobileOpen(false)}
            >
              <Compass className="h-4 w-4" /> Discover Items
            </NavLink>
            <NavLink
              to="/report-lost"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
              onClick={() => setMobileOpen(false)}
            >
              <PlusCircle className="h-4 w-4" /> Report Lost Item
            </NavLink>
            <NavLink
              to="/report-found"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
              onClick={() => setMobileOpen(false)}
            >
              <PlusCircle className="h-4 w-4" /> Report Found Item
            </NavLink>
            <div className="flex gap-2 pt-2">
              {session ? (
                <Link
                  to="/dashboard"
                  className="trace-btn-primary flex-1"
                  onClick={() => setMobileOpen(false)}
                >
                  Open Workspace
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="trace-btn-secondary flex-1"
                    onClick={() => setMobileOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    className="trace-btn-primary flex-1"
                    onClick={() => setMobileOpen(false)}
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
