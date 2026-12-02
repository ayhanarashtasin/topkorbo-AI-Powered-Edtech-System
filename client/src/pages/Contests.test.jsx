import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Contests from './Contests';
import { getGlobalLeaderboard } from '../services/contestApi';

vi.mock('../components/layout/Sidebar', () => ({ default: () => null }));
vi.mock('../hooks/useYoloProctor', () => ({
  preloadYoloProctorModel: vi.fn().mockResolvedValue(undefined)
}));
vi.mock('../hooks/useLanguage', () => ({
  useLanguage: () => ({ language: 'en', t: (k) => k })
}));
vi.mock('../services/contestApi', () => ({
  getGlobalLeaderboard: vi.fn()
}));
vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() }
}));

const SAMPLE_CONTESTS = [
  {
    _id: 'c-upcoming',
    name: 'BUET Weekly Round #18',
    level: 'admission',
    admissionType: 'engineering',
    admissionSubtype: 'science',
    questionType: 'mcq',
    date: '2099-05-15',
    startTime: { hour: 8, minute: 0, period: 'PM', timezone: 'Asia/Dhaka' },
    duration: { hours: 1, minutes: 30 },
    creator: { name: 'Dr. Kamal Hossain' },
    hasRegistered: false,
    hasParticipated: false
  },
  {
    _id: 'c-past',
    name: 'HSC Physics Sprint #4',
    level: 'hsc',
    subjects: ['Physics'],
    questionType: 'mcq',
    date: '2024-03-10',
    startTime: { hour: 7, minute: 0, period: 'PM', timezone: 'Asia/Dhaka' },
    duration: { hours: 1, minutes: 0 },
    creator: { name: 'Nadia Rahman' },
    hasRegistered: true,
    hasParticipated: true
  }
];

const SAMPLE_LEADERBOARD = {
  leaderboard: [
    { _id: 'u1', rank: 1, name: 'Tariq Hasan', contestPoints: 1480, rating: 1920, rankTitle: 'Candidate Master', contestsPlayed: 11 },
    { _id: 'me-1', rank: 2, name: 'Rafiq Ahmed', contestPoints: 1240, rating: 1680, rankTitle: 'Expert', contestsPlayed: 8 }
  ],
  me: { _id: 'me-1', rank: 2, contestPoints: 1240, rating: 1680, rankTitle: 'Expert', contestsPlayed: 8 }
};

function makeFetchMock({ contestsResponse } = {}) {
  return vi.fn(async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/me')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            name: 'Rafiq Ahmed',
            email: 'rafiq@example.com',
            role: 'student',
            collegeName: 'Notre Dame College',
            hscBatch: 'HSC 2026',
            phoneNumber: '01700000000'
          }
        })
      };
    }
    if (target.endsWith('/contests/upcoming')) {
      if (contestsResponse) return contestsResponse();
      return { ok: true, status: 200, json: async () => ({ success: true, data: SAMPLE_CONTESTS }) };
    }
    if (target.endsWith('/contests/c-upcoming/register') && options.method === 'POST') {
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }
    if (target.endsWith('/contests/c-past/result')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            userResult: {
              score: 26,
              totalQuestions: 30,
              percentage: 87,
              rank: 4,
              timeTakenSeconds: 1845,
              pointsEarned: 180,
              ratingDelta: 42,
              newRating: 1680
            },
            leaderboard: {
              first: 'Tariq Hasan',
              second: 'Maliha Chowdhury',
              third: 'Arif Islam'
            }
          }
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({ success: false }) };
  });
}

describe('Contests page', () => {
  const originalFetch = globalThis.fetch;
  const originalShowModal = HTMLDialogElement.prototype.showModal;
  const originalClose = HTMLDialogElement.prototype.close;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('topkorbo_token', 'test-token');
    localStorage.setItem('topkorbo_name', 'Rafiq Ahmed');
    localStorage.setItem('topkorbo_email', 'rafiq@example.com');
    localStorage.setItem('topkorbo_phoneNumber', '01700000000');
    localStorage.setItem('topkorbo_collegeName', 'Notre Dame College');
    localStorage.setItem('topkorbo_hscBatch', 'HSC 2026');

    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute('open');
    };

    getGlobalLeaderboard.mockResolvedValue(SAMPLE_LEADERBOARD);
    globalThis.fetch = makeFetchMock();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLDialogElement.prototype.close = originalClose;
    vi.clearAllMocks();
  });

  it('renders semantic heading hierarchy, KPI strip, spotlight + podium bento, and toggles leaderboard metric', async () => {
    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Contests' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((el) => el.textContent)).toEqual([
      'Live and upcoming',
      'Global leaderboard',
      'Past contests'
    ]);

    const spotlight = await screen.findByRole('article', { name: 'Featured contest' });
    expect(within(spotlight).getByText('BUET Weekly Round #18')).toBeInTheDocument();
    expect(within(spotlight).getByRole('button', { name: 'Register now — BUET Weekly Round #18' })).toBeInTheDocument();

    const podium = screen.getByRole('complementary', { name: 'Top standings' });
    expect(within(podium).getByText('Tariq Hasan')).toBeInTheDocument();
    expect(within(podium).getByRole('link', { name: 'Full list' })).toBeInTheDocument();

    expect(screen.getByText('Global rank')).toBeInTheDocument();
    expect(screen.getByText('Elo rating')).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /BUET Weekly Round #18/ })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /HSC Physics Sprint #4/ })).toBeInTheDocument();
    expect(screen.getByText('Standing')).toBeInTheDocument();

    const byRating = screen.getByRole('button', { name: 'By rating' });
    fireEvent.click(byRating);
    await waitFor(() => expect(getGlobalLeaderboard).toHaveBeenCalledWith('rating', 50));
    expect(byRating).toHaveAttribute('aria-pressed', 'true');
  });

  it('validates registration inline, shows contest context in dialogs, and restores focus to the updated row', async () => {
    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    const registerBtn = await screen.findByRole('button', { name: 'Register — BUET Weekly Round #18' });
    fireEvent.click(registerBtn);

    const regDialog = screen.getByRole('dialog', { name: 'Contest registration' });
    expect(within(regDialog).getByText('BUET Weekly Round #18')).toBeInTheDocument();

    const nameInput = within(regDialog).getByLabelText('Full name');
    const batchSelect = within(regDialog).getByLabelText('HSC batch');
    expect(nameInput).toHaveValue('Rafiq Ahmed');
    expect(batchSelect.tagName).toBe('SELECT');
    expect(batchSelect).toHaveValue('HSC 2026');

    fireEvent.change(nameInput, { target: { value: '' } });
    fireEvent.click(within(regDialog).getByRole('button', { name: 'Confirm registration' }));
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(within(regDialog).getByText('Enter your full name')).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Rafiq Ahmed' } });
    fireEvent.click(within(regDialog).getByRole('button', { name: 'Confirm registration' }));

    await waitFor(() => expect(screen.getByText('Registered')).toBeInTheDocument());
    expect(screen.getByText('Seat confirmed')).toBeInTheDocument();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('rowheader', { name: /BUET Weekly Round #18/ }));
    });

    const viewResultBtn = screen.getByRole('button', { name: 'View result — HSC Physics Sprint #4' });
    fireEvent.click(viewResultBtn);

    const resultDialog = await screen.findByRole('dialog', { name: 'Contest result' });
    expect(within(resultDialog).getByText('HSC Physics Sprint #4')).toBeInTheDocument();
    expect(within(resultDialog).getByText('26 / 30')).toBeInTheDocument();
    expect(within(resultDialog).getByText('+42 (1,680)')).toBeInTheDocument();
    expect(within(resultDialog).getByText('Tariq Hasan')).toBeInTheDocument();
  });

  it('discloses top 10 leaderboard rows first and expands on demand', async () => {
    const twelveRows = Array.from({ length: 12 }, (_, idx) => ({
      _id: `u-${idx + 1}`,
      rank: idx + 1,
      name: `Participant ${idx + 1}`,
      contestPoints: 2000 - idx * 50,
      rating: 1900 - idx * 20,
      rankTitle: 'Expert',
      contestsPlayed: 5
    }));
    getGlobalLeaderboard.mockResolvedValue({ leaderboard: twelveRows, me: twelveRows[11] });

    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    expect(await screen.findByText('Participant 10')).toBeInTheDocument();
    expect(screen.queryByText('Participant 11')).not.toBeInTheDocument();

    const expandBtn = screen.getByRole('button', { name: 'Show all 12 participants' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandBtn);

    expect(screen.getByText('Participant 12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show top 10' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('distinguishes filtered-empty states from true-empty states with clear next actions', async () => {
    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    expect(await screen.findByRole('rowheader', { name: /BUET Weekly Round #18/ })).toBeInTheDocument();
    const [upcomingSearch] = screen.getAllByLabelText('Search contests');
    fireEvent.change(upcomingSearch, { target: { value: 'nonexistent' } });

    expect(screen.getByText('No contests match these filters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('rowheader', { name: /BUET Weekly Round #18/ })).toBeInTheDocument();

    cleanup();
    globalThis.fetch = makeFetchMock({
      contestsResponse: () => ({ ok: true, status: 200, json: async () => ({ success: true, data: [] }) })
    });

    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    const mockTestLink = await screen.findByRole('link', { name: 'Try a mock test' });
    expect(mockTestLink).toHaveAttribute('href', '/mock-test');
    expect(screen.getByRole('link', { name: 'Start a mock test' })).toHaveAttribute('href', '/mock-test');
  });

  it('shows inline error recovery with Retry for failed contests and leaderboard requests', async () => {
    let contestCalls = 0;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = makeFetchMock({
      contestsResponse: () => {
        contestCalls += 1;
        if (contestCalls === 1) {
          return { ok: false, status: 500, json: async () => ({ success: false, message: 'Server error' }) };
        }
        return { ok: true, status: 200, json: async () => ({ success: true, data: SAMPLE_CONTESTS }) };
      }
    });
    getGlobalLeaderboard
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(SAMPLE_LEADERBOARD);

    render(
      <MemoryRouter>
        <Contests />
      </MemoryRouter>
    );

    expect(await screen.findAllByText('Could not load contests')).toHaveLength(2);
    expect(await screen.findByText('Could not load the leaderboard')).toBeInTheDocument();

    const [retryContestsBtn] = screen.getAllByRole('button', { name: 'Retry loading contests' });
    fireEvent.click(retryContestsBtn);
    expect(await screen.findByRole('rowheader', { name: /BUET Weekly Round #18/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry loading leaderboard' }));
    const podium = screen.getByRole('complementary', { name: 'Top standings' });
    expect(await within(podium).findByText('Tariq Hasan')).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
