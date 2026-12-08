import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from '../src/context/ThemeContext';
import { AuthProvider } from '../src/context/AuthContext';
import { Navbar } from '../src/components/Navbar';
import { LandingPage } from '../src/pages/LandingPage';
import { VisionLabPage } from '../src/pages/VisionLabPage';
import { ProtectedRoute } from '../src/components/ProtectedRoute';

describe('TRACE AI Frontend UI, Theme & Routing', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/reports/explorer')) {
        return {
          ok: true,
          json: async () => ({ success: true, data: [] }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            supabaseConfigured: false,
            supabaseAuthConfigured: false,
            storageConfigured: false,
            geminiConfigured: false,
            geminiModel: 'gemini-2.5-flash',
          },
        }),
      } as Response;
    });
  });

  it('defaults to light mode and persists dark/light toggle', async () => {
    render(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <Navbar />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
    expect(window.localStorage.getItem('trace_ai_theme')).toBe('light');

    const toggleBtn = screen.getByRole('button', { name: /switch to dark mode/i });
    fireEvent.click(toggleBtn);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('trace_ai_theme')).toBe('dark');

    const toggleBackBtn = screen.getByRole('button', { name: /switch to light mode/i });
    fireEvent.click(toggleBackBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('renders redesigned public landing page hero and required CTAs', async () => {
    render(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <LandingPage />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /LOST ISN'T\s*THE END\./i })
      ).toBeInTheDocument();
    });
    expect(screen.getAllByRole('link', { name: /Report Lost Item/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Explore Items/i })).toBeInTheDocument();
  });

  it('renders AI Vision Lab upload & config status cleanly', async () => {
    render(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <VisionLabPage />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /AI Vision Lab/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Drop an item photograph here/i)).toBeInTheDocument();
  });

  it('blocks protected route content when user is unauthenticated', async () => {
    render(
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/dashboard']}>
              <ProtectedRoute>
                <div>Secret Dashboard Content</div>
              </ProtectedRoute>
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    );

    await waitFor(() => {
      expect(screen.queryByText('Secret Dashboard Content')).not.toBeInTheDocument();
    });
  });
});
