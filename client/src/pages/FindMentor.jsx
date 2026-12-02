import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { HiRefresh, HiSearch, HiX } from 'react-icons/hi';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Sidebar from '../components/layout/Sidebar';
import MentorCard from '../components/mentor/MentorCard';
import MentorProfileDialog from '../components/mentor/MentorProfileDialog';
import { fetchMentorProfile, fetchMentors, sendMentorRequest, submitMentorReview } from '../services/mentorApi';
import { getAuthToken, MENTOR_DIRECTORY_PATH } from '../utils/authStorage';
import { useLanguage } from '../hooks/useLanguage';
import './FindMentor.css';

const VALID_SORTS = new Set(['rating', 'newest', 'name']);
const numberFormatter = new Intl.NumberFormat('en-US');
const EMPTY_REVIEW = { rating: 5, comment: '' };

function getStoredUser() {
  return {
    name: localStorage.getItem('topkorbo_name') || 'Student',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student'
  };
}

function MentorGridSkeleton() {
  return (
    <div className="find-mentor-grid" aria-hidden="true">
      {[1, 2, 3].map((item) => (
        <div key={item} className="find-mentor-card find-mentor-card--skeleton">
          <div className="find-mentor-skeleton find-mentor-skeleton--pill" />
          <div className="find-mentor-card__skeleton-profile">
            <div className="find-mentor-skeleton find-mentor-skeleton--avatar" />
            <div>
              <div className="find-mentor-skeleton find-mentor-skeleton--title" />
              <div className="find-mentor-skeleton find-mentor-skeleton--line" />
            </div>
          </div>
          <div className="find-mentor-skeleton find-mentor-skeleton--line" />
          <div className="find-mentor-skeleton find-mentor-skeleton--block" />
        </div>
      ))}
    </div>
  );
}

export default function FindMentor() {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [user] = useState(getStoredUser);
  const [directory, setDirectory] = useState({ mentors: [], sort: null, revision: -1, error: null });
  const [revision, refreshMentors] = useReducer((value) => value + 1, 0);
  const [requestingMentorIds, setRequestingMentorIds] = useState(() => new Set());
  const [selectedMentorId, setSelectedMentorId] = useState('');
  const [selectedMentor, setSelectedMentor] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [reviewDrafts, setReviewDrafts] = useState(() => new Map());
  const [reviewSaving, setReviewSaving] = useState(false);
  const searchInputRef = useRef(null);
  const selectedMentorIdRef = useRef('');
  const profileRequestIdRef = useRef(0);
  const hasSession = Boolean(getAuthToken());

  const requestedSort = searchParams.get('sort') || 'rating';
  const sort = VALID_SORTS.has(requestedSort) ? requestedSort : 'rating';
  const university = searchParams.get('university') || '';
  const search = searchParams.get('q') || '';

  const { mentors } = directory;
  const resultsCurrent = directory.sort === sort && directory.revision === revision;
  const error = resultsCurrent ? directory.error : null;
  const signInRequired = !hasSession || error?.status === 401;
  const loading = hasSession && !resultsCurrent;
  const showCards = !error && directory.sort === sort && !directory.error;
  const reviewDraft = reviewDrafts.get(selectedMentorId) || selectedMentor?.currentUserReview || EMPTY_REVIEW;
  const query = searchParams.toString();
  const signInSearch = new URLSearchParams({
    returnTo: query ? `${MENTOR_DIRECTORY_PATH}?${query}` : MENTOR_DIRECTORY_PATH
  }).toString();

  useEffect(() => {
    if (!hasSession) return undefined;

    if (user.role !== 'student') {
      navigate('/dashboard', { replace: true });
      return undefined;
    }

    let ignore = false;
    void fetchMentors({ sort })
      .then((data) => {
        if (!ignore) setDirectory({ mentors: Array.isArray(data) ? data : [], sort, revision, error: null });
      })
      .catch((loadError) => {
        if (!ignore) {
          setDirectory((current) => ({ ...current, sort, revision, error: loadError }));
        }
      });

    return () => {
      ignore = true;
    };
  }, [hasSession, navigate, revision, sort, user.role]);

  const filteredMentors = useMemo(() => {
    const normalizedQuery = search.trim().toLowerCase();
    const normalizedUniversity = university.trim().toLowerCase();
    const matchingUniversity = normalizedUniversity
      ? mentors.filter((mentor) => mentor.universityName?.toLowerCase().includes(normalizedUniversity))
      : mentors;
    if (!normalizedQuery) return matchingUniversity;

    return matchingUniversity.filter((mentor) => [
      mentor.name,
      mentor.universityName,
      mentor.department,
      mentor.currentYearSemester,
      mentor.admissionAchievement,
      ...(mentor.interestedToGuide || [])
    ].some((value) => String(value || '').toLowerCase().includes(normalizedQuery)));
  }, [mentors, search, university]);

  const pageStats = useMemo(() => {
    let openToRequests = 0;
    let connected = 0;

    filteredMentors.forEach((mentor) => {
      if (mentor.connectionStatus === 'accepted') connected += 1;
      if (!mentor.connectionStatus || mentor.connectionStatus === 'none' || mentor.connectionStatus === 'declined') openToRequests += 1;
    });

    return { openToRequests, connected };
  }, [filteredMentors]);

  const universityOptions = useMemo(() => {
    const universities = new Set(mentors.map((mentor) => mentor.universityName).filter(Boolean));
    if (university) universities.add(university);
    return [...universities].sort((a, b) => a.localeCompare(b));
  }, [mentors, university]);

  const updateFilter = useCallback((key, value) => {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      const isDefaultSort = key === 'sort' && value === 'rating';

      if (!value || isDefaultSort) nextParams.delete(key);
      else nextParams.set(key, value);

      return nextParams;
    }, { replace: true });
  }, [setSearchParams]);

  const clearFilters = useCallback(() => {
    setSearchParams({}, { replace: true });
    searchInputRef.current?.focus();
  }, [setSearchParams]);

  const closeProfile = useCallback(() => {
    profileRequestIdRef.current += 1;
    selectedMentorIdRef.current = '';
    setSelectedMentorId('');
    setSelectedMentor(null);
    setProfileError('');
    setProfileLoading(false);
  }, []);

  const loadProfile = useCallback(async (mentorId) => {
    const requestId = ++profileRequestIdRef.current;
    setProfileLoading(true);
    setProfileError('');

    try {
      const data = await fetchMentorProfile(mentorId);
      if (requestId !== profileRequestIdRef.current) return;

      setSelectedMentor(data);
    } catch (loadError) {
      if (requestId === profileRequestIdRef.current) {
        setProfileError(loadError.message || 'The mentor profile could not be loaded.');
      }
    } finally {
      if (requestId === profileRequestIdRef.current) setProfileLoading(false);
    }
  }, []);

  const openProfile = useCallback((mentorId, mentorPreview) => {
    selectedMentorIdRef.current = mentorId;
    setSelectedMentorId(mentorId);
    setSelectedMentor({ ...mentorPreview, reviews: mentorPreview.recentReviews || [] });
    void loadProfile(mentorId);
  }, [loadProfile]);

  const handleMentorRequest = useCallback(async (mentorId) => {
    if (requestingMentorIds.has(mentorId)) return;

    try {
      setRequestingMentorIds((current) => new Set(current).add(mentorId));
      const result = await sendMentorRequest(mentorId);
      const connectionStatus = result?.status || 'pending';

      setDirectory((current) => ({
        ...current,
        mentors: current.mentors.map((mentor) => mentor._id === mentorId ? { ...mentor, connectionStatus } : mentor)
      }));
      refreshMentors();
      if (selectedMentorIdRef.current === mentorId) {
        setSelectedMentor((current) => current?._id === mentorId ? { ...current, connectionStatus } : current);
        void loadProfile(mentorId);
      }

      toast.success('Mentor request sent. You can track it from your dashboard.');
    } catch (requestError) {
      toast.error(requestError.message || 'The request could not be sent. Please try again.');
    } finally {
      setRequestingMentorIds((current) => {
        const next = new Set(current);
        next.delete(mentorId);
        return next;
      });
    }
  }, [loadProfile, requestingMentorIds]);

  const handleReviewSubmit = useCallback(async (event) => {
    event.preventDefault();
    if (!selectedMentorId || reviewSaving) return;

    try {
      setReviewSaving(true);
      const savedReview = await submitMentorReview(selectedMentorId, {
        rating: reviewDraft.rating,
        comment: reviewDraft.comment
      });

      setSelectedMentor((current) => (
        current?._id === selectedMentorId ? { ...current, currentUserReview: savedReview } : current
      ));
      setReviewDrafts((current) => {
        if (current.get(selectedMentorId) !== reviewDraft) return current;
        const next = new Map(current);
        next.delete(selectedMentorId);
        return next;
      });
      refreshMentors();
      if (selectedMentorIdRef.current === selectedMentorId) void loadProfile(selectedMentorId);
      toast.success(selectedMentor?.currentUserReview ? 'Your review was updated.' : 'Your review was submitted anonymously.');
    } catch (reviewError) {
      toast.error(reviewError.message || 'The review could not be saved. Please try again.');
    } finally {
      setReviewSaving(false);
    }
  }, [loadProfile, reviewDraft, reviewSaving, selectedMentor, selectedMentorId]);

  const hasActiveFilters = Boolean(search || university || sort !== 'rating');

  return (
    <div className="dashboard-container">
      <a className="find-mentor-skip-link" href="#mentor-results">{t('mentor.directory.skip')}</a>
      <Sidebar activeTab="find-mentor" user={user} />
      <main className="dashboard-main" id="mentor-main">
        <div className="find-mentor-page">
          <header className="find-mentor-hero">
            <h1>{t('mentor.directory.title')}</h1>
            <p>{t('mentor.directory.description')}</p>
          </header>

          {signInRequired ? (
            <section className="find-mentor-alert find-mentor-alert--signin" id="mentor-results" tabIndex={-1} aria-labelledby="mentor-signin-title">
              <div>
                <h2 id="mentor-signin-title">{t('mentor.directory.sign_in')}</h2>
                <p>{t('mentor.directory.sign_in_description')}</p>
              </div>
              <Link className="find-mentor-button find-mentor-button--primary" to={`/login?${signInSearch}`}>{t('session.sign_in')}</Link>
            </section>
          ) : (
            <>
              <search className="find-mentor-discovery" aria-label={t('mentor.directory.search_filters')}>
                <div className="find-mentor-toolbar">
                  <label className="find-mentor-field find-mentor-field--search" htmlFor="mentor-search">
                    <span>{t('mentor.directory.search')}</span>
                    <span className="find-mentor-field__control">
                      <HiSearch size={19} aria-hidden="true" />
                      <input
                        ref={searchInputRef}
                        id="mentor-search"
                        name="mentor-search"
                        type="search"
                        value={search}
                        onChange={(event) => updateFilter('q', event.target.value)}
                        placeholder={t('mentor.directory.search_hint')}
                        autoComplete="off"
                      />
                    </span>
                  </label>

                  <label className="find-mentor-field" htmlFor="mentor-university">
                    <span>{t('mentor.directory.university')}</span>
                    <span className="find-mentor-field__control">
                      <select id="mentor-university" name="mentor-university" value={university} onChange={(event) => updateFilter('university', event.target.value)}>
                        <option value="">{t('rb.filter.all')}</option>
                        {universityOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                      </select>
                    </span>
                  </label>

                  <label className="find-mentor-field" htmlFor="mentor-sort">
                    <span>{t('mentor.directory.sort')}</span>
                    <span className="find-mentor-field__control">
                      <select id="mentor-sort" name="mentor-sort" value={sort} onChange={(event) => updateFilter('sort', event.target.value)}>
                        <option value="rating">{t('mentor.directory.top_rated')}</option>
                        <option value="newest">{t('mentor.directory.newest')}</option>
                        <option value="name">{t('mentor.directory.name_order')}</option>
                      </select>
                    </span>
                  </label>

                  {hasActiveFilters ? (
                    <button type="button" className="find-mentor-clear" onClick={clearFilters}>
                      <HiX size={16} aria-hidden="true" />
                      {t('common.clear_filters')}
                    </button>
                  ) : null}
                </div>
              </search>

              <section className="find-mentor-results" id="mentor-results" tabIndex={-1} aria-labelledby="mentor-results-title">
                <div className="find-mentor-results__heading">
                  <h2 id="mentor-results-title">{t('mentor.directory.results')}</h2>
                  <p role="status">
                    {loading ? t(directory.sort ? 'mentor.directory.updating' : 'mentor.directory.loading') : null}
                    {!loading && !error ? t(filteredMentors.length === 1 ? 'mentor.directory.result_one' : 'mentor.directory.result_count', {
                      count: filteredMentors.length.toLocaleString(language)
                    }) : null}
                  </p>
                  {!loading && !error && filteredMentors.length > 0 ? (
                    <dl className="find-mentor-overview" lang="en" aria-label="Connection status in these results">
                      <div><dt>Open to requests</dt><dd>{numberFormatter.format(pageStats.openToRequests)}</dd></div>
                      <div><dt>Connected</dt><dd>{numberFormatter.format(pageStats.connected)}</dd></div>
                    </dl>
                  ) : null}
                </div>

                {error ? (
                  <div className="find-mentor-alert" lang="en" role="alert">
                    <div>
                      <strong>Mentors couldn’t be loaded</strong>
                      <p>Try loading the mentor directory again.</p>
                    </div>
                    <button type="button" className="find-mentor-button find-mentor-button--secondary" onClick={refreshMentors}>
                      <HiRefresh size={17} aria-hidden="true" />
                      Try again
                    </button>
                  </div>
                ) : null}

                {loading && !showCards ? <MentorGridSkeleton /> : null}

                {!loading && !error && filteredMentors.length === 0 ? (
                  <div className="find-mentor-empty" lang="en">
                    <h3>{search || university ? 'No matching mentors' : 'No mentors available yet'}</h3>
                    {search || university ? (
                      <>
                        <p>Try a different search or clear your filters.</p>
                        <button type="button" className="find-mentor-button find-mentor-button--primary" onClick={clearFilters}>Reset filters</button>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {showCards && filteredMentors.length > 0 ? (
                  <div className="find-mentor-grid">
                    {filteredMentors.map((mentor) => (
                      <MentorCard
                        key={mentor._id}
                        mentor={mentor}
                        onOpen={openProfile}
                      />
                    ))}
                  </div>
                ) : null}
              </section>
            </>
          )}
        </div>
      </main>

      {selectedMentorId ? (
        <MentorProfileDialog
          mentor={selectedMentor}
          isLoading={profileLoading}
          error={profileError}
          isRequesting={requestingMentorIds.has(selectedMentorId)}
          reviewDraft={reviewDraft}
          reviewSaving={reviewSaving}
          onClose={closeProfile}
          onRetry={() => loadProfile(selectedMentorId)}
          onRequest={handleMentorRequest}
          onReviewChange={(draft) => setReviewDrafts((current) => new Map(current).set(selectedMentorId, draft))}
          onReviewSubmit={handleReviewSubmit}
        />
      ) : null}
    </div>
  );
}
