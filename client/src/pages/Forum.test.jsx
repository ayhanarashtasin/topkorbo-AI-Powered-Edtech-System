import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import english from '../../public/locales/en.json';
import { LanguageContext } from '../context/LanguageContext';
import forumApi from '../services/forumApi';
import ForumLayout from '../components/forum/ForumLayout';
import Forum from './Forum';

vi.mock('../components/layout/Sidebar', () => ({ default: () => null }));
vi.mock('../components/forum/NotificationBell', () => ({ default: () => <div data-testid="notification-bell" /> }));
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockForumState = {
  user: { _id: 'user-1', name: 'Amina Rahman', username: 'amina', role: 'student' },
  categories: [
    { name: 'Physics', count: 12 },
    { name: 'Mathematics', count: 8 },
    { name: 'Chemistry', count: 5 },
    { name: 'Biology', count: 3 },
  ],
  notifications: [],
  unreadCount: 0,
  toggleReaction: vi.fn(),
  subscribeReaction: vi.fn(() => () => {}),
  toggleBookmark: vi.fn(),
  subscribePost: vi.fn(() => () => {}),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
};

vi.mock('../context/ForumContext', () => ({
  useForum: () => mockForumState,
}));

vi.mock('../services/forumApi', () => ({
  default: {
    feed: vi.fn(),
    categories: vi.fn(),
    deletePost: vi.fn(),
    createReport: vi.fn(),
  },
}));

const SAMPLE_POSTS = [
  {
    _id: 'post-q-1',
    type: 'question',
    category: 'Physics',
    title: 'Why does Gauss law still hold with an off-center charge?',
    contentHtml: '<p>Trying to build intuition beyond flux cancellation.</p>',
    tags: ['electrostatics', 'gauss'],
    author: {
      _id: 'user-1',
      name: 'Amina Rahman',
      username: 'amina',
      role: 'student',
      reputation: 42,
    },
    commentsCount: 4,
    reactionsCount: { like: 3, love: 1 },
    userReaction: null,
    bookmarked: false,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    _id: 'post-n-2',
    type: 'text',
    category: 'Mathematics',
    title: 'Integration by parts tabular shortcut notes',
    contentHtml: '<p>Quick recap table for LIATE priority.</p>',
    tags: ['calculus'],
    author: {
      _id: 'user-2',
      name: 'Tariq Hasan',
      username: 'tariq',
      forumRole: 'tutor',
      reputation: 120,
    },
    commentsCount: 7,
    reactionsCount: { like: 9, love: 2 },
    userReaction: null,
    bookmarked: true,
    createdAt: '2026-12-01T08:00:00.000Z',
  },
];

const t = (key, params = {}) => (
  english[key]
    ? english[key].replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? `{${name}}`))
    : key
);

function renderForum(initialEntry = '/forum', { withLayout = false } = {}) {
  const ui = withLayout ? (
    <Routes>
      <Route element={<ForumLayout />}>
        <Route path="/forum" element={<Forum />} />
      </Route>
    </Routes>
  ) : (
    <Forum />
  );

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LanguageContext.Provider value={{ language: 'en', t }}>
        {ui}
      </LanguageContext.Provider>
    </MemoryRouter>
  );
}

describe('Forum page redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = vi.fn(function showModal() {
        this.open = true;
      });
      HTMLDialogElement.prototype.close = vi.fn(function close() {
        this.open = false;
      });
    }

    mockForumState.toggleReaction.mockResolvedValue({
      counts: { like: 4, love: 1 },
      userReaction: 'like',
    });
    mockForumState.toggleBookmark.mockResolvedValue({ bookmarked: true });

    forumApi.categories.mockResolvedValue({
      success: true,
      data: mockForumState.categories,
    });
    forumApi.deletePost.mockResolvedValue({ success: true });
    forumApi.feed.mockImplementation(async ({ feed, category }) => {
      if (feed === 'trending' && (!category || category === 'All')) {
        return {
          success: true,
          data: [SAMPLE_POSTS[1], SAMPLE_POSTS[0]],
          nextCursor: null,
        };
      }
      const filtered = category && category !== 'All'
        ? SAMPLE_POSTS.filter((post) => post.category === category)
        : SAMPLE_POSTS;
      return {
        success: true,
        data: filtered,
        nextCursor: null,
      };
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders masthead summary, primary question CTA, feed posts, and trending rail', async () => {
    renderForum();

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });

    const statsSummary = document.querySelector('.forum-community-intro__stats');
    expect(statsSummary).not.toBeNull();
    expect(statsSummary.textContent).toMatch(/4/);
    expect(statsSummary.textContent).toMatch(/28/);

    const introCtas = document.querySelector('.forum-community-intro__actions');
    const askLink = within(introCtas).getByRole('link', { name: english['forum.home.ask_question'] });
    expect(askLink.getAttribute('href')).toBe('/forum/compose?type=question');

    const trendingList = document.querySelector('.forum-trending');
    expect(trendingList).not.toBeNull();
    expect(within(trendingList).getByText('01')).toBeInTheDocument();
    expect(within(trendingList).getByText('02')).toBeInTheDocument();
  });

  it('renders both question type badge and clickable category link without overwriting category', async () => {
    renderForum();

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });

    const questionArticle = within(feedResults).getByText(SAMPLE_POSTS[0].title).closest('article');
    expect(questionArticle).toHaveClass('forum-post--question');
    expect(within(questionArticle).getByText('Question')).toBeInTheDocument();

    const categoryLink = questionArticle.querySelector('.forum-post__category--link');
    expect(categoryLink).not.toBeNull();
    expect(categoryLink).toHaveTextContent('Physics');
    expect(categoryLink.getAttribute('href')).toBe('/forum?category=Physics');
  });

  it('switches feed tabs cleanly across Latest, Trending, Following, and Most Discussed', async () => {
    const user = userEvent.setup();
    renderForum();

    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenCalledWith(expect.objectContaining({ feed: 'latest' }));
    });

    const feedTabs = document.querySelector('.forum-feed-tabs');
    expect(within(feedTabs).queryByText(english['forum.feed.latest_description'])).toBeNull();
    expect(screen.getByText(english['forum.feed.latest_description'])).toBeInTheDocument();

    const trendingBtn = within(feedTabs).getByRole('button', { name: new RegExp(`^${english['forum.feed.trending']}$`, 'i') });
    const followingBtn = within(feedTabs).getByRole('button', { name: new RegExp(`^${english['forum.feed.following']}$`, 'i') });
    const discussedBtn = within(feedTabs).getByRole('button', { name: new RegExp(`^${english['forum.feed.discussed']}$`, 'i') });

    await user.click(trendingBtn);
    expect(trendingBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(english['forum.feed.trending_description'])).toBeInTheDocument();
    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenCalledWith(expect.objectContaining({ feed: 'trending' }));
    });

    await user.click(followingBtn);
    expect(followingBtn).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenCalledWith(expect.objectContaining({ feed: 'following' }));
    });

    await user.click(discussedBtn);
    expect(discussedBtn).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenCalledWith(expect.objectContaining({ feed: 'discussed' }));
    });
  });

  it('filters by topic chip, updates compose link, and clears active topic filter', async () => {
    const user = userEvent.setup();
    renderForum();

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[1].title)).toBeInTheDocument();
    });

    const topicsGroup = document.querySelector('.forum-categories');
    const physicsChip = within(topicsGroup).getByRole('button', { name: /Physics/i });
    await user.click(physicsChip);

    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenCalledWith(expect.objectContaining({ category: 'Physics' }));
    });

    const introCtas = document.querySelector('.forum-community-intro__actions');
    const askLink = within(introCtas).getByRole('link', { name: english['forum.home.ask_question'] });
    expect(askLink.getAttribute('href')).toBe('/forum/compose?type=question&category=Physics');

    const filterChip = document.querySelector('.forum-feed-board__filter-chip');
    expect(filterChip).not.toBeNull();
    await user.click(filterChip);

    await waitFor(() => {
      expect(forumApi.feed).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'All' }));
    });
  });

  it('triggers reactions and bookmarks optimistically', async () => {
    const user = userEvent.setup();
    renderForum();

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });

    const firstCard = within(feedResults).getByText(SAMPLE_POSTS[0].title).closest('article');
    const likeBtn = within(firstCard).getByRole('button', { name: /like/i });
    await user.click(likeBtn);

    expect(mockForumState.toggleReaction).toHaveBeenCalledWith({
      targetType: 'post',
      target: 'post-q-1',
      type: 'like',
    });

    const saveBtn = within(firstCard).getByRole('button', { name: /save discussion/i });
    await user.click(saveBtn);

    expect(mockForumState.toggleBookmark).toHaveBeenCalledWith('post-q-1');
  });

  it('supports keyboard navigation in overflow menu and inline delete confirmation', async () => {
    const user = userEvent.setup();
    renderForum();

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });

    const firstCard = within(feedResults).getByText(SAMPLE_POSTS[0].title).closest('article');
    const menuTrigger = within(firstCard).getByRole('button', { name: /more discussion actions/i });

    await user.click(menuTrigger);
    const menu = within(firstCard).getByRole('menu');
    expect(menu).toBeInTheDocument();

    const menuItems = within(menu).getAllByRole('menuitem');
    expect(menuItems.length).toBeGreaterThan(0);

    fireEvent.keyDown(firstCard.querySelector('.forum-post__menu'), { key: 'ArrowDown' });
    fireEvent.keyDown(firstCard.querySelector('.forum-post__menu'), { key: 'Escape' });
    expect(within(firstCard).queryByRole('menu')).toBeNull();

    await user.click(menuTrigger);
    const deleteItem = within(firstCard).getByRole('menuitem', { name: /delete post/i });
    await user.click(deleteItem);

    const confirmBox = firstCard.querySelector('.forum-post__delete-confirm');
    expect(confirmBox).not.toBeNull();

    const confirmDeleteBtn = within(confirmBox).getByRole('button', { name: /confirm delete/i });
    await user.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(forumApi.deletePost).toHaveBeenCalledWith('post-q-1');
    });
  });

  it('renders contextual empty state action when filtered topic has no posts and clear search in layout', async () => {
    const user = userEvent.setup();
    forumApi.feed.mockImplementation(async ({ feed, category }) => {
      if (feed === 'trending' && (!category || category === 'All')) {
        return { success: true, data: [], nextCursor: null };
      }
      return {
        success: true,
        data: category === 'Biology' ? [] : SAMPLE_POSTS,
        nextCursor: null,
      };
    });

    renderForum('/forum', { withLayout: true });

    const feedResults = document.getElementById('forum-feed-results');
    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });

    expect(document.querySelector('.forum-search kbd')).toBeNull();
    const searchInput = screen.getByRole('searchbox');
    await user.type(searchInput, 'vector');
    const clearSearchBtn = document.querySelector('.forum-search__clear');
    expect(clearSearchBtn).not.toBeNull();
    await user.click(clearSearchBtn);
    expect(searchInput.value).toBe('');

    const topicsGroup = document.querySelector('.forum-categories');
    await user.click(within(topicsGroup).getByRole('button', { name: /Biology/i }));

    await waitFor(() => {
      expect(within(feedResults).getByText(english['forum.home.empty'])).toBeInTheDocument();
    });

    const resetAction = document.querySelector('.forum-empty__action button');
    expect(resetAction).not.toBeNull();
    await user.click(resetAction);

    await waitFor(() => {
      expect(within(feedResults).getByText(SAMPLE_POSTS[0].title)).toBeInTheDocument();
    });
  });
});
