import React, { startTransition, useCallback, useLayoutEffect, useMemo, useRef } from 'react'; // eslint-disable-line no-unused-vars -- Vitest uses the classic JSX runtime.
import { Link, useSearchParams } from 'react-router-dom';
import {
  HiOutlinePencilAlt,
  HiOutlineQuestionMarkCircle,
  HiOutlineX
} from 'react-icons/hi';
import InfiniteFeed from '../components/forum/InfiniteFeed';
import CategoryPicker from '../components/forum/CategoryPicker';
import TrendingTicker from '../components/forum/TrendingTicker';
import { useForum } from '../context/ForumContext';
import forumApi from '../services/forumApi';
import { useLanguage } from '../hooks/useLanguage';

const FEED_IDS = ['latest', 'trending', 'following', 'discussed'];
const COMPACT_TOPICS = '(max-width: 768px)';
const NUMBER_FORMATTER = new Intl.NumberFormat();

function CommunityIntro({ category, categories, t }) {
  const activeTopics = useMemo(
    () => (categories || []).filter((item) => item.name && item.name !== 'All' && (item.count || 0) > 0),
    [categories]
  );
  const totalPosts = useMemo(
    () => activeTopics.reduce((sum, item) => sum + (Number(item.count) || 0), 0),
    [activeTopics]
  );

  const askHref = category && category !== 'All'
    ? `/forum/compose?type=question&category=${encodeURIComponent(category)}`
    : '/forum/compose?type=question';

  const shareHref = category && category !== 'All'
    ? `/forum/compose?category=${encodeURIComponent(category)}`
    : '/forum/compose';

  return (
    <section className="forum-community-intro" aria-labelledby="forum-page-title">
      <div className="forum-community-intro__copy">
        <h1 id="forum-page-title">{t('forum.home.title')}</h1>
        <p>{t('forum.home.description')}</p>
        {totalPosts > 0 ? (
          <p className="forum-community-intro__stats">
            {t('forum.home.total_summary', {
              posts: NUMBER_FORMATTER.format(totalPosts),
              topics: NUMBER_FORMATTER.format(activeTopics.length)
            })}
          </p>
        ) : null}
      </div>

      <div className="forum-community-intro__actions">
        <Link className="forum-intro-cta forum-intro-cta--primary" to={askHref}>
          <HiOutlineQuestionMarkCircle size={18} aria-hidden="true" />
          <span>{t('forum.home.ask_question')}</span>
        </Link>
        <Link className="forum-intro-cta" to={shareHref}>
          <HiOutlinePencilAlt size={17} aria-hidden="true" />
          <span>{t('forum.home.share_note')}</span>
        </Link>
      </div>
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
        </button>
      ))}
    </div>
  );
}

function ForumRail({ category, t }) {
  const askHref = category && category !== 'All'
    ? `/forum/compose?type=question&category=${encodeURIComponent(category)}`
    : '/forum/compose?type=question';

  return (
    <aside className="forum-home__rail" lang="en" aria-label="Community highlights">
      <section className="forum-rail-card">
        <div className="forum-rail-card__head">
          <h2>Trending discussions</h2>
          <span className="forum-rail-card__kicker">Active now</span>
        </div>
        <TrendingTicker />
      </section>

      <section className="forum-rail-card">
        <div className="forum-rail-card__head">
          <h2>How to ask a study question</h2>
        </div>
        <ol className="forum-answer-guide">
          <li><strong>Name the step</strong><p>Show exactly where you got stuck</p></li>
          <li><strong>Show your work</strong><p>Include the approach you already tried</p></li>
          <li><strong>Follow up</strong><p>Tell readers which explanation helped</p></li>
        </ol>
        <p className="forum-kindness-note">When you reply, show the steps you used to reach the answer</p>
        <Link className="forum-rail-cta" to={askHref}>
          <HiOutlineQuestionMarkCircle size={17} aria-hidden="true" />
          <span>{t('forum.home.ask_question')}</span>
        </Link>
      </section>
    </aside>
  );
}

function TopicPicker({ category, onChange, t }) {
  const detailsRef = useRef(null);
  const summaryRef = useRef(null);

  useLayoutEffect(() => {
    const details = detailsRef.current;
    if (!details) return undefined;
    if (typeof window.matchMedia !== 'function') {
      details.open = true;
      return undefined;
    }
    const compact = window.matchMedia(COMPACT_TOPICS);
    const sync = () => { details.open = !compact.matches; };
    sync();
    compact.addEventListener('change', sync);
    return () => compact.removeEventListener('change', sync);
  }, []);

  return (
    <section className="forum-topic-desk" aria-labelledby="forum-topic-title">
      <div className="forum-topic-desk__header">
        <h2 id="forum-topic-title" tabIndex={-1}>{t('forum.home.topics')}</h2>
        {category !== 'All' ? (
          <button
            type="button"
            className="forum-topic-desk__clear"
            onClick={() => onChange('All')}
          >
            <span>{t('forum.home.active_topic', { topic: category })}</span>
            <HiOutlineX size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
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
  const { categories } = useForum();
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

  const emptyAction = category !== 'All' ? (
    <button
      type="button"
      className="forum-btn forum-btn--primary"
      onClick={() => updateFilter('category', 'All', 'All')}
    >
      {t('forum.home.clear_topic')}
    </button>
  ) : feed !== 'following' ? (
    <Link className="forum-btn forum-btn--primary" to="/forum/compose?type=question">
      {t('forum.home.ask_question')}
    </Link>
  ) : null;

  return (
    <div className="forum-home">
      <CommunityIntro category={category} categories={categories} t={t} />
      <div className="forum-home__grid">
        <div className="forum-home__feed">
          <TopicPicker category={category} onChange={(value) => updateFilter('category', value, 'All')} t={t} />

          <section id="community-board" className="forum-feed-board" aria-labelledby="community-board-title">
            <div className="forum-feed-board__surface">
              <header className="forum-feed-board__header">
                <div className="forum-feed-board__title-group">
                  <h2 id="community-board-title">{t('forum.home.discussions')}</h2>
                  <p className="forum-feed-tab__description">{t(`forum.feed.${feed}_description`)}</p>
                </div>
                {category !== 'All' ? (
                  <button
                    type="button"
                    className="forum-feed-board__filter-chip"
                    onClick={() => updateFilter('category', 'All', 'All')}
                    aria-label={`Remove topic filter ${category}`}
                  >
                    <span>{category}</span>
                    <HiOutlineX size={14} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="forum-feed-board__category">{t('forum.home.all_topics')}</span>
                )}
              </header>

              <FeedNavigation
                activeFeed={feed}
                onChange={(nextFeed) => updateFilter('feed', nextFeed, 'latest')}
                t={t}
              />
            </div>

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
                emptyAction={emptyAction}
              />
            </div>
          </section>
        </div>
        <ForumRail category={category} t={t} />
      </div>
    </div>
  );
}
