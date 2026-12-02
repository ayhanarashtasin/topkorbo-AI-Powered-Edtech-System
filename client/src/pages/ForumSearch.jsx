import { startTransition, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HiSearch } from 'react-icons/hi';
import forumApi from '../services/forumApi';
import useDebounce from '../hooks/useDebounce';
import EmptyState from '../components/forum/EmptyState';
import UserAvatar from '../components/forum/UserAvatar';

const EMPTY_RESULTS = { posts: [], users: [], categories: [] };

export default function ForumSearch() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') || '';
  const [q, setQ] = useState(initial);
  const [tab, setTab] = useState('all');
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const debounced = useDebounce(q, 350);

  useEffect(() => {
    startTransition(() => setQ(params.get('q') || ''));
  }, [params]);

  useEffect(() => {
    if (!debounced.trim()) {
      return;
    }
    let cancelled = false;
    const request = { query: debounced, tab, retry };
    forumApi
      .search(debounced, tab)
      .then((r) => {
        if (!cancelled) setResult({ ...request, data: r.data || EMPTY_RESULTS });
      })
      .catch(() => {
        if (!cancelled) setResult({ ...request, error: true });
      });
    return () => { cancelled = true; };
  }, [debounced, tab, retry]);

  function onSubmit(e) {
    e.preventDefault();
    setParams(q ? { q } : {});
  }

  const matches = result?.query === q && result.tab === tab && result.retry === retry;
  const visibleData = matches ? result.data || EMPTY_RESULTS : EMPTY_RESULTS;
  const searching = Boolean(q.trim()) && !matches;
  const failed = matches && result.error;

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <form className="forum-search" onSubmit={onSubmit} style={{ maxWidth: 'none' }}>
        <HiSearch className="forum-search__icon" size={18} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search posts, people, or categories"
          aria-label="Search"
          autoFocus
        />
      </form>

      <div className="forum-search-tabs" role="group" aria-label="Search scope" style={{ marginTop: 18 }}>
        {['all', 'post', 'user', 'category'].map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            className={`forum-search-tab ${tab === t ? 'forum-search-tab--active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'all' ? 'All' : t === 'post' ? 'Posts' : t === 'user' ? 'People' : 'Categories'}
          </button>
        ))}
      </div>

      {searching && <p className="forum-muted" role="status">Searching…</p>}
      {failed && <div className="forum-error" role="alert">Search couldn’t load. <button type="button" onClick={() => setRetry((n) => n + 1)}>Try again</button></div>}

      {!q && (
        <EmptyState title="Type to search" message="Find posts, people, and categories from across the community." />
      )}

      {!searching && !failed && q.trim() && visibleData.posts.length === 0 && visibleData.users.length === 0 && visibleData.categories.length === 0 && (
        <EmptyState title="No results" message={`Nothing matches "${q}". Try a different keyword.`} />
      )}

      {visibleData.posts.length > 0 && (tab === 'all' || tab === 'post') && (
        <section>
          <h3 style={{ marginBottom: 10 }}>Posts</h3>
          {visibleData.posts.map((p) => (
            <Link
              key={p._id}
              className="forum-search-result"
              to={`/forum/post/${p._id}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <UserAvatar user={p.author} size="sm" />
                <strong>{p.author?.name}</strong>
                <span className="forum-muted" style={{ fontSize: '0.78rem' }}>· {p.category}</span>
              </div>
              {p.title && <div style={{ fontWeight: 700, marginBottom: 4 }}>{p.title}</div>}
              <div className="forum-muted" style={{ fontSize: '0.88rem' }}>
                {(p.contentText || '').slice(0, 200)}…
              </div>
            </Link>
          ))}
        </section>
      )}

      {visibleData.users.length > 0 && (tab === 'all' || tab === 'user') && (
        <section style={{ marginTop: 24 }}>
          <h3 style={{ marginBottom: 10 }}>People</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {visibleData.users.map((u) => (
              <Link
                key={u._id}
                className="forum-search-result"
                to={`/forum/u/${u._id}`}
              >
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <UserAvatar user={u} />
                  <div>
                    <div style={{ fontWeight: 700 }}>{u.name}</div>
                    <div className="forum-muted" style={{ fontSize: '0.78rem' }}>
                      {u.username ? `@${u.username}` : u.role || 'Community member'}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {visibleData.categories.length > 0 && (tab === 'all' || tab === 'category') && (
        <section style={{ marginTop: 24 }}>
          <h3 style={{ marginBottom: 10 }}>Categories</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {visibleData.categories.map((c) => (
              <Link
                key={c.name}
                className="forum-category-chip"
                to={`/forum?category=${encodeURIComponent(c.name)}`}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
