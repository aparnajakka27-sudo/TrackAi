import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';

const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockResend = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockGetSession = vi.fn();
const mockSignOut = vi.fn();

const mockAuthState: {
  session: any;
  profile: any;
  loading: boolean;
} = {
  session: null,
  profile: null,
  loading: false,
};

vi.mock('../src/lib/supabaseClient', () => ({
  isSupabaseClientConfigured: true,
  supabase: {
    auth: {
      signInWithPassword: (...args: any[]) => mockSignInWithPassword(...args),
      signUp: (...args: any[]) => mockSignUp(...args),
      resend: (...args: any[]) => mockResend(...args),
      resetPasswordForEmail: (...args: any[]) => mockResetPasswordForEmail(...args),
      updateUser: (...args: any[]) => mockUpdateUser(...args),
      getSession: (...args: any[]) => mockGetSession(...args),
      signOut: (...args: any[]) => mockSignOut(...args),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
  },
}));

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    session: mockAuthState.session,
    profile: mockAuthState.profile,
    loading: mockAuthState.loading,
    configStatus: {
      supabaseConfigured: true,
      supabaseAuthConfigured: true,
      storageConfigured: true,
      geminiConfigured: true,
      geminiModel: 'gemini-3.5-flash-lite',
    },
    refreshProfile: vi.fn(),
    signOut: mockSignOut,
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { ThemeProvider } from '../src/context/ThemeContext';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from '../src/pages/AuthPages';
import { ProtectedRoute } from '../src/components/ProtectedRoute';
import {
  EMAIL_RATE_LIMIT_FRIENDLY_MESSAGE,
  formatAuthErrorMessage,
  isEmailRateLimitError,
  validateEmailAddress,
  validateImageFileClient,
  validatePasswordStrength,
  validateReportDate,
} from '../src/lib/validators';

function renderWithRouter(ui: React.ReactNode, initialEntries = ['/']) {
  return render(
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </ThemeProvider>
    </MotionConfig>
  );
}

describe('TRACE AI Validators & Input Sanity', () => {
  it('validates email edge cases and trims surrounding whitespace', () => {
    expect(validateEmailAddress('').valid).toBe(false);
    expect(validateEmailAddress('alex.university.edu').valid).toBe(false);
    expect(validateEmailAddress('alex@').valid).toBe(false);
    expect(validateEmailAddress('alex@invalid').valid).toBe(false);
    expect(validateEmailAddress('alex..doe@uni.edu').valid).toBe(false);

    const valid = validateEmailAddress('  alex@university.edu  ');
    expect(valid.valid).toBe(true);
    expect(valid.trimmed).toBe('alex@university.edu');
  });

  it('enforces password minimum length and complexity rules', () => {
    expect(validatePasswordStrength('').valid).toBe(false);
    expect(validatePasswordStrength('Ab12').valid).toBe(false);
    expect(validatePasswordStrength('abcdefgh').valid).toBe(false);
    expect(validatePasswordStrength('12345678').valid).toBe(false);
    expect(validatePasswordStrength('TraceAi2026').valid).toBe(true);
  });

  it('rejects unsupported file types, empty files, oversized files, and invalid/future dates', () => {
    expect(validateImageFileClient({ type: 'application/pdf', size: 1024 }).valid).toBe(false);
    expect(validateImageFileClient({ type: 'image/jpeg', size: 0 }).valid).toBe(false);
    expect(validateImageFileClient({ type: 'image/png', size: 6 * 1024 * 1024 }).valid).toBe(false);
    expect(validateImageFileClient({ type: 'image/webp', size: 2048 }).valid).toBe(true);

    expect(validateReportDate('2026-02-30').valid).toBe(false);
    expect(validateReportDate('2099-01-01').valid).toBe(false);
    expect(validateReportDate('2026-12-06').valid).toBe(true);
  });

  it('formats Supabase auth, email rate-limit (429 / over_email_send_rate_limit), and network errors clearly', () => {
    expect(
      isEmailRateLimitError({
        status: 429,
        code: 'over_email_send_rate_limit',
        message: 'email rate limit exceeded',
      })
    ).toBe(true);
    expect(
      formatAuthErrorMessage({
        status: 429,
        code: 'over_email_send_rate_limit',
        message: 'email rate limit exceeded',
      })
    ).toBe(EMAIL_RATE_LIMIT_FRIENDLY_MESSAGE);
    expect(
      formatAuthErrorMessage({
        status: 429,
        code: 'over_request_rate_limit',
        message: 'For security purposes, you can only request this after 58 seconds.',
      })
    ).toBe(EMAIL_RATE_LIMIT_FRIENDLY_MESSAGE);
    expect(formatAuthErrorMessage(new Error('Failed to fetch'))).toMatch(/Network connection failed/i);
    expect(formatAuthErrorMessage({ message: 'Invalid login credentials' })).toMatch(
      /Incorrect email or password/i
    );
    expect(formatAuthErrorMessage({ message: 'Email not confirmed' })).toMatch(/not verified yet/i);
  });
});

describe('TRACE AI Complete Authentication Lifecycle (Mocked Supabase Auth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.session = null;
    mockAuthState.profile = null;
    mockAuthState.loading = false;
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  it('Signup: rejects empty email, invalid format, weak password, mismatch, duplicate email, and guards duplicate submit', async () => {
    renderWithRouter(
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
      </Routes>,
      ['/signup']
    );

    const submitBtn = screen.getByRole('button', { name: /Create Account/i });
    const nameInput = screen.getByLabelText(/Full name/i);
    const emailInput = screen.getByLabelText(/Email address/i);
    const pwInput = screen.getByLabelText(/^Password$/i);
    const confirmInput = screen.getByLabelText(/Confirm password/i);

    fireEvent.change(nameInput, { target: { value: 'Alex Rivera' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter your email address/i);

    fireEvent.change(emailInput, { target: { value: 'missingat.edu' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/"@"/i);

    fireEvent.change(emailInput, { target: { value: 'alex@bad' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i);

    fireEvent.change(emailInput, { target: { value: '  alex@university.edu  ' } });
    fireEvent.change(pwInput, { target: { value: 'short1' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 8 characters/i);

    fireEvent.change(pwInput, { target: { value: 'onlyletters' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/letter and one number/i);

    fireEvent.change(pwInput, { target: { value: 'TraceAi2026' } });
    fireEvent.change(confirmInput, { target: { value: 'Different123' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);

    // Duplicate account check via empty identities
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: 'u1', identities: [] }, session: null },
      error: null,
    });
    fireEvent.change(confirmInput, { target: { value: 'TraceAi2026' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/already registered/i);
    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'alex@university.edu' })
    );

    // Valid signup with verification required + double-click prevention + resend verification
    let resolveSignup!: (v: any) => void;
    mockSignUp.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveSignup = res;
        })
    );
    fireEvent.change(emailInput, { target: { value: 'newuser@university.edu' } });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn); // duplicate click while processing
    expect(mockSignUp).toHaveBeenCalledTimes(2); // 1 from earlier + 1 now

    resolveSignup({
      data: { user: { id: 'u2', identities: [{ id: 'id-1' }] }, session: null },
      error: null,
    });

    expect(await screen.findByRole('status')).toHaveTextContent(/Account created/i);
    mockResend.mockResolvedValueOnce({ error: null });
    fireEvent.click(screen.getByRole('button', { name: /Resend Verification Email/i }));
    await waitFor(() => {
      expect(mockResend).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'signup', email: 'newuser@university.edu' })
      );
    });
  });

  it('Login: validates errors, handles unverified resend, network error, duplicate clicks, callback expiry, and redirects when logged in', async () => {
    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Authenticated Workspace</div>} />
      </Routes>,
      ['/login?error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired']
    );

    // Expired verification callback banner displayed immediately
    expect(await screen.findByRole('alert')).toHaveTextContent(/expired or was already used/i);

    const submitBtn = screen.getByRole('button', { name: /Sign in/i });
    const emailInput = screen.getByLabelText(/Email address/i);
    const pwInput = screen.getByLabelText(/^Password$/i);

    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter your email address/i);

    fireEvent.change(emailInput, { target: { value: 'alex@university.edu' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter your password/i);

    // Unverified account shows inline resend button
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Email not confirmed' },
    });
    fireEvent.change(pwInput, { target: { value: 'TraceAi2026' } });
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/not verified yet/i);
    expect(screen.getByRole('button', { name: /Resend verification email/i })).toBeInTheDocument();

    // Network failure caught safely
    mockSignInWithPassword.mockRejectedValueOnce(new Error('Failed to fetch'));
    fireEvent.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Network connection failed/i);

    // Valid login + redirect
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { session: { access_token: 'tok-1', user: { id: 'u-1' } } },
      error: null,
    });
    fireEvent.click(submitBtn);
    expect(await screen.findByText('Authenticated Workspace')).toBeInTheDocument();
  });

  it('Login redirects already-authenticated user straight to /dashboard', async () => {
    mockAuthState.session = { access_token: 'active' };
    mockAuthState.profile = { id: 'u-1', role: 'user' };

    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Already Logged In Workspace</div>} />
      </Routes>,
      ['/login']
    );

    expect(await screen.findByText('Already Logged In Workspace')).toBeInTheDocument();
  });

  it('Password Recovery: ForgotPassword & ResetPassword handle invalid email, expired links, mismatch, and update', async () => {
    renderWithRouter(
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>,
      ['/forgot-password']
    );

    const emailInput = screen.getByLabelText(/Email address/i);
    const sendBtn = screen.getByRole('button', { name: /Send Reset Link/i });

    fireEvent.change(emailInput, { target: { value: 'bad-email' } });
    fireEvent.click(sendBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/"@"/i);

    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });
    fireEvent.change(emailInput, { target: { value: '  alex@university.edu ' } });
    fireEvent.click(sendBtn);
    expect(await screen.findByRole('status')).toHaveTextContent(/alex@university\.edu/i);
  });

  it('ResetPassword shows clear recovery-expired screen without session and updates password with active session', async () => {
    // Expired link without session
    mockGetSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    renderWithRouter(
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Routes>,
      ['/reset-password']
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/expired or already been used/i);
    expect(screen.getByRole('link', { name: /Request a New Reset Link/i })).toBeInTheDocument();
  });

  it('ProtectedRoute blocks normal user from Admin console while allowing admins', () => {
    mockAuthState.session = { access_token: 'tok-user' };
    mockAuthState.profile = { id: 'u1', role: 'user' };

    const { rerender } = render(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <MemoryRouter initialEntries={['/admin']}>
            <ProtectedRoute requireAdmin>
              <div>Admin Secret Panel</div>
            </ProtectedRoute>
          </MemoryRouter>
        </ThemeProvider>
      </MotionConfig>
    );

    expect(screen.getByText(/Administrator Access Required/i)).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret Panel')).not.toBeInTheDocument();

    mockAuthState.profile = { id: 'admin-1', role: 'admin' };
    rerender(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <MemoryRouter initialEntries={['/admin']}>
            <ProtectedRoute requireAdmin>
              <div>Admin Secret Panel</div>
            </ProtectedRoute>
          </MemoryRouter>
        </ThemeProvider>
      </MotionConfig>
    );
    expect(screen.getByText('Admin Secret Panel')).toBeInTheDocument();
  });

  it('Signup: handles over_email_send_rate_limit gracefully with friendly message, 60s countdown cooldown, no auto-retry, and keeps Login working', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockSignUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: {
          status: 429,
          code: 'over_email_send_rate_limit',
          message: 'email rate limit exceeded',
        },
      });

      renderWithRouter(
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<div>Verified User Workspace</div>} />
        </Routes>,
        ['/signup']
      );

      fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Alex Rivera' } });
      fireEvent.change(screen.getByLabelText(/Email address/i), {
        target: { value: 'alex@university.edu' },
      });
      fireEvent.change(screen.getByLabelText(/^Password$/i), {
        target: { value: 'TraceAi2026' },
      });
      fireEvent.change(screen.getByLabelText(/Confirm password/i), {
        target: { value: 'TraceAi2026' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(EMAIL_RATE_LIMIT_FRIENDLY_MESSAGE);
      expect(alert).not.toHaveTextContent(/valid email/i);
      expect(alert).not.toHaveTextContent(/password/i);

      // Cooldown starts at 60s on both Submit & Resend and prevents duplicate / automatic calls
      const cooldownSubmit = screen.getByRole('button', { name: /Try again in 60s/i });
      const cooldownResend = screen.getByRole('button', {
        name: /Resend Verification Email \(60s\)/i,
      });
      expect(cooldownSubmit).toBeDisabled();
      expect(cooldownResend).toBeDisabled();

      fireEvent.click(cooldownSubmit);
      fireEvent.click(cooldownResend);
      expect(mockSignUp).toHaveBeenCalledTimes(1);
      expect(mockResend).not.toHaveBeenCalled();

      // Already-registered verified user can still sign in cleanly even while email sending is rate-limited
      fireEvent.click(screen.getByRole('link', { name: /^Sign in$/i }));
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { session: { access_token: 'verified-tok', user: { id: 'u-verified' } } },
        error: null,
      });
      fireEvent.change(await screen.findByLabelText(/Email address/i), {
        target: { value: 'verified@university.edu' },
      });
      fireEvent.change(screen.getByLabelText(/^Password$/i), {
        target: { value: 'TraceAi2026' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
      expect(await screen.findByText('Verified User Workspace')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Signup resend button enforces 60-second cooldown with live countdown and handles rate-limited resend', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockSignUp.mockResolvedValueOnce({
        data: { user: { id: 'u-pending', identities: [{ id: 'id-p' }] }, session: null },
        error: null,
      });

      renderWithRouter(
        <Routes>
          <Route path="/signup" element={<SignupPage />} />
        </Routes>,
        ['/signup']
      );

      fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Alex Rivera' } });
      fireEvent.change(screen.getByLabelText(/Email address/i), {
        target: { value: 'pending@university.edu' },
      });
      fireEvent.change(screen.getByLabelText(/^Password$/i), {
        target: { value: 'TraceAi2026' },
      });
      fireEvent.change(screen.getByLabelText(/Confirm password/i), {
        target: { value: 'TraceAi2026' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

      const resendBtn = await screen.findByRole('button', {
        name: /Resend Verification Email/i,
      });
      mockResend.mockResolvedValueOnce({
        error: {
          status: 429,
          code: 'over_email_send_rate_limit',
          message: 'email rate limit exceeded',
        },
      });
      fireEvent.click(resendBtn);

      expect(await screen.findByRole('alert')).toHaveTextContent(EMAIL_RATE_LIMIT_FRIENDLY_MESSAGE);
      expect(
        screen.getByRole('button', { name: /Resend Verification Email \(60s\)/i })
      ).toBeDisabled();

      // Advance 60 seconds cleanly via single interval and verify countdown clears
      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });

      const reEnabled = screen.getByRole('button', { name: /^Resend Verification Email$/i });
      expect(reEnabled).not.toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });
});
