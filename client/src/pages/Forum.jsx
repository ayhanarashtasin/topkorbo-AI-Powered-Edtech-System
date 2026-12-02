import React, { startTransition, useCallback, useLayoutEffect, useRef } from 'react'; // eslint-disable-line no-unused-vars -- Vitest uses the classic JSX runtime.
import { useSearchParams } from 'react-router-dom';
import { HiOutlineArrowDown } from 'react-icons/hi';
import InfiniteFeed from '../components/forum/InfiniteFeed';
import CategoryPicker from '../components/forum/CategoryPicker';
import TrendingTicker from '../components/forum/TrendingTicker';
import forumApi from '../services/forumApi';
import { useLanguage } from '../hooks/useLanguage';

const FEED_IDS = ['latest', 'trending', 'following', 'discussed'];
const COMPACT_TOPICS = '(max-width: 768px)';

function CommunityIntro({ t }) {
  return (
    <section className="forum-community-intro" aria-labelledby="forum-page-title">
      <div className="forum-community-intro__copy">
        <h1 id="forum-page-title">{t('forum.home.title')}</h1>
        <p>{t('forum.home.description')}</p>
      </div>

      <a className="forum-community-intro__browse" href="#forum-topic-title">
        {t('forum.home.browse_topics')}
        <HiOutlineArrowDown size={18} aria-hidden="true" />
      </a>
    </section>
  );
}

function FeedNavigation({ activeFeed, onChange, t }) {
  return (
    <div className="forum-feed-tabs" role="group" aria-label={t('forum.home.feed')}>
      {FEED_IDS.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={activeFeed === id}
          aria-controls="forum-feed-results"
          className={`forum-feed-tab ${activeFeed === id ? 'forum-feed-tab--active' : ''}`}
          onClick={() => onChange(id)}
        >
          <span>{t(`forum.feed.${id}`)}</span>
          <small className="forum-feed-tab__description">{t(`forum.feed.${id}_description`)}</small>
        </button>
      ))}
    </div>
  );
}

function ForumRail() {
  return (
    <aside className="forum-home__rail" lang="en" aria-label="Community highlights">
      <section className="forum-rail-card">
        <h2>Trending discussions</h2>
        <TrendingTicker />
      </section>

      <section className="forum-rail-card">
        <h2>How to ask a study question</h2>
        <ol className="forum-answer-guide">
          <li><strong>Name the step</strong><p>Show exactly where you got stuck</p></li>
          <li><strong>Show your work</strong><p>Include the approach you already tried</p></li>
          <li><strong>Follow up</strong><p>Tell readers which explanation helped</p></li>
        </ol>
        <p className="forum-kindness-note">When you reply, show the steps you used to reach the answer</p>
      </section>
    </aside>
  );
}

function TopicPicker({ category, onChange, t }) {
  const detailsRef = useRef(null);
  const summaryRef = useRef(null);

  useLayoutEffect(() => {
    const compact = window.matchMedia(COMPACT_TOPICS);
    const details = detailsRef.current;
    const sync = () => { details.open = !compact.matches; };
    sync();
    compact.addEventListener('change', sync);
    return () => compact.removeEventListener('change', sync);
  }, []);

  return (
    <section className="forum-topic-desk" aria-labelledby="forum-topic-title">
      <h2 id="forum-topic-title" tabIndex={-1}>{t('forum.home.topics')}</h2>
      <details ref={detailsRef} className="forum-topic-disclosure">
        <summary ref={summaryRef}>
          {t('forum.home.topics')} <span>· {category === 'All' ? t('forum.home.all_topics') : category}</span>
        </summary>
        <CategoryPicker
          active={category}
          onChange={(nextCategory) => {
            onChange(nextCategory);
            if (window.matchMedia(COMPACT_TOPICS).matches) {
              summaryRef.current.focus({ preventScroll: true });
              detailsRef.current.open = false;
            }
          }}
        />
      </details>
    </section>
  );
}

export default function Forum() {
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const feedParam = searchParams.get('feed');
  const feed = FEED_IDS.includes(feedParam) ? feedParam : 'latest';
  const category = searchParams.get('category') || 'All';

  const updateFilter = useCallback((key, value, defaultValue) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value === defaultValue) nextParams.delete(key);
    else nextParams.set(key, value);
    startTransition(() => setSearchParams(nextParams, { replace: true }));
  }, [searchParams, setSearchParams]);

  const fetchPage = useCallback(
    (cursor) => forumApi.feed({ feed, category, cursor, limit: 15 }),
    [category, feed]
  );
  const acceptNewPost = useCallback((post) => (
    feed === 'latest' && (category === 'All' || post.category === category)
  ), [category, feed]);

  return (
    <div className="forum-home">
      <CommunityIntro t={t} />
      <div className="forum-home__grid">
        <div className="forum-home__feed">
          <TopicPicker category={category} onChange={(value) => updateFilter('category', value, 'All')} t={t} />

          <section id="community-board" className="forum-feed-board" aria-labelledby="community-board-title">
            <header className="forum-feed-board__header">
              <h2 id="community-board-title">{t('forum.home.discussions')}</h2>
              <span className="forum-feed-board__category">{category === 'All' ? t('forum.home.all_topics') : category}</span>
            </header>

            <FeedNavigation
              activeFeed={feed}
              onChange={(nextFeed) => updateFilter('feed', nextFeed, 'latest')}
              t={t}
            />

            <div id="forum-feed-results" aria-live="polite">
              <InfiniteFeed
                feedKey={`${feed}|${category}`}
                fetchPage={fetchPage}
                acceptNewPost={acceptNewPost}
                emptyTitle={t('forum.home.empty')}
                emptyMessage={
                  feed === 'following'
                    ? t('forum.home.empty_following')
                    : category !== 'All'
                      ? t('forum.home.empty_topic', { topic: category })
                      : t('forum.home.empty_all')
                }
              />
            </div>
          </section>
        </div>
        <ForumRail />
      </div>
    </div>
  );
}
