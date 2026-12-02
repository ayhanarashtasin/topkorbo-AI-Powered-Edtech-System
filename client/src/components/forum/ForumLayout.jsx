/**
 * ForumLayout - Persistent chrome for the community section.
 *
 * Provides the top navigation bar (branding, global search, quick-action
 * links) and renders child routes via <Outlet/>.
 */
import { useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  HiOutlineBookmark,
  HiOutlinePlus,
  HiOutlineSearch,
  HiOutlineUserCircle,
  HiOutlineX
} from 'react-icons/hi';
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
  const searchInputRef = useRef(null);

  /** Submit the search form and navigate to the search results page. */
  function onSearch(event) {
    event.preventDefault();
    const nextQuery = query.trim();
    if (!nextQuery) return;
    navigate(`/forum/search?q=${encodeURIComponent(nextQuery)}`);
  }

  function clearSearch() {
    setQuery('');
    searchInputRef.current?.focus();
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

  const isBookmarksActive = location.pathname.startsWith('/forum/bookmarks');
  const isProfileActive = Boolean(user?._id && location.pathname.startsWith(`/forum/u/${user._id}`));

  return (
    <div className="forum-shell">
      <a className="forum-skip-link" href="#forum-main-content">{t('forum.home.skip')}</a>
      <Sidebar activeTab={activeTab} user={user} />

      <div className="forum-main">
        <div className="forum-header-sticky">
          <header className="forum-header">
            <Link className="forum-header__identity" to="/forum" aria-label={t('forum.home.identity')}>
              {t('db.menu.forum')}
            </Link>

            <form className="forum-search" onSubmit={onSearch} role="search">
              <label className="forum-visually-hidden" htmlFor="forum-global-search">
                {t('forum.search_placeholder')}
              </label>
              <HiOutlineSearch className="forum-search__icon" size={18} aria-hidden="true" />
              <input
                ref={searchInputRef}
                id="forum-global-search"
                name="forum-search"
                type="search"
                enterKeyHint="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('forum.search_placeholder') || 'Search the community'}
                autoComplete="off"
              />
              {query ? (
                <button
                  type="button"
                  className="forum-search__clear"
                  onClick={clearSearch}
                  aria-label={t('forum.home.clear_search') || 'Clear search'}
                >
                  <HiOutlineX size={16} aria-hidden="true" />
                </button>
              ) : null}
            </form>

            <nav className="forum-header__actions" aria-label={t('forum.home.shortcuts')}>
              <NotificationBell />
              <Link
                className={`forum-icon-btn ${isBookmarksActive ? 'forum-icon-btn--active' : ''}`}
                to="/forum/bookmarks"
                aria-label={t('forum.bookmarks') || 'Saved discussions'}
                aria-current={isBookmarksActive ? 'page' : undefined}
                title={t('forum.bookmarks') || 'Saved discussions'}
              >
                <HiOutlineBookmark size={18} aria-hidden="true" />
              </Link>
              {user ? (
                <Link
                  className={`forum-icon-btn ${isProfileActive ? 'forum-icon-btn--active' : ''}`}
                  to={`/forum/u/${user._id}`}
                  aria-label={t('forum.profile') || 'Your community profile'}
                  aria-current={isProfileActive ? 'page' : undefined}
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
        </div>

        <main id="forum-main-content" className="forum-content" tabIndex="-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
