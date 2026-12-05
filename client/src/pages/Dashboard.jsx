import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useLanguage } from '../hooks/useLanguage';
import { usePlan } from '../hooks/usePlan';
import useSocket from '../hooks/useSocket';
import { LuCalendarDays, LuTrash2 } from 'react-icons/lu';
import Sidebar from '../components/layout/Sidebar';
import {
  fetchMentorDashboard,
  respondToMentorRequest,
  postMentorAnnouncement
} from '../services/mentorApi';
import { getDashboardActivity, getStats } from '../services/practiceApi';
import { getMyRating } from '../services/contestApi';
import httpClient from '../services/httpClient';
import {
  ContestRatingSection,
  DailyProgressSection,
  PracticeFocusSection,
  StudentProfileSection
} from '../components/dashboard/StudentDashboardSections';
import MentorCommandBar from '../components/mentor/dashboard/MentorCommandBar';
import MentorPendingQueue from '../components/mentor/dashboard/MentorPendingQueue';
import MentorStudentRoster from '../components/mentor/dashboard/MentorStudentRoster';
import CohortInsightsRadar from '../components/mentor/dashboard/CohortInsightsRadar';
import StudentDossierDrawer from '../components/mentor/dashboard/StudentDossierDrawer';
import ConfirmDialog from '../components/common/ConfirmDialog';
import MentorDashboardSkeleton from '../components/mentor/dashboard/MentorDashboardSkeleton';
import { buildStudentAnalytics } from '../utils/dashboardAnalytics';
import './Dashboard.css';
import '../components/mentor/dashboard/MentorDashboard.css';

const EMPTY_MENTOR_DASHBOARD = {
  capacity: 30,
  cohortWeakSpots: [],
  pendingRequests: [],
  students: [],
  overview: {
    totalStudents: 0,
    activeStudents: 0,
    activeStudents48h: 0,
    activeRate: 0,
    totalAttempts: 0,
    averageStudentScore: 0,
    averageRanking: null,
    subjectInsights: []
  }
};

/**
 * studentId -> Set(noteId) of assignments waiting on this mentor.
 *
 * Keyed by note id rather than held as a plain counter so that every socket
 * event is idempotent: a duplicated "submitted" cannot double-count, and an
 * unsubmit, a review or a status toggle always removes exactly the right entry
 * instead of blindly decrementing a number that has drifted.
 */
function seedPendingSubmissions(students = []) {
  return students.reduce((acc, entry) => {
    const id = String(entry.student?._id || '');
    if (id) acc[id] = new Set(entry.pendingSubmissions || []);
    return acc;
  }, {});
}

let dashboardUserRequest = null;

function useProgressResource(enabled, load) {
  const [resource, setResource] = useState({ status: 'loading', data: null });
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    load().then(
      (data) => { if (active) setResource({ status: 'ready', data }); },
      () => { if (active) setResource({ status: 'error', data: null }); }
    );
    return () => { active = false; };
  }, [enabled, load, request]);

  const retry = useCallback(() => {
    setResource({ status: 'loading', data: null });
    setRequest((current) => current + 1);
  }, []);

  return { ...resource, retry };
}

function requestDashboardUser() {
  if (dashboardUserRequest) return dashboardUserRequest;

  const request = httpClient.request('/auth/me');
  dashboardUserRequest = request;
  request.finally(() => {
    if (dashboardUserRequest === request) dashboardUserRequest = null;
  }).catch(() => {});
  return request;
}

function storeAuthFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (!token) return null;

  const name = params.get('name');
  const email = params.get('email');
  const avatar = params.get('avatar');
  const role = params.get('role');

  localStorage.setItem('topkorbo_token', token);
  if (name) localStorage.setItem('topkorbo_name', decodeURIComponent(name));
  if (email) localStorage.setItem('topkorbo_email', decodeURIComponent(email));
  if (avatar) localStorage.setItem('topkorbo_avatar', decodeURIComponent(avatar));
  if (role) localStorage.setItem('topkorbo_role', role);

  window.history.replaceState({}, document.title, window.location.pathname);
  return token;
}

function persistDashboardUser(user) {
  localStorage.setItem('topkorbo_name', user.name);
  localStorage.setItem('topkorbo_avatar', user.avatar);
  localStorage.setItem('topkorbo_email', user.email);
  localStorage.setItem('topkorbo_role', user.role);
  localStorage.setItem('topkorbo_collegeName', user.collegeName);
  localStorage.setItem('topkorbo_hscBatch', user.hscBatch);
  localStorage.setItem('topkorbo_username', user.username);
}

function signOutDashboardUser() {
  localStorage.removeItem('topkorbo_token');
  localStorage.removeItem('topkorbo_name');
  localStorage.removeItem('topkorbo_avatar');
  localStorage.removeItem('topkorbo_email');
  localStorage.removeItem('topkorbo_phone');
  localStorage.removeItem('topkorbo_collegeName');
  localStorage.removeItem('topkorbo_hscBatch');
  localStorage.removeItem('topkorbo_username');
  window.location.href = '/';
}

function getBrowserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

async function requestDashboardContests(authToken, role) {
  const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  const endpoint = role === 'teacher' ? '/contests/mine' : '/contests/upcoming';
  const response = await fetch(`${backendBaseUrl}${endpoint}`, {
    headers: { Authorization: `Bearer ${authToken}` }
  });
  const payload = await response.json();
  if (!response.ok || !payload.success) {
    throw new Error(payload.message || 'Failed to load contests.');
  }
  return payload.data || [];
}

export default function Dashboard() {
  const { language, t } = useLanguage();
  // Handlers memoised without dependencies read the current language through this ref
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  const [user, setUser] = useState(() => ({
    name: localStorage.getItem('topkorbo_name') || 'Student',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student',
    collegeName: localStorage.getItem('topkorbo_collegeName') || '',
    hscBatch: localStorage.getItem('topkorbo_hscBatch') || '',
    username: localStorage.getItem('topkorbo_username') || ''
  }));
  const [upcomingContests, setUpcomingContests] = useState([]);
  const [pendingDeleteContest, setPendingDeleteContest] = useState(null);
  const [mentorDashboard, setMentorDashboard] = useState(EMPTY_MENTOR_DASHBOARD);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [respondingRequestId, setRespondingRequestId] = useState('');
  const [acceptingAll, setAcceptingAll] = useState(false);
  const [dossierStudentId, setDossierStudentId] = useState(null);
  const [pendingByStudent, setPendingByStudent] = useState({});

  const navigate = useNavigate();
  const { refresh: refreshPlan } = usePlan();

  const activeTab = 'dashboard';
  const isMentor = user.role === 'tutor' || user.role === 'teacher';
  const isTeacher = user.role === 'teacher';
  const canLoadProgress = !dashboardLoading && !dashboardError && user.role === 'student';
  const loadActivity = useCallback(() => getDashboardActivity(getBrowserTimeZone()), []);
  const practiceStats = useProgressResource(canLoadProgress, getStats);
  const activity = useProgressResource(canLoadProgress, loadActivity);
  const rating = useProgressResource(canLoadProgress, getMyRating);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('upgraded') === '1') {
      refreshPlan();
      if (isMentor) {
        toast.success(languageRef.current === 'en' ? 'Mentor Pro is active. Every teaching tool is now available.' : 'মেন্টর প্রো চালু হয়েছে। সব শিক্ষণ টুল এখন ব্যবহার করা যাবে।');
      } else {
        toast.success('🎉 Congratulations! Your TopKorbo Pro subscription is active! All features are unlocked.');
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [refreshPlan, isMentor]);

  // Runs after the in-app confirmation; the list updates at once and rolls back on failure
  const handleDeleteContest = async (contestId) => {
    setPendingDeleteContest(null);
    const token = localStorage.getItem('topkorbo_token');
    if (!token) return;

    const previous = upcomingContests;
    setUpcomingContests((prev) => prev.filter((contest) => contest._id !== contestId));

    try {
      const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${backendBaseUrl}/contests/${contestId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      const resData = await response.json();
      if (!resData.success) {
        setUpcomingContests(previous);
        toast.error(resData.message || (languageRef.current === 'en' ? 'Failed to delete contest' : 'কনটেস্ট মুছে ফেলা যায়নি'));
      }
    } catch (err) {
      console.error('Error deleting contest:', err);
      setUpcomingContests(previous);
      toast.error(languageRef.current === 'en' ? 'Network error while deleting contest' : 'নেটওয়ার্ক সমস্যার কারণে কনটেস্ট মুছে ফেলা যায়নি');
    }
  };

  useEffect(() => {
    let cancelled = false;
    const tokenFromUrl = storeAuthFromUrl();
    const token = tokenFromUrl || localStorage.getItem('topkorbo_token');
    if (!token) {
      window.location.href = '/';
      return undefined;
    }

    const loadDashboard = async () => {
      try {
        setDashboardError('');
        const userData = await requestDashboardUser();
        if (cancelled || !userData) return;

        const nextUser = {
          name: userData.name,
          avatar: userData.avatar || '',
          email: userData.email,
          role: userData.role,
          collegeName: userData.collegeName || '',
          hscBatch: userData.hscBatch || '',
          username: userData.username || ''
        };

        setUser(nextUser);
        persistDashboardUser(nextUser);

        if (nextUser.role !== 'student') {
          const [mentorResult, contestsResult] = await Promise.allSettled([
            fetchMentorDashboard(),
            nextUser.role === 'teacher'
              ? requestDashboardContests(token, nextUser.role)
              : Promise.resolve([])
          ]);
          if (cancelled) return;

          if (mentorResult.status === 'rejected') throw mentorResult.reason;
          setMentorDashboard(mentorResult.value || EMPTY_MENTOR_DASHBOARD);
          setPendingByStudent(seedPendingSubmissions(mentorResult.value?.students));
          if (contestsResult.status === 'fulfilled') {
            setUpcomingContests(contestsResult.value);
          } else {
            console.warn('Dashboard contests unavailable:', contestsResult.reason);
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403) {
          signOutDashboardUser();
          return;
        }
        console.error('Error fetching user data on dashboard:', err);
        setDashboardError(err.message || 'Failed to load dashboard data.');
      } finally {
        if (!cancelled) setDashboardLoading(false);
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  const studentAnalytics = useMemo(
    () => activity.status === 'ready' ? buildStudentAnalytics(activity.data?.days || []) : null,
    [activity.data, activity.status]
  );

  const getRemainingTime = (contest) => {
    const offsets = {
      'Asia/Dhaka': '+06:00',
      'Asia/Kolkata': '+05:30',
      'Asia/Dubai': '+04:00',
      'Europe/London': '+00:00',
      'America/New_York': '-05:00',
      'Asia/Tokyo': '+09:00',
      'Asia/Singapore': '+08:00',
      'Australia/Sydney': '+10:00'
    };

    const tz = contest.startTime?.timezone || 'Asia/Dhaka';
    const offset = offsets[tz] || '+06:00';
    let hour = contest.startTime?.hour || 12;
    const minute = contest.startTime?.minute || 0;
    const period = contest.startTime?.period || 'AM';

    if (period === 'PM' && hour < 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;

    const pad = (num) => String(num).padStart(2, '0');
    const startStr = `${contest.date}T${pad(hour)}:${pad(minute)}:00${offset}`;
    const startDate = new Date(startStr);
    const now = new Date();
    const diffTime = startDate - now;

    if (diffTime <= 0) {
      const durationHours = contest.duration?.hours || 0;
      const durationMinutes = contest.duration?.minutes || 0;
      const endDate = new Date(startDate.getTime() + (durationHours * 60 * 60 * 1000) + (durationMinutes * 60 * 1000));

      if (now <= endDate) {
        return language === 'en' ? 'Running now' : 'চলমান রয়েছে';
      }
      return language === 'en' ? 'Ended' : 'শেষ হয়েছে';
    }

    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor((diffTime % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffTime % (1000 * 60 * 60)) / (1000 * 60));

    if (diffDays > 0) return language === 'en' ? `${diffDays} day${diffDays > 1 ? 's' : ''} left` : `${diffDays} দিন বাকি`;
    if (diffHours > 0) return language === 'en' ? `${diffHours} hour${diffHours > 1 ? 's' : ''} left` : `${diffHours} ঘণ্টা বাকি`;
    return language === 'en' ? `${diffMinutes} min${diffMinutes > 1 ? 's' : ''} left` : `${diffMinutes} মিনিট বাকি`;
  };

  const handleRequestResponse = useCallback(async (connectionId, action) => {
    setRespondingRequestId(connectionId);

    // Drop the card immediately. Waiting on a full dashboard refetch before
    // acknowledging the tap reads as a broken button on a phone connection.
    setMentorDashboard((prev) => ({
      ...prev,
      pendingRequests: (prev.pendingRequests || [])
        .filter((request) => String(request._id) !== String(connectionId))
    }));

    try {
      await respondToMentorRequest(connectionId, action);
      toast.success(action === 'accepted'
        ? (languageRef.current === 'en' ? 'Student added to your roster.' : 'শিক্ষার্থী আপনার তালিকায় যুক্ত হয়েছে।')
        : (languageRef.current === 'en' ? 'Request declined.' : 'অনুরোধ প্রত্যাখ্যান করা হয়েছে।'));

      // Accepting produces a roster card with analytics we do not hold locally.
      if (action === 'accepted') {
        const mentorData = await fetchMentorDashboard();
        setMentorDashboard(mentorData || EMPTY_MENTOR_DASHBOARD);
        setPendingByStudent(seedPendingSubmissions(mentorData?.students));
      }
    } catch (err) {
      toast.error(err.message || (languageRef.current === 'en' ? 'Failed to update request.' : 'অনুরোধ আপডেট করা যায়নি।'));
      // The card we optimistically removed may still be pending — re-sync.
      try {
        const mentorData = await fetchMentorDashboard();
        setMentorDashboard(mentorData || EMPTY_MENTOR_DASHBOARD);
        setPendingByStudent(seedPendingSubmissions(mentorData?.students));
      } catch {
        // Leave the optimistic view; the toast already explained the failure.
      }
    } finally {
      setRespondingRequestId('');
    }
  }, []);

  // Accept every waiting request, oldest first and one at a time: the server checks the seat
  // limit per request, so a full roster stops the rest cleanly and they stay in the queue.
  const handleAcceptAll = useCallback(async (ids) => {
    if (!ids.length) return;
    setAcceptingAll(true);
    let added = 0;
    let firstError = '';
    for (const id of ids) {
      try {
        await respondToMentorRequest(id, 'accepted');
        added += 1;
      } catch (err) {
        if (!firstError) firstError = err.message || (languageRef.current === 'en' ? 'Failed to update request.' : 'অনুরোধ আপডেট করা যায়নি।');
      }
    }
    const left = ids.length - added;
    if (added) toast.success(languageRef.current === 'en' ? `${added} student${added === 1 ? '' : 's'} added to your roster.` : `${added} জন শিক্ষার্থী আপনার তালিকায় যুক্ত হয়েছে।`);
    if (left) toast.error(languageRef.current === 'en' ? `${left} request${left === 1 ? '' : 's'} still waiting. ${firstError}` : `${left}টি অনুরোধ এখনো অপেক্ষায়। ${firstError}`);
    try {
      const mentorData = await fetchMentorDashboard();
      setMentorDashboard(mentorData || EMPTY_MENTOR_DASHBOARD);
      setPendingByStudent(seedPendingSubmissions(mentorData?.students));
    } catch {
      // The toasts already said what happened; the next refresh catches up.
    } finally {
      setAcceptingAll(false);
    }
  }, []);

  const handleLaunchLiveClass = () => navigate('/mentor/live-class');

  const handlePostAnnouncement = async (message, attachments = []) => {
    try {
      const result = await postMentorAnnouncement(message, attachments);
      const count = result?.data?.recipients || result?.recipients;
      toast.success(count
        ? (language === 'en' ? `Announcement sent to ${count} student${count === 1 ? '' : 's'}.` : `${count} জন শিক্ষার্থীকে ঘোষণা পাঠানো হয়েছে।`)
        : (language === 'en' ? 'Announcement sent.' : 'ঘোষণা পাঠানো হয়েছে।'));
      return true;
    } catch (err) {
      toast.error(err.message || (language === 'en' ? 'Failed to send announcement.' : 'ঘোষণা পাঠানো যায়নি।'));
      return false;
    }
  };

  const renderStudentWorkspace = () => (
    <div className="study-record">
      <a href="#dashboard-heading" className="study-record__skip">
        {t('dashboard.skip')}
      </a>
      <StudentProfileSection
        user={user}
        practiceStats={practiceStats}
        rating={rating}
        activity={activity}
        analytics={studentAnalytics}
      />
      <div className="study-record__bento-row">
        <ContestRatingSection rating={rating} />
        <PracticeFocusSection practiceStats={practiceStats} />
      </div>
      <DailyProgressSection analytics={studentAnalytics} activity={activity} />
    </div>
  );
  const { on } = useSocket();

  /** Adds or removes one assignment from a student's waiting-for-review set. */
  const markPending = useCallback((studentId, noteId, isPending) => {
    if (!studentId || !noteId) return;
    setPendingByStudent((prev) => {
      const key = String(studentId);
      const id = String(noteId);
      const current = prev[key] || new Set();
      if (current.has(id) === isPending) return prev; // already correct — no re-render
      const next = new Set(current);
      if (isPending) next.add(id);
      else next.delete(id);
      return { ...prev, [key]: next };
    });
  }, []);

  const handleAssignmentReviewed = useCallback((studentId, noteId) => {
    markPending(studentId, noteId, false);
  }, [markPending]);

  // Closing the dossier must be referentially stable: the drawer's focus-trap
  // effect depends on it, and an inline arrow made that effect tear down on
  // every dashboard re-render, yanking focus out of the feedback box mid-typing.
  const handleCloseDossier = useCallback(() => setDossierStudentId(null), []);

  useEffect(() => {
    if (!isMentor) return undefined;

    const offSubmitted = on('class:assignment:submitted', (note) => {
      markPending(note.studentId || note.student?._id, note._id, true);
    });

    // Covers unsubmit, review and the plain status toggle in one place, because
    // the set is rebuilt from the note's own status rather than nudged by ±1.
    const offUpdate = on('class:assignment:update', (note) => {
      markPending(note.studentId || note.student?._id, note._id, note.status === 'submitted');
    });

    const offRequest = on('mentor:request:new', (request) => {
      setMentorDashboard((prev) => {
        const already = (prev.pendingRequests || [])
          .some((item) => String(item._id) === String(request._id));
        if (already) return prev;
        return { ...prev, pendingRequests: [request, ...(prev.pendingRequests || [])] };
      });
    });

    return () => {
      offSubmitted && offSubmitted();
      offUpdate && offUpdate();
      offRequest && offRequest();
    };
  }, [isMentor, on, markPending]);

  // The roster reads its badge counts from the live set, not the seeded number.
  const rosterStudents = useMemo(
    () => (mentorDashboard.students || []).map((entry) => {
      const pending = pendingByStudent[String(entry.student?._id || '')];
      return pending ? { ...entry, pendingSubmissionsCount: pending.size } : entry;
    }),
    [mentorDashboard.students, pendingByStudent]
  );

  const formatContestStart = (contest) => {
    const start = contest.startTime || {};
    const time = `${start.hour}:${String(start.minute ?? 0).padStart(2, '0')} ${start.period || ''}`.trim();
    return start.timezone && start.timezone !== 'Asia/Dhaka' ? `${time} (${start.timezone})` : time;
  };

  const renderContestRail = () => (
    <aside className="tp-card tp-dash__rail" aria-labelledby="tp-dash-contests">
      <div className="tp-card__head">
        <h2 className="tp-card__title" id="tp-dash-contests">
          {language === 'en' ? 'Your contests' : 'আপনার কনটেস্ট'}
        </h2>
        <span className="tp-card__meta">{upcomingContests.length}</span>
      </div>
      {upcomingContests.length === 0 ? (
        <div className="tp-empty">
          <span className="tp-empty__icon"><LuCalendarDays size={18} aria-hidden="true" /></span>
          <p className="tp-empty__title">{language === 'en' ? 'No contests yet' : 'এখনো কোনো কনটেস্ট নেই'}</p>
          <p>{language === 'en' ? 'Contests you create appear here' : 'আপনার তৈরি কনটেস্ট এখানে দেখাবে'}</p>
          <button type="button" className="tp-btn tp-btn--secondary tp-btn--sm" onClick={() => navigate('/make-contest-question')}>
            {language === 'en' ? 'Create a contest' : 'কনটেস্ট তৈরি করুন'}
          </button>
        </div>
      ) : (
        <ul className="tp-dash__contests">
          {upcomingContests.map((contest) => (
            <li key={contest._id} className="tp-dash__contest">
              <div className="tp-dash__contest-copy">
                <span className="tp-dash__contest-name" title={contest.name}>{contest.name}</span>
                <span className="tp-meta">{getRemainingTime(contest)} · {formatContestStart(contest)}</span>
              </div>
              <button
                type="button"
                className="tp-btn tp-btn--ghost tp-btn--sm tp-btn--icon"
                aria-label={language === 'en' ? `Delete ${contest.name}` : `${contest.name} মুছুন`}
                title={language === 'en' ? 'Delete contest' : 'কনটেস্ট মুছুন'}
                onClick={() => setPendingDeleteContest({ id: contest._id, name: contest.name })}
              >
                <LuTrash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );

  const renderMentorWorkspace = () => (
    <div className="mc-workspace tp-dash">
      <MentorCommandBar
        mentorName={user.name}
        overview={mentorDashboard.overview}
        capacity={mentorDashboard.capacity}
        pendingCount={mentorDashboard.pendingRequests.length}
        onLaunchLiveClass={handleLaunchLiveClass}
        onPostAnnouncement={handlePostAnnouncement}
      />
      <div className={`tp-dash__grid${isTeacher ? ' tp-dash__grid--rail' : ''}`}>
        <div className="tp-dash__main">
          <MentorPendingQueue
            requests={mentorDashboard.pendingRequests}
            respondingRequestId={respondingRequestId}
            onRespond={handleRequestResponse}
            acceptingAll={acceptingAll}
            onAcceptAll={handleAcceptAll}
          />
          <CohortInsightsRadar weakSpots={mentorDashboard.cohortWeakSpots} />
          <MentorStudentRoster
            students={rosterStudents}
            onOpenDossier={setDossierStudentId}
          />
        </div>
        {isTeacher && renderContestRail()}
      </div>
    </div>
  );

  const dossier = (
    <>
      <AnimatePresence>
        {dossierStudentId && (
          <StudentDossierDrawer
            key={dossierStudentId}
            studentId={dossierStudentId}
            onClose={handleCloseDossier}
            onAssignmentReviewed={handleAssignmentReviewed}
          />
        )}
      </AnimatePresence>
      {pendingDeleteContest && (
        <ConfirmDialog
          title={language === 'en' ? `Delete “${pendingDeleteContest.name}”?` : `“${pendingDeleteContest.name}” মুছে ফেলবেন?`}
          confirmLabel={language === 'en' ? 'Delete contest' : 'কনটেস্ট মুছুন'}
          cancelLabel={language === 'en' ? 'Cancel' : 'বাতিল'}
          onConfirm={() => handleDeleteContest(pendingDeleteContest.id)}
          onCancel={() => setPendingDeleteContest(null)}
        >
          <p>{language === 'en' ? "Its questions are deleted with it. This can't be undone." : 'এর সব প্রশ্নও মুছে যাবে। এই কাজ আর ফিরিয়ে আনা যাবে না।'}</p>
        </ConfirmDialog>
      )}
    </>
  );

  if (isMentor) {
    return (
      <div className="dashboard-container">
        <Sidebar activeTab={activeTab} user={user} />
        <main className="dashboard-main dashboard-main--mentor">
          <div className="tp-page">
            <div className="tp-page__inner" lang="en">
              {dashboardError ? <div role="alert" className="tp-notice tp-notice--bad">{dashboardError}</div> : null}
              {dashboardLoading ? <MentorDashboardSkeleton /> : null}
              {!dashboardLoading && !dashboardError && renderMentorWorkspace()}
            </div>
          </div>
        </main>
        {dossier}
      </div>
    );
  }

  return (
    <div className="dashboard-container">
      <Sidebar activeTab={activeTab} user={user} />

      <main className="dashboard-main">
        <div className="dashboard-workspace">
          <div className="dashboard-workspace__body">
            {dashboardError ? <div lang="en" role="alert" className="dashboard-empty dashboard-empty--error">{dashboardError}</div> : null}
            {dashboardLoading
              ? (
                <div className="ns-dash-skeleton" role="status" aria-live="polite">
                  <div className="ns-dash-skeleton__masthead">
                    <span className="ns-dash-skeleton__bar ns-dash-skeleton__bar--title" />
                    <div className="ns-dash-skeleton__actions">
                      <span className="ns-dash-skeleton__pill" />
                      <span className="ns-dash-skeleton__pill" />
                    </div>
                  </div>
                  <div className="ns-dash-skeleton__kpis">
                    <span className="ns-dash-skeleton__kpi" />
                    <span className="ns-dash-skeleton__kpi" />
                    <span className="ns-dash-skeleton__kpi" />
                    <span className="ns-dash-skeleton__kpi" />
                  </div>
                  <div className="ns-dash-skeleton__bento">
                    <div className="ns-dash-skeleton__card ns-dash-skeleton__chart" />
                    <div className="ns-dash-skeleton__card ns-dash-skeleton__focus" />
                  </div>
                  <div className="ns-dash-skeleton__card ns-dash-skeleton__heatmap" />
                  <div className="dashboard-empty ns-dash-skeleton__label">{t('dashboard.loading')}</div>
                </div>
              )
              : null}
            {!dashboardLoading && !dashboardError && renderStudentWorkspace()}
          </div>

        </div>
      </main>

      {dossier}
    </div>
  );
}
