import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  ContestRatingSection,
  DailyProgressSection,
  PracticeFocusSection,
  StudentProfileSection
} from './StudentDashboardSections';
import { buildStudentAnalytics, computeActivitySummary } from '../../utils/dashboardAnalytics';

vi.mock('../../hooks/useLanguage', () => ({
  useLanguage: () => ({
    language: 'en',
    t: (key) => ({
      'dashboard.study_progress': 'Study progress',
      'dashboard.rating': 'Contest rating',
      'dashboard.points': 'Contest points',
      'dashboard.problems_solved': 'Problems solved',
      'dashboard.streak': 'Study streak',
      'dashboard.cta.mock_test': 'Start mock test',
      'dashboard.cta.contests': 'Browse contests',
      'dashboard.cta.qbank': 'Practice QBank',
      'dashboard.cta.history': 'Full history',
      'dashboard.rating_history': 'Contest rating history',
      'dashboard.rating_description': 'Each point shows your Elo rating after a rated contest',
      'dashboard.rating_empty': 'Your Elo rating curve appears after your first rated contest',
      'dashboard.recent_contests': 'Recent contests',
      'dashboard.inspect_contest': 'Inspect a contest',
      'dashboard.inspect_day': 'Inspect a day',
      'dashboard.subject_focus': 'Subject mastery',
      'dashboard.subject_focus_desc': 'Accuracy across your practiced subjects',
      'dashboard.recent_sessions': 'Recent sessions',
      'dashboard.practice_empty': 'Complete a practice session or mock test to unlock subject insights',
      'dashboard.daily_practice': 'Daily practice',
      'dashboard.daily_description': 'Problems solved each day over the past year',
      'dashboard.progress_unavailable': 'Progress unavailable',
      'dashboard.progress_loading': 'Loading progress…',
      'common.retry': 'Retry'
    }[key] || key)
  })
}));

const sampleHistory = [
  {
    contestName: 'BUET Weekly Round #11',
    date: '2026-11-12T12:00:00Z',
    rank: 42,
    participants: 320,
    oldRating: 1500,
    newRating: 1568,
    delta: 68
  },
  {
    contestName: 'HSC Physics Sprint #4',
    date: '2026-11-26T12:00:00Z',
    rank: 18,
    participants: 410,
    oldRating: 1568,
    newRating: 1642,
    delta: 74
  }
];

const samplePracticeStats = {
  status: 'ready',
  retry: vi.fn(),
  data: {
    overall: {
      totalAttempts: 12,
      attemptedQuestions: 150,
      correctQuestions: 124,
      accuracy: 0.826,
      totalTimeSeconds: 5400
    },
    bySubject: [
      { _id: 'Physics', attempts: 60, attempted: 60, correct: 51, accuracy: 0.85 },
      { _id: 'Chemistry', attempts: 45, attempted: 45, correct: 28, accuracy: 0.62 },
      { _id: 'Higher Math', attempts: 45, attempted: 45, correct: 19, accuracy: 0.42 }
    ],
    recent: [
      {
        _id: 'a1',
        mode: 'mock_test',
        title: 'Physics 1st Paper Mock',
        marks: { percentage: 84 },
        createdAt: '2026-12-01T10:00:00Z'
      }
    ]
  }
};

describe('StudentDashboardSections', () => {
  it('computes active streak with yesterday grace and active-day totals', () => {
    const analytics = buildStudentAnalytics([
      { date: '2026-08-04', solved: 2 },
      { date: '2026-08-05', solved: 4 },
      { date: '2026-08-06', solved: 1 }
    ], new Date(2026, 7, 7));

    expect(computeActivitySummary(analytics.weeks)).toEqual({
      currentStreak: 3,
      activeDaysLastYear: 3
    });
  });

  it('renders masthead, quick actions, and 4 pastel KPI tiles with tier progress', () => {
    const analytics = buildStudentAnalytics([
      { date: '2026-08-06', solved: 3 },
      { date: '2026-08-07', solved: 5 }
    ], new Date(2026, 7, 7));

    render(
      <MemoryRouter>
        <StudentProfileSection
          user={{ name: 'Rafiq Ahmed', collegeName: 'Notre Dame College', hscBatch: '2026', avatar: '' }}
          practiceStats={samplePracticeStats}
          rating={{
            status: 'ready',
            retry: vi.fn(),
            data: { current: 1642, max: 1710, contestPoints: 420, contestsPlayed: 6, history: sampleHistory }
          }}
          activity={{ status: 'ready', retry: vi.fn(), data: { days: [] } }}
          analytics={analytics}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Study progress' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start mock test' })).toHaveAttribute('href', '/mock-test');
    expect(screen.getByRole('link', { name: 'Browse contests' })).toHaveAttribute('href', '/contests');
    expect(screen.getByText('1,642')).toBeInTheDocument();
    expect(screen.getByText('258 pts to Candidate Master')).toBeInTheDocument();
    expect(screen.getByText('2d')).toBeInTheDocument();
    expect(screen.getByText('1h 30m logged')).toBeInTheDocument();
  });

  it('syncs selected contest between chart inspector and clickable recent contest buttons', () => {
    render(
      <MemoryRouter>
        <ContestRatingSection
          rating={{
            status: 'ready',
            retry: vi.fn(),
            data: { current: 1642, max: 1642, history: sampleHistory }
          }}
        />
      </MemoryRouter>
    );

    const earlierButton = screen.getByRole('button', { name: /BUET Weekly Round #11/i });
    expect(earlierButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(earlierButton);
    expect(earlierButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Inspect a contest')).toHaveValue('0');
  });

  it('shows subject mastery bands, recent sessions, and error retry controls', () => {
    const retry = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <PracticeFocusSection practiceStats={samplePracticeStats} />
      </MemoryRouter>
    );

    expect(screen.getByText('Physics')).toBeInTheDocument();
    expect(screen.getByText('Strong')).toBeInTheDocument();
    expect(screen.getByText('Needs focus')).toBeInTheDocument();
    expect(screen.getByText('Physics 1st Paper Mock')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full history' })).toHaveAttribute('href', '/practice-history');

    rerender(
      <MemoryRouter>
        <PracticeFocusSection practiceStats={{ status: 'error', data: null, retry }} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry Subject mastery' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders accessible daily practice calendar and record table', () => {
    const analytics = buildStudentAnalytics([
      { date: '2026-08-07', solved: 4 }
    ], new Date(2026, 7, 7));

    render(
      <MemoryRouter>
        <DailyProgressSection
          analytics={analytics}
          activity={{ status: 'ready', retry: vi.fn(), data: { days: [{ date: '2026-08-07', solved: 4 }] } }}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('region', { name: 'Practice record' })).toBeInTheDocument();
    expect(screen.getByText('4 problems solved')).toBeInTheDocument();
    expect(screen.getByLabelText('Inspect a day')).toHaveValue('2026-08-07');
  });
});
