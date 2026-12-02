import { useEffect, useMemo, useState } from 'react';
import forumApi from '../../services/forumApi';
import { useForum } from '../../context/ForumContext';
import { useLanguage } from '../../hooks/useLanguage';

const numberFormatter = new Intl.NumberFormat();

export default function CategoryPicker({ active, onChange }) {
  const { t } = useLanguage();
  const { categories } = useForum();
  const [fetchedCategories, setFetchedCategories] = useState([]);

  useEffect(() => {
    if (categories?.length) return undefined;
    let mounted = true;
    forumApi.categories()
      .then((response) => {
        if (mounted) setFetchedCategories(response.data || []);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [categories]);

  const visibleCategories = useMemo(() => {
    const source = categories?.length ? categories : fetchedCategories;
    const hasAll = source.some((category) => category.name === 'All');
    return hasAll ? source : [{ name: 'All', count: 0 }, ...source];
  }, [categories, fetchedCategories]);

  return (
    <div className="forum-categories" role="group" aria-label={t('forum.home.topics')}>
      {visibleCategories.map((category) => (
        <button
          key={category.name}
          type="button"
          aria-pressed={active === category.name}
          aria-controls="forum-feed-results"
          className={`forum-category-chip ${active === category.name ? 'forum-category-chip--active' : ''}`}
          onClick={() => onChange?.(category.name)}
        >
          {category.name === 'All' ? <span>{t('rb.filter.all')}</span> : <span lang="en">{category.name}</span>}
          {category.count > 0 ? (
            <span className="forum-category-chip__count">
              {numberFormatter.format(category.count)}
              <span className="forum-visually-hidden"> {t(category.count === 1 ? 'forum.home.post' : 'forum.home.posts')}</span>
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
