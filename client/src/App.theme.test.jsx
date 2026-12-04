import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

let testRoute = '/';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    BrowserRouter: ({ children }) => (
      <actual.MemoryRouter initialEntries={[testRoute]}>{children}</actual.MemoryRouter>
    )
  };
});

vi.mock('./context/LanguageContext', () => ({
  LanguageProvider: ({ children }) => children
}));
vi.mock('./hooks/useLanguage', () => ({
  useLanguage: () => ({ language: 'en', loading: false, t: (k) => k })
}));
vi.mock('./components/layout/Sidebar', () => ({
  default: () => null,
  PersistentSidebarContext: { Provider: ({ children }) => children }
}));
vi.mock('./components/settings/PlanPanel', () => ({ default: () => null }));
vi.mock('./components/layout/Navbar', () => ({ default: () => null }));
vi.mock('./components/layout/Footer', () => ({ default: () => null }));
vi.mock('./components/system/BackendStatusBanner', () => ({ default: () => null }));
vi.mock('./components/notifications/GlobalNotificationListener', () => ({ default: () => null }));
vi.mock('./pages/LandingPage', () => ({ default: () => <div data-testid="landing" /> }));
vi.mock('./utils/lazyWithRetry', () => ({
  default: () => () => <div data-testid="lazy-route" />
}));

import App from './App';
import Setting from './pages/Setting';
import {
  COLOR_SCHEME_STORAGE_KEY,
  applyColorScheme,
  getStoredColorScheme,
  setColorSchemePreference
} from './utils/studentMotion';

describe('App student theme root attributes', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    document.head.querySelector('meta[name="color-scheme"]')?.remove();
    delete document.documentElement.dataset.studentPanel;
    delete document.documentElement.dataset.tutorPanel;
    document.documentElement.removeAttribute('data-student-study');
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
    cleanup();
    localStorage.clear();
    document.head.querySelector('meta[name="color-scheme"]')?.remove();
    delete document.documentElement.dataset.studentPanel;
    delete document.documentElement.dataset.tutorPanel;
    document.documentElement.removeAttribute('data-student-study');
  });

  it('applies data-student-panel uniformly across all student routes without data-student-study', () => {
    for (const route of ['/dashboard', '/forum', '/forum/compose', '/study-routine', '/setting', '/qbank', '/ielts-prep/listening']) {
      testRoute = route;
      const { unmount } = render(<App />);
      expect(document.documentElement.dataset.studentPanel, route).toBe('true');
      expect(document.documentElement.hasAttribute('data-student-study'), route).toBe(false);
      unmount();
    }
  });

  it('keeps data-student-panel unset on landing page and for mentor accounts', () => {
    testRoute = '/';
    const landing = render(<App />);
    expect(document.documentElement.dataset.studentPanel).toBeUndefined();
    landing.unmount();

    localStorage.setItem('topkorbo_role', 'tutor');
    testRoute = '/study-routine';
    const mentor = render(<App />);
    expect(document.documentElement.dataset.studentPanel).toBeUndefined();
    mentor.unmount();
  });

  it('gives teacher and mentor accounts the tutor panel root instead of the student one', () => {
    for (const role of ['teacher', 'tutor']) {
      localStorage.setItem('topkorbo_role', role);
      for (const route of ['/dashboard', '/upload-question', '/make-contest-question/next-two', '/cheating-verify', '/mentor/live-class', '/teacher', '/forum']) {
        testRoute = route;
        const { unmount } = render(<App />);
        expect(document.documentElement.dataset.tutorPanel, `${role} ${route}`).toBe('true');
        expect(document.documentElement.dataset.studentPanel, `${role} ${route}`).toBeUndefined();
        unmount();
      }
    }

    localStorage.setItem('topkorbo_role', 'teacher');
    testRoute = '/pricing';
    const pricing = render(<App />);
    expect(document.documentElement.dataset.tutorPanel).toBeUndefined();
    pricing.unmount();

    localStorage.setItem('topkorbo_role', 'student');
    testRoute = '/dashboard';
    const student = render(<App />);
    expect(document.documentElement.dataset.tutorPanel).toBeUndefined();
    expect(document.documentElement.dataset.studentPanel).toBe('true');
    student.unmount();
  });

  it('persists light/dark overrides, clears storage for system, and syncs across tabs', () => {
    expect(getStoredColorScheme()).toBe('system');
    expect(applyColorScheme('system')).toBe('light dark');

    setColorSchemePreference('dark');
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('dark');

    setColorSchemePreference('light');
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('light');
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('light');

    setColorSchemePreference('system');
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBeNull();
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('light dark');

    testRoute = '/dashboard';
    const view = render(<App />);
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, 'dark');
    fireEvent(window, new StorageEvent('storage', { key: COLOR_SCHEME_STORAGE_KEY }));
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('dark');
    view.unmount();
  });

  it('renders Appearance selector in Settings for students, keeps override on OS change, and hides it for mentor/admin', () => {
    const listeners = new Set();
    let osDark = false;
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      media: query,
      get matches() {
        return osDark;
      },
      addEventListener: (_type, fn) => listeners.add(fn),
      removeEventListener: (_type, fn) => listeners.delete(fn)
    }));

    const student = render(
      <MemoryRouter initialEntries={['/setting']}>
        <Setting />
      </MemoryRouter>
    );

    const radios = screen.getAllByRole('radio');
    expect(radios.map((el) => el.value)).toEqual(['light', 'dark', 'system']);
    expect(screen.getByDisplayValue('system')).toBeChecked();
    expect(screen.getByText('settings.appearance.currently_light')).toBeInTheDocument();

    fireEvent.click(screen.getByDisplayValue('dark'));
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('dark');

    // Flip OS preference to dark -> System hint updates without erasing explicit override
    act(() => {
      osDark = true;
      listeners.forEach((fn) => fn({ matches: true }));
    });
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByText('settings.appearance.currently_dark')).toBeInTheDocument();

    fireEvent.click(screen.getByDisplayValue('system'));
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBeNull();
    expect(document.head.querySelector('meta[name="color-scheme"]')?.content).toBe('light dark');
    student.unmount();

    for (const role of ['tutor', 'admin']) {
      localStorage.setItem('topkorbo_role', role);
      const nonStudent = render(
        <MemoryRouter initialEntries={['/setting']}>
          <Setting />
        </MemoryRouter>
      );
      expect(screen.queryByDisplayValue('dark'), role).toBeNull();
      nonStudent.unmount();
    }
  });
});
