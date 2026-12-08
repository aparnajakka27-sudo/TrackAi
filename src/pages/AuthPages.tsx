import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { isSupabaseClientConfigured, supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../lib/api';
import {
  formatAuthErrorMessage,
  isEmailRateLimitError,
  validateEmailAddress,
  validateFullName,
  validatePasswordStrength,
} from '../lib/validators';

const RESEND_COOLDOWN_SECONDS = 60;

function useCooldown() {
  const [secondsLeft, setSecondsLeft] = useState(0);
  const isCoolingDown = secondsLeft > 0;

  useEffect(() => {
    if (!isCoolingDown) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCoolingDown]);

  const startCooldown = (seconds = RESEND_COOLDOWN_SECONDS) => {
    setSecondsLeft(seconds);
  };

  return {
    secondsLeft,
    isCoolingDown,
    startCooldown,
  };
}
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Lock,
  MailCheck,
  Moon,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { PageTransition } from '../components/ui/MotionPrimitives';

function SupabaseMissingNotice() {
  return (
    <div
      className="rounded-xl border p-4 text-sm space-y-1.5"
      style={{
        borderColor: 'color-mix(in srgb, var(--warning) 45%, var(--border))',
        backgroundColor: 'color-mix(in srgb, var(--warning) 10%, var(--surface))',
      }}
    >
      <p className="font-semibold">Supabase Authentication Not Configured</p>
      <p className="text-xs text-[var(--muted)]">
        Set <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
        <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in{' '}
        <code className="font-mono">.env</code> to enable registration and login.
      </p>
    </div>
  );
}

function AuthSplitShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <PageTransition className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <div className="trace-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 trace-dark-stage trace-grid-bg p-8 sm:p-10 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-white/10">
          <BrandLogo tone="light" />
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#27DCC0]">
              <ScanEye className="h-4 w-4" /> Computer-Vision Recovery
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#F7F7FC] leading-tight">
              Find what matters. Recover with confidence.
            </h2>
            <p className="text-sm text-[#B7A6FF]/85 leading-relaxed">
              Protected by PostgreSQL Row-Level Security, short-lived signed image URLs, and
              private ownership verification.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#8589A5]">
            <ShieldCheck className="h-4 w-4 text-[#27DCC0]" />
            <span>Privacy-first investigation platform</span>
          </div>
        </div>

        <div className="lg:col-span-7 p-7 sm:p-10 space-y-6">
          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-extrabold">{title}</h1>
            <p className="text-sm text-[var(--muted)]">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </PageTransition>
  );
}

function parseAuthUrlFeedback(search: string, hash: string): {
  error: string | null;
  info: string | null;
} {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const errCode = searchParams.get('error_code') || hashParams.get('error_code');
  const errDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error');

  if (errCode || errDesc) {
    return {
      error: formatAuthErrorMessage(errCode || errDesc),
      info: null,
    };
  }

  const callbackType = searchParams.get('type') || hashParams.get('type');
  if (callbackType === 'signup' || hashParams.has('access_token')) {
    return {
      error: null,
      info: 'Email verified successfully. Sign in below if not redirected automatically.',
    };
  }

  return { error: null, info: null };
}

export function LoginPage() {
  const { session, loading: authLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [needsResend, setNeedsResend] = useState(false);
  const [resending, setResending] = useState(false);
  const resendCooldown = useCooldown();
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/dashboard';

  useEffect(() => {
    const feedback = parseAuthUrlFeedback(location.search, location.hash);
    if (feedback.error) setError(feedback.error);
    if (feedback.info) setInfo(feedback.info);
  }, [location.search, location.hash]);

  if (!authLoading && session) {
    return <Navigate to={from} replace />;
  }

  const handleResendConfirmation = async () => {
    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Enter your account email first.');
      return;
    }
    if (!supabase || resending || resendCooldown.isCoolingDown) return;

    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: emailCheck.trimmed,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      });
      if (resendErr) {
        setError(formatAuthErrorMessage(resendErr));
        if (isEmailRateLimitError(resendErr)) {
          resendCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
        }
      } else {
        setInfo(`Verification email re-sent to ${emailCheck.trimmed}. Please check your inbox.`);
        resendCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch (err) {
      setError(formatAuthErrorMessage(err));
      if (isEmailRateLimitError(err)) {
        resendCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    setInfo(null);
    setNeedsResend(false);

    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Invalid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (!supabase || !isSupabaseClientConfigured) {
      setError('Supabase authentication is not configured in environment variables.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: emailCheck.trimmed,
        password,
      });

      if (authErr) {
        const msg = formatAuthErrorMessage(authErr);
        setError(msg);
        if (authErr.message.toLowerCase().includes('email not confirmed')) {
          setNeedsResend(true);
        }
        return;
      }

      if (!data.session) {
        setError('Sign-in did not establish an active session. Please verify your email and retry.');
        return;
      }

      navigate(from, { replace: true });
    } catch (err) {
      setError(formatAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Sign in to TRACE AI"
      subtitle="Access your investigations, AI Vision scans, and safe handoff chats."
    >
      {!isSupabaseClientConfigured && <SupabaseMissingNotice />}

      {info && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border p-3 text-sm text-[var(--success)] border-[var(--success)]"
        >
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{info}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-xl border p-3.5 text-sm text-[var(--danger)] border-[var(--danger)]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          {needsResend && (
            <button
              type="button"
              onClick={handleResendConfirmation}
              disabled={resending || resendCooldown.isCoolingDown}
              className="trace-btn-secondary w-fit py-1.5 px-3 text-xs text-[var(--text)]"
            >
              {resending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {resending
                ? 'Sending verification email...'
                : resendCooldown.isCoolingDown
                  ? `Resend available in ${resendCooldown.secondsLeft}s`
                  : 'Resend verification email'}
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-sm font-medium mb-1.5">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="trace-input"
            placeholder="you@university.edu"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="block text-sm font-medium">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[var(--primary)] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="trace-input"
            placeholder="Enter your password"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !isSupabaseClientConfigured}
          className="trace-btn-primary w-full py-2.5"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="text-sm text-[var(--muted)]">
        New to TRACE AI?{' '}
        <Link to="/signup" className="font-semibold text-[var(--primary)] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export function SignupPage() {
  const { session, loading: authLoading } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [rateLimitEmail, setRateLimitEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const emailCooldown = useCooldown();
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const pwState = useMemo(() => validatePasswordStrength(password), [password]);

  if (!authLoading && session) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleResend = async () => {
    const targetEmail = pendingVerifyEmail || rateLimitEmail;
    if (!supabase || !targetEmail || resending || emailCooldown.isCoolingDown) return;
    setResending(true);
    setError(null);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo: `${window.location.origin}/login` },
      });
      if (resendErr) {
        setError(formatAuthErrorMessage(resendErr));
        if (isEmailRateLimitError(resendErr)) {
          emailCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
        }
      } else {
        setPendingVerifyEmail(targetEmail);
        setRateLimitEmail(null);
        emailCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
        setSuccessMsg(
          `Verification link re-sent to ${targetEmail}. Open the link in your inbox before signing in.`
        );
      }
    } catch (err) {
      setError(formatAuthErrorMessage(err));
      if (isEmailRateLimitError(err)) {
        emailCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || (rateLimitEmail && emailCooldown.isCoolingDown)) return;

    setError(null);
    setSuccessMsg(null);

    const nameCheck = validateFullName(fullName);
    if (!nameCheck.valid) {
      setError(nameCheck.error || 'Please enter your full name.');
      return;
    }

    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Please enter a valid email address.');
      return;
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      setError(pwCheck.error || 'Password does not meet security requirements.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Password and confirmation password do not match.');
      return;
    }

    if (!supabase || !isSupabaseClientConfigured) {
      setError('Supabase authentication is not configured.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: authErr } = await supabase.auth.signUp({
        email: emailCheck.trimmed,
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (authErr) {
        setError(formatAuthErrorMessage(authErr));
        if (isEmailRateLimitError(authErr)) {
          setRateLimitEmail(emailCheck.trimmed);
          emailCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
        }
        return;
      }

      // Supabase returns empty identities array when email confirmation is on and email already exists
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError(
          'An account with this email is already registered. Please sign in or use Forgot Password.'
        );
        return;
      }

      if (data.session) {
        navigate('/dashboard', { replace: true });
        return;
      }

      if (data.user) {
        setRateLimitEmail(null);
        setPendingVerifyEmail(emailCheck.trimmed);
        setSuccessMsg(
          `Account created for ${emailCheck.trimmed}! Check your inbox and open the verification link to activate your account.`
        );
      } else {
        setError('Signup did not confirm account creation. Please try again.');
      }
    } catch (err) {
      setError(formatAuthErrorMessage(err));
      if (isEmailRateLimitError(err)) {
        setRateLimitEmail(emailCheck.trimmed);
        emailCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Create your account"
      subtitle="Report lost or found items and track verified recoveries."
    >
      {!isSupabaseClientConfigured && <SupabaseMissingNotice />}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-xl border p-3.5 text-sm text-[var(--danger)] border-[var(--danger)]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          {rateLimitEmail && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || emailCooldown.isCoolingDown}
                className="trace-btn-secondary py-1.5 px-3 text-xs text-[var(--text)]"
              >
                {resending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {resending
                  ? 'Sending verification email...'
                  : emailCooldown.isCoolingDown
                    ? `Resend Verification Email (${emailCooldown.secondsLeft}s)`
                    : 'Resend Verification Email'}
              </button>
              <Link to="/login" className="text-xs font-semibold text-[var(--primary)] hover:underline">
                Already verified? Sign in
              </Link>
            </div>
          )}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-xl border p-4 text-sm text-[var(--success)] border-[var(--success)] space-y-3"
        >
          <div className="flex items-start gap-2">
            <MailCheck className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingVerifyEmail && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || emailCooldown.isCoolingDown}
                className="trace-btn-secondary py-1.5 px-3 text-xs text-[var(--text)]"
              >
                {resending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {resending
                  ? 'Sending verification email...'
                  : emailCooldown.isCoolingDown
                    ? `Resend Verification Email (${emailCooldown.secondsLeft}s)`
                    : 'Resend Verification Email'}
              </button>
            )}
            <Link to="/login" className="trace-btn-primary py-1.5 px-3 text-xs">
              Proceed to Sign In
            </Link>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="signup-name" className="block text-sm font-medium mb-1.5">
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            minLength={2}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="trace-input"
            placeholder="Alex Rivera"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-sm font-medium mb-1.5">
            Email address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="trace-input"
            placeholder="you@university.edu"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="signup-password" className="block text-sm font-medium mb-1.5">
              Password
            </label>
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="trace-input"
              placeholder="Min 8 chars, letter + number"
            />
          </div>

          <div>
            <label htmlFor="signup-confirm-password" className="block text-sm font-medium mb-1.5">
              Confirm password
            </label>
            <input
              id="signup-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="trace-input"
              placeholder="Re-enter password"
            />
          </div>
        </div>

        {/* Clear Password Requirements */}
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          {[
            { ok: pwState.checks.minLength, label: '8+ characters' },
            { ok: pwState.checks.hasLetter, label: 'Includes a letter' },
            { ok: pwState.checks.hasNumber, label: 'Includes a number' },
          ].map((rule) => (
            <li
              key={rule.label}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 border"
              style={{
                borderColor: rule.ok
                  ? 'color-mix(in srgb, var(--success) 45%, var(--border))'
                  : 'var(--border)',
                color: rule.ok ? 'var(--success)' : 'var(--muted)',
              }}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>

        <button
          type="submit"
          disabled={
            loading ||
            !isSupabaseClientConfigured ||
            Boolean(rateLimitEmail && emailCooldown.isCoolingDown)
          }
          className="trace-btn-primary w-full py-2.5"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading
            ? 'Creating account...'
            : rateLimitEmail && emailCooldown.isCoolingDown
              ? `Try again in ${emailCooldown.secondsLeft}s`
              : 'Create Account'}
        </button>
      </form>

      <p className="text-sm text-[var(--muted)]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[var(--primary)] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const resetCooldown = useCooldown();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || resetCooldown.isCoolingDown) return;

    setError(null);
    setSentEmail(null);

    const emailCheck = validateEmailAddress(email);
    if (!emailCheck.valid) {
      setError(emailCheck.error || 'Please enter a valid email address.');
      return;
    }

    if (!supabase || !isSupabaseClientConfigured) {
      setError('Supabase authentication is not configured.');
      return;
    }

    setLoading(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(emailCheck.trimmed, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetErr) {
        setError(formatAuthErrorMessage(resetErr));
        if (isEmailRateLimitError(resetErr)) {
          resetCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
        }
        return;
      }
      setSentEmail(emailCheck.trimmed);
      resetCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(formatAuthErrorMessage(err));
      if (isEmailRateLimitError(err)) {
        resetCooldown.startCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Reset your password"
      subtitle="Enter your account email and we will send a time-limited recovery link."
    >
      {!isSupabaseClientConfigured && <SupabaseMissingNotice />}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border p-3 text-sm text-[var(--danger)] border-[var(--danger)]"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {sentEmail && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--success)] border-[var(--success)]"
        >
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            If an account exists for <strong>{sentEmail}</strong>, a recovery link has been sent.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="forgot-email" className="block text-sm font-medium mb-1.5">
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="trace-input"
            placeholder="you@university.edu"
          />
        </div>
        <button
          type="submit"
          disabled={loading || resetCooldown.isCoolingDown || !isSupabaseClientConfigured}
          className="trace-btn-primary w-full py-2.5"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading
            ? 'Sending...'
            : resetCooldown.isCoolingDown
              ? `Resend Reset Link (${resetCooldown.secondsLeft}s)`
              : sentEmail
                ? 'Resend Reset Link'
                : 'Send Reset Link'}
        </button>
      </form>

      <p className="text-sm text-[var(--muted)]">
        Remembered your password?{' '}
        <Link to="/login" className="font-semibold text-[var(--primary)] hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export function ResetPasswordPage() {
  const location = useLocation();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [linkExpired, setLinkExpired] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function verifyRecoveryContext() {
      const urlFeedback = parseAuthUrlFeedback(location.search, location.hash);
      if (urlFeedback.error) {
        if (mounted) {
          setLinkExpired(true);
          setError(urlFeedback.error);
          setCheckingSession(false);
        }
        return;
      }

      if (!supabase) {
        if (mounted) setCheckingSession(false);
        return;
      }

      try {
        const { data } = await supabase.auth.getSession();
        const hasRecoveryHash =
          location.hash.includes('access_token') || location.hash.includes('type=recovery');
        if (!data.session && !hasRecoveryHash && mounted) {
          setLinkExpired(true);
          setError(
            'No active password recovery session found. Your reset link may have expired or already been used.'
          );
        }
      } catch (err) {
        if (mounted) setError(formatAuthErrorMessage(err));
      } finally {
        if (mounted) setCheckingSession(false);
      }
    }

    verifyRecoveryContext();
    return () => {
      mounted = false;
    };
  }, [location.search, location.hash]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      setError(pwCheck.error || 'Password does not meet security requirements.');
      return;
    }
    if (password !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (!supabase) {
      setError('Supabase authentication is not configured.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(formatAuthErrorMessage(updateErr));
        return;
      }
      setDone(true);
    } catch (err) {
      setError(formatAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      title="Choose a new password"
      subtitle="Set a strong password with at least 8 characters, one letter, and one number."
    >
      {checkingSession ? (
        <div className="flex items-center gap-2 text-sm text-[var(--muted)] py-6">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
          Validating recovery session...
        </div>
      ) : done ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--success)] border-[var(--success)]">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            <span>Password updated successfully. You can now access your workspace or sign in.</span>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/dashboard" className="trace-btn-primary">
              Go to Workspace
            </Link>
            <Link to="/login" className="trace-btn-secondary">
              Sign in page
            </Link>
          </div>
        </div>
      ) : linkExpired ? (
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border p-3.5 text-sm text-[var(--danger)] border-[var(--danger)]"
            >
              <Lock className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <Link to="/forgot-password" className="trace-btn-primary inline-flex">
            Request a New Reset Link
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border p-3 text-sm text-[var(--danger)] border-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-password" className="block text-sm font-medium mb-1.5">
                New password
              </label>
              <input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="trace-input"
                placeholder="Min 8 chars, letter + number"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-sm font-medium mb-1.5">
                Confirm new password
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="trace-input"
                placeholder="Re-enter new password"
              />
            </div>

            <button type="submit" disabled={loading} className="trace-btn-primary w-full py-2.5">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Updating password...' : 'Update Password'}
            </button>
          </form>
        </>
      )}
    </AuthSplitShell>
  );
}

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const nameCheck = validateFullName(fullName);
    if (!nameCheck.valid) {
      setErr(nameCheck.error || 'Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ full_name: fullName.trim(), preferred_theme: theme }),
      });
      await refreshProfile();
      setMsg('Settings saved.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold">Settings</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Manage your profile details, role permissions, and appearance preference.
        </p>
      </div>

      <div className="trace-card p-6 sm:p-7 space-y-6">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b pb-5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--muted)]">
              Account Email
            </p>
            <p className="font-semibold text-[var(--text)] mt-0.5">{profile?.email}</p>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-bold uppercase"
            style={{
              backgroundColor: 'var(--surface-muted)',
              color: 'var(--primary)',
            }}
          >
            Role: {profile?.role || 'user'}
          </span>
        </div>

        {msg && (
          <div className="flex items-center gap-2 text-sm text-[var(--success)]">
            <CheckCircle2 className="h-4 w-4" />
            <span>{msg}</span>
          </div>
        )}
        {err && <p className="text-sm text-[var(--danger)]">{err}</p>}

        <form onSubmit={handleSave} noValidate className="space-y-5">
          <div>
            <label htmlFor="profile-name" className="block text-sm font-medium mb-1.5">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="trace-input max-w-md"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Appearance Theme</label>
            <div className="flex flex-wrap gap-3">
              {(
                [
                  { mode: 'light', label: 'Light mode', icon: Sun },
                  { mode: 'dark', label: 'Dark mode', icon: Moon },
                ] as const
              ).map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => setTheme(item.mode)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium cursor-pointer transition-colors"
                  style={
                    theme === item.mode
                      ? {
                          borderColor: 'var(--primary)',
                          color: 'var(--primary)',
                          backgroundColor: 'var(--surface-muted)',
                        }
                      : {
                          borderColor: 'var(--border)',
                          color: 'var(--muted)',
                        }
                  }
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={saving} className="trace-btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Changes
          </button>
        </form>
      </div>
    </PageTransition>
  );
}
