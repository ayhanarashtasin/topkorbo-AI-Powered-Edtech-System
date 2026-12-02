/**
 * ForumLayout - Persistent chrome for the community section.
 *
 * Provides the top navigation bar (branding, global search, quick-action
 * links) and renders child routes via <Outlet/>. The sidebar is rendered
 * alongside the main content area so navigation remains accessible while
 * browsing different forum views.
 *
 */
import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { HiOutlineBookmark, HiOutlinePlus, HiOutlineSearch, HiOutlineUserCircle } from 'react-icons/hi';
import Sidebar from '../layout/Sidebar';
import NotificationBell from './NotificationBell';
import { useForum } from '../../context/ForumContext';
import { useLanguage } from '../../hooks/useLanguage';
import '../../styles/forum.css';

export default function ForumLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useForum();
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  /** Submit the search form and navigate to the search results page. */
  function onSearch(event) {
    event.preventDefault();
    const nextQuery = query.trim();
    if (!nextQuery) return;
    navigate(`/forum/search?q=${encodeURIComponent(nextQuery)}`);
  }

  /**
   * Derive the active sidebar tab from the current URL so the sidebar can
   * visually highlight the matching link without extra state management.
   */
  const activeTab = (() => {
    if (location.pathname.startsWith('/forum/compose')) return 'compose';
    if (location.pathname.startsWith('/forum/search')) return 'search';
    if (location.pathname.startsWith('/forum/bookmarks')) return 'bookmarks';
    if (location.pathname.startsWith('/forum/u/')) return 'profile';
    return 'forum';
  })();

  return (
    <div className="forum-shell">
      <a className="forum-skip-link" href="#forum-main-content">{t('forum.home.skip')}</a>
      <Sidebar activeTab={activeTab} user={user} />

      <div className="forum-main">
        {/* Top bar: brand identity, global search, and quick-action buttons. */}
        <header className="forum-header">
          <Link className="forum-header__identity" to="/forum" aria-label={t('forum.home.identity')}>
            {t('db.menu.forum')}
          </Link>

          {/* Global search: submits on Enter, navigates to /forum/search with the query. */}
          <form className="forum-search" onSubmit={onSearch} role="search">
            <label className="forum-visually-hidden" htmlFor="forum-global-search">
              {t('forum.search_placeholder')}
            </label>
            <HiOutlineSearch className="forum-search__icon" size={18} aria-hidden="true" />
            <input
              id="forum-global-search"
              name="forum-search"
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('forum.search_placeholder') || 'Search the community'}
              autoComplete="off"
            />
            <kbd aria-hidden="true" lang="en">Enter</kbd>
          </form>

          {/* Quick-action links: notifications, bookmarks, profile, and new post. */}
          <nav className="forum-header__actions" aria-label={t('forum.home.shortcuts')}>
            <NotificationBell />
            <Link
              className="forum-icon-btn"
              to="/forum/bookmarks"
              aria-label={t('forum.bookmarks') || 'Saved discussions'}
              title={t('forum.bookmarks') || 'Saved discussions'}
            >
              <HiOutlineBookmark size={18} aria-hidden="true" />
            </Link>
            {user ? (
              <Link
                className="forum-icon-btn"
                to={`/forum/u/${user._id}`}
                aria-label={t('forum.profile') || 'Your community profile'}
                title={t('forum.profile') || 'Your community profile'}
              >
                <HiOutlineUserCircle size={18} aria-hidden="true" />
              </Link>
            ) : null}
            <Link className="forum-compose-btn" to="/forum/compose">
              <HiOutlinePlus size={18} aria-hidden="true" />
              <span>{t('forum.compose') || 'New post'}</span>
            </Link>
          </nav>
        </header>

        {/* Main content area: child routes render here via React Router. */}
        <main id="forum-main-content" className="forum-content" tabIndex="-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
