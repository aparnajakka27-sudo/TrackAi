import { Link } from 'react-router-dom';
import { BrandLogo } from './ui/BrandLogo';

export function Footer() {
  return (
    <footer
      className="border-t mt-auto"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <Link to="/" aria-label="TRACE AI">
              <BrandLogo size="sm" />
            </Link>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              Privacy-first AI lost &amp; found investigation and verified recovery platform.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] mb-3">Platform</h3>
            <ul className="space-y-2 text-sm text-[var(--muted)]">
              <li><Link to="/vision-lab" className="hover:text-[var(--text)]">AI Vision Lab</Link></li>
              <li><Link to="/explorer" className="hover:text-[var(--text)]">Discover Items</Link></li>
              <li><Link to="/report-lost" className="hover:text-[var(--text)]">Report Lost Item</Link></li>
              <li><Link to="/report-found" className="hover:text-[var(--text)]">Report Found Item</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] mb-3">Trust &amp; Recovery</h3>
            <ul className="space-y-2 text-sm text-[var(--muted)]">
              <li><Link to="/dashboard" className="hover:text-[var(--text)]">Workspace Overview</Link></li>
              <li><Link to="/verifications" className="hover:text-[var(--text)]">Ownership Verification</Link></li>
              <li><Link to="/messages" className="hover:text-[var(--text)]">Safe Messaging</Link></li>
              <li><Link to="/recoveries" className="hover:text-[var(--text)]">Recovery Timeline</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] mb-3">Account</h3>
            <ul className="space-y-2 text-sm text-[var(--muted)]">
              <li><Link to="/login" className="hover:text-[var(--text)]">Sign in</Link></li>
              <li><Link to="/signup" className="hover:text-[var(--text)]">Create Account</Link></li>
              <li><Link to="/forgot-password" className="hover:text-[var(--text)]">Forgot Password</Link></li>
              <li><Link to="/profile" className="hover:text-[var(--text)]">Settings</Link></li>
            </ul>
          </div>
        </div>

        <div
          className="mt-10 border-t pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--muted)]"
          style={{ borderColor: 'var(--border)' }}
        >
          <p>© {new Date().getFullYear()} TRACE AI. Built for privacy-first recovery.</p>
          <p>Sensitive identifying details and found photos stay locked until ownership verification.</p>
        </div>
      </div>
    </footer>
  );
}
