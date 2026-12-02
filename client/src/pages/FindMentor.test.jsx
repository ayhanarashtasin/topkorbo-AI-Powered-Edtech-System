import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import english from '../../public/locales/en.json';
import { LanguageContext } from '../context/LanguageContext';
import { fetchMentorProfile, fetchMentors, sendMentorRequest } from '../services/mentorApi';
import FindMentor from './FindMentor';

vi.mock('../components/layout/Sidebar', () => ({ default: () => null }));
vi.mock('../services/mentorApi', () => ({
  fetchMentors: vi.fn(),
  fetchMentorProfile: vi.fn(),
  sendMentorRequest: vi.fn(),
  submitMentorReview: vi.fn()
}));

const available = { _id: 'a', name: 'Mira Khan', universityName: 'University A', connectionStatus: 'none' };
const connected = { _id: 'b', name: 'Jamil Roy', universityName: 'University B', connectionStatus: 'accepted' };

function renderDirectory(query = '') {
  const t = (key, params = {}) => english[key].replace(/\{(\w+)\}/g, (_, name) => params[name]);
  return render(
    <LanguageContext.Provider value={{ language: 'en', t }}>
      <MemoryRouter initialEntries={[`/student/find-mentor${query}`]}><FindMentor /></MemoryRouter>
    </LanguageContext.Provider>
  );
}

beforeEach(() => {
  localStorage.setItem('topkorbo_token', 'test-session');
  fetchMentors.mockResolvedValue([available, connected]);
  fetchMentorProfile.mockImplementation(async (id) => id === available._id ? available : connected);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
});

describe('Find a mentor', () => {
  it('offers sign-in with the directory query when the session expires', async () => {
    fetchMentors.mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { status: 401 }));
    renderDirectory('?q=physics');

    const signIn = await screen.findByRole('link', { name: 'Sign in' });
    expect(new URL(signIn.href).searchParams.get('returnTo')).toBe('/student/find-mentor?q=physics');
    expect(screen.queryByText(/mentors? found/i)).not.toBeInTheDocument();
  });

  it('keeps every university available on a filtered deep link', async () => {
    renderDirectory('?university=University+A');

    await screen.findByRole('article', { name: 'Mira Khan' });
    expect(screen.queryByRole('article', { name: 'Jamil Roy' })).not.toBeInTheDocument();

    const university = screen.getByLabelText('University');
    expect(within(university).getByRole('option', { name: 'University B' })).toBeInTheDocument();
    fireEvent.change(university, { target: { value: 'University B' } });
    expect(screen.getByRole('article', { name: 'Jamil Roy' })).toBeInTheDocument();
    expect(fetchMentors).toHaveBeenCalledTimes(1);
  });

  it('keeps the review draft and leaves a dismissed profile closed when a request completes', async () => {
    let resolveRequest;
    sendMentorRequest.mockReturnValue(new Promise((resolve) => { resolveRequest = resolve; }));
    fetchMentors.mockResolvedValueOnce([available, connected])
      .mockResolvedValue([{ ...available, connectionStatus: 'pending' }, connected]);
    renderDirectory();

    const jamil = await screen.findByRole('button', { name: 'View profile for Jamil Roy' });
    fireEvent.click(jamil);
    fireEvent.change(screen.getByRole('textbox', { name: 'What should other students know?' }), {
      target: { value: 'Helpful feedback on study plans.' }
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(jamil);
    expect(screen.getByRole('textbox', { name: 'What should other students know?' })).toHaveValue('Helpful feedback on study plans.');
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'View profile for Mira Khan' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Send request' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await act(async () => resolveRequest({ status: 'pending' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const card = within(screen.getByRole('article', { name: 'Mira Khan' }));
    expect(card.getByText('Request pending')).toBeInTheDocument();
    expect(card.getAllByRole('button')).toHaveLength(1);
  });
});
