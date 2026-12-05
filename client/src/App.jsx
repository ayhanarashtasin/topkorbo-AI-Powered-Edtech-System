/**
 * Root application component for the TopKorbo client.
 *
 * Defines all client-side routes, wraps the app in the language provider and
 * router, and renders global chrome (Navbar, Footer, toast notifications).
 * Heavy page components are code-split via React.lazy so each route only
 * downloads its own bundle on first visit, keeping the initial payload small.
 * The forum routes are nested inside a shared ForumShell layout that provides
 * sidebar navigation and context for the community feature.
 */

import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { useLanguage } from './hooks/useLanguage';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Sidebar, { PersistentSidebarContext } from './components/layout/Sidebar';
import BackendStatusBanner from './components/system/BackendStatusBanner';
// The landing page is the LCP element for first-time visitors, so it stays in
// the entry bundle. Every other route is code-split with lazyWithRetry so a given
// page only downloads its own JS/CSS (and heavy deps like react-pdf, katex,
// framer-motion, socket.io) when it is actually visited, with automatic retry.
import LandingPage from './pages/LandingPage';
import GlobalNotificationListener from './components/notifications/GlobalNotificationListener';
import lazyWithRetry from './utils/lazyWithRetry';
import {
  animateStageEnter,
  animateStageExit,
  animateSubViewTransition,
  COLOR_SCHEME_STORAGE_KEY,
  applyColorScheme,
  getActiveTabFromPath,
  getPanelRole,
  getStoredColorScheme,
  getTransitionDirection,
  isPersistentShellRoute,
  isStudentPanelRoute,
  isTutorPanelRoute,
  mountStudentSwitchers,
  registerRoutePrefetchers,
  runViewTransition
} from './utils/studentMotion';

const loadDashboard = () => import('./pages/Dashboard');
const loadContests = () => import('./pages/Contests');
const loadLeaderboard = () => import('./pages/Leaderboard');
const loadSetting = () => import('./pages/Setting');
const loadQuestionBank = () => import('./pages/QuestionBank');
const loadMockTest = () => import('./pages/MockTest');
const loadBattle = () => import('./pages/Battle');
const loadPricing = () => import('./pages/Pricing');
const loadReadingBooks = () => import('./pages/ReadingBooks');
const loadPracticeHistory = () => import('./pages/PracticeHistory');
const loadStudyRoutine = () => import('./pages/StudyRoutinePage');
const loadFindMentor = () => import('./pages/FindMentor');
const loadMyClass = () => import('./pages/MyClass');
const loadStudentLiveClass = () => import('./pages/StudentLiveClass');
const loadIeltsPrep = () => import('./pages/IeltsPrep');
const loadSupport = () => import('./pages/Support');
const loadForumShell = () => import('./components/forum/ForumShell');
const loadForum = () => import('./pages/Forum');
const loadUploadQuestion = () => import('./pages/UploadQuestion');
const loadMentorLiveClass = () => import('./pages/MentorLiveClass');
const loadBecomeTeacher = () => import('./pages/BecomeTeacher');
const loadMakeContestQuestion = () => import('./pages/MakeContestQuestion');
const loadCheatingVerify = () => import('./pages/CheatingVerify');
const loadIeltsTeacher = () => import('./pages/IeltsTeacher');
const loadIeltsListeningUpload = () => import('./pages/IeltsListeningUpload');
const loadIeltsReadingUpload = () => import('./pages/IeltsReadingUpload');
const loadIeltsWritingUpload = () => import('./pages/IeltsWritingUpload');
const loadIeltsSpeakingUpload = () => import('./pages/IeltsSpeakingUpload');

const STUDENT_PAGE_TITLES = {
  '/dashboard': 'db.menu.dashboard',
  '/forum': 'db.menu.forum',
  '/reading-books': 'db.menu.reading_books',
  '/practice-history': 'db.menu.practice_history',
  '/student/find-mentor': 'mentor.directory.title'
};

registerRoutePrefetchers({
  '/dashboard': loadDashboard,
  '/forum': () => Promise.all([loadForumShell(), loadForum()]),
  '/study-routine': loadStudyRoutine,
  '/reading-books': loadReadingBooks,
  '/qbank': loadQuestionBank,
  '/mock-test': loadMockTest,
  '/practice-history': loadPracticeHistory,
  '/student/find-mentor': loadFindMentor,
  '/my-class': loadMyClass,
  '/student/live-class': loadStudentLiveClass,
  '/battle': loadBattle,
  '/contests': loadContests,
  '/ielts-prep': loadIeltsPrep,
  '/pricing': loadPricing,
  '/support': loadSupport,
  '/setting': loadSetting,
  '/upload-question': loadUploadQuestion,
  '/mentor/live-class': loadMentorLiveClass,
  '/teacher': loadBecomeTeacher,
  '/make-contest-question': loadMakeContestQuestion,
  '/cheating-verify': loadCheatingVerify,
  '/ielts-teacher': loadIeltsTeacher,
  '/ielts-teacher/listening/upload': loadIeltsListeningUpload,
  '/ielts-teacher/reading/upload': loadIeltsReadingUpload,
  '/ielts-teacher/writing/upload': loadIeltsWritingUpload,
  '/ielts-teacher/speaking/upload': loadIeltsSpeakingUpload
});

const Dashboard = lazyWithRetry(loadDashboard);
const Contests = lazyWithRetry(loadContests);
const Leaderboard = lazyWithRetry(loadLeaderboard);
const BecomeTeacher = lazyWithRetry(loadBecomeTeacher);
const Setting = lazyWithRetry(loadSetting);
const UploadQuestion = lazyWithRetry(loadUploadQuestion);
const QuestionBank = lazyWithRetry(loadQuestionBank);
const BoardQuestionsView = lazyWithRetry(() => import('./pages/BoardQuestionsView'));
const VarsityWrittenView = lazyWithRetry(() => import('./pages/VarsityWrittenView'));
const MockTest = lazyWithRetry(loadMockTest);
const MockTestExam = lazyWithRetry(() => import('./pages/MockTestExam'));
const Battle = lazyWithRetry(loadBattle);
const MakeContestQuestion = lazyWithRetry(loadMakeContestQuestion);
const MakeContestQuestionNext = lazyWithRetry(() => import('./pages/MakeContestQuestionNext'));
const MakeContestQuestionNextTwo = lazyWithRetry(() => import('./pages/MakeContestQuestionNextTwo'));
const MakeContestQuestionChooseQBank = lazyWithRetry(() => import('./pages/MakeContestQuestionChooseQBank'));
const MakeContestQuestionConfirm = lazyWithRetry(() => import('./pages/MakeContestQuestionConfirm'));
const Pricing = lazyWithRetry(loadPricing);
const MentorPricing = lazyWithRetry(() => import('./pages/MentorPricing'));
const PaymentStatus = lazyWithRetry(() => import('./pages/PaymentStatus'));
const ReadingBooks = lazyWithRetry(loadReadingBooks);
const UploadBook = lazyWithRetry(() => import('./pages/UploadBook'));
const ReadingBookView = lazyWithRetry(() => import('./pages/ReadingBookView'));
const PracticeHistory = lazyWithRetry(loadPracticeHistory);
const StudyRoutinePage = lazyWithRetry(loadStudyRoutine);
const FindMentor = lazyWithRetry(loadFindMentor);
const MyClass = lazyWithRetry(loadMyClass);
const MentorLiveClass = lazyWithRetry(loadMentorLiveClass);
const StudentLiveClass = lazyWithRetry(loadStudentLiveClass);
const IeltsPrep = lazyWithRetry(loadIeltsPrep);
const IeltsTeacher = lazyWithRetry(loadIeltsTeacher);
const IeltsListeningUpload = lazyWithRetry(loadIeltsListeningUpload);
const IeltsReadingUpload = lazyWithRetry(loadIeltsReadingUpload);
const IeltsWritingUpload = lazyWithRetry(loadIeltsWritingUpload);
const IeltsSpeakingUpload = lazyWithRetry(loadIeltsSpeakingUpload);
const IeltsListening = lazyWithRetry(() => import('./pages/IeltsListening'));
const IeltsReading = lazyWithRetry(() => import('./pages/IeltsReading'));
const CheatingVerify = lazyWithRetry(loadCheatingVerify);
const Support = lazyWithRetry(loadSupport);
const SupportTicketDetails = lazyWithRetry(() => import('./pages/SupportTicketDetails'));
const IeltsWriting = lazyWithRetry(() => import('./pages/IeltsWriting'));
const IeltsSpeaking = lazyWithRetry(() => import('./pages/IeltsSpeaking'));
const IeltsListeningPractice = lazyWithRetry(() => import('./pages/IeltsListeningPractice'));
const IeltsReadingPractice = lazyWithRetry(() => import('./pages/IeltsReadingPractice'));
const IeltsWritingPractice = lazyWithRetry(() => import('./pages/IeltsWritingPractice'));
const IeltsWritingDemo = lazyWithRetry(() => import('./pages/IeltsWritingDemo'));
const IeltsSpeakingPractice = lazyWithRetry(() => import('./pages/IeltsSpeakingPractice'));
const IeltsSpeakingDemo = lazyWithRetry(() => import('./pages/IeltsSpeakingDemo'));

// === Forum / Community ===
const ForumShell = lazyWithRetry(loadForumShell);
const Forum = lazyWithRetry(loadForum);
const ForumPostDetail = lazyWithRetry(() => import('./pages/ForumPostDetail'));
const ForumCompose = lazyWithRetry(() => import('./pages/ForumCompose'));
const ForumSearch = lazyWithRetry(() => import('./pages/ForumSearch'));
const ForumUserProfile = lazyWithRetry(() => import('./pages/ForumUserProfile'));
const ForumBookmarks = lazyWithRetry(() => import('./pages/ForumBookmarks'));
import { renderAdminRoutes } from './admin/routes/AdminRoutes';

import './styles/index.css';
import './styles/animations.css';
import './pages/Dashboard.css';
import './styles/forum.css';
import PageSession from './components/common/PageSession';
import './styles/student-nousa.css';
import './styles/tutor-nousa.css';

function LandingShell({ initialAuthMode = null }) {
  return (
    <>
      <Navbar initialAuthMode={initialAuthMode} />
      <LandingPage />
      <Footer />
    </>
  );
}

function readStoredStudentUser() {
  if (typeof window === 'undefined') {
    return { name: 'Student', avatar: '', role: 'student' };
  }
  try {
    return {
      name: localStorage.getItem('topkorbo_name') || 'Student',
      avatar: localStorage.getItem('topkorbo_avatar') || '',
      role: localStorage.getItem('topkorbo_role') || 'student'
    };
  } catch {
    return { name: 'Student', avatar: '', role: 'student' };
  }
}

function AppContent() {
  const location = useLocation();
  const { language, t, loading: languageLoading } = useLanguage();
  const titleKey = STUDENT_PAGE_TITLES[location.pathname.replace(/\/$/, '').toLowerCase()];
  const pageTitle = titleKey && !languageLoading ? t(titleKey) : '';
  const stageRef = useRef(null);
  const [shellUser, setShellUser] = useState(readStoredStudentUser);
  const [displayLocation, setDisplayLocation] = useState(location);
  const transitionDirRef = useRef(1);
  const isFirstRenderRef = useRef(true);
  const prevSubLocRef = useRef(location);
  const pendingStageEnterRef = useRef(false);

  // 'student' | 'tutor' (teacher and mentor accounts) | null (admin keeps its own shell)
  const panelRole = useMemo(() => {
    const fromShell = getPanelRole(shellUser?.role || 'student');
    return fromShell === 'student' ? getPanelRole() : fromShell;
  }, [shellUser?.role]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const canUseViewTransition =
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !prefersReducedMotion;
  // Theme & persistent shell derive from activeLocation below once path checks resolve.
  const usePersistentShell = isPersistentShellRoute(location.pathname, panelRole);
  const bothPersistent =
    usePersistentShell && isPersistentShellRoute(displayLocation.pathname, panelRole);
  const holdForTransition =
    displayLocation.pathname !== location.pathname &&
    ((bothPersistent && !prefersReducedMotion) || (!bothPersistent && canUseViewTransition));
  const activeLocation = holdForTransition ? displayLocation : location;
  const useStudentTheme = panelRole === 'student' && isStudentPanelRoute(activeLocation.pathname);
  const useTutorTheme = panelRole === 'tutor' && isTutorPanelRoute(activeLocation.pathname);
  const displayIsPersistent = isPersistentShellRoute(activeLocation.pathname, panelRole);
  const liveActiveTab = getActiveTabFromPath(location.pathname);

  const syncUser = useCallback((nextUser) => {
    if (!nextUser) return;
    setShellUser((prev) => {
      const nextName = nextUser.name || prev.name;
      const nextAvatar = nextUser.avatar !== undefined ? nextUser.avatar : prev.avatar;
      const nextRole = nextUser.role || prev.role;
      if (prev.name === nextName && prev.avatar === nextAvatar && prev.role === nextRole) {
        return prev;
      }
      return { ...prev, name: nextName, avatar: nextAvatar, role: nextRole };
    });
  }, []);

  const sidebarCtxValue = useMemo(() => ({ syncUser }), [syncUser]);

  useEffect(() => {
    if (!pageTitle) return undefined;
    const previousTitle = document.title;
    document.title = `${pageTitle} | TopKorbo`;
    return () => { document.title = previousTitle; };
  }, [pageTitle]);

  // Scope the Nousa panel themes strictly to their own routes
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (useStudentTheme) {
      root.dataset.studentPanel = 'true';
    } else {
      delete root.dataset.studentPanel;
    }
    if (useTutorTheme) {
      root.dataset.tutorPanel = 'true';
    } else {
      delete root.dataset.tutorPanel;
    }
    applyColorScheme(getStoredColorScheme());
    const handleStorage = (event) => {
      if (event.key === null || event.key === COLOR_SCHEME_STORAGE_KEY) {
        applyColorScheme(getStoredColorScheme());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [useStudentTheme, useTutorTheme]);

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.studentPanel;
      delete document.documentElement.dataset.tutorPanel;
    };
  }, []);

  // Mount ONE centralized Nousa liquid switcher & click-spring engine across all panel pages
  useEffect(() => {
    if (!displayIsPersistent || !stageRef.current) return undefined;
    return mountStudentSwitchers(stageRef.current);
  }, [displayIsPersistent]);

  // Keep rendering the outgoing route until its exit (or View Transition) captures.
  // Clear exit effects on commit or interruption cleanly.
  useLayoutEffect(() => {
    if (displayLocation.pathname === location.pathname) return undefined;

    const direction = getTransitionDirection(
      displayLocation.pathname,
      location.pathname,
      displayLocation.search,
      location.search
    );

    if (!bothPersistent) {
      pendingStageEnterRef.current = false;
      let active = true;
      if (!canUseViewTransition) {
        Promise.resolve().then(() => {
          if (active) setDisplayLocation(location);
        });
        return () => {
          active = false;
        };
      }

      runViewTransition(() => {
        if (active) flushSync(() => setDisplayLocation(location));
      }, direction);
      return () => {
        active = false;
      };
    }

    const exit = animateStageExit(stageRef.current, direction);
    if (!exit) {
      pendingStageEnterRef.current = !prefersReducedMotion;
      transitionDirRef.current = direction;
      let active = true;
      Promise.resolve().then(() => {
        if (active) setDisplayLocation(location);
      });
      return () => {
        active = false;
      };
    }

    pendingStageEnterRef.current = true;
    transitionDirRef.current = direction;
    let active = true;
    exit.finished.then(() => {
      if (active) setDisplayLocation(location);
    });
    return () => {
      active = false;
      exit.cancel();
    };
  }, [location, displayLocation, bothPersistent, canUseViewTransition, prefersReducedMotion]);

  // Phase 2: Enter incoming student view smoothly (700ms expo.out) once swapped
  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (!displayIsPersistent || !stageRef.current) return;

    // Reset scrollable containers inside the new view to top
    const scrollEl = stageRef.current.querySelector(
      '.dashboard-workspace, .study-routine-main, .practice-history-main, .contests-content, .ielts-prep-main, .forum-main, .dashboard-settings, .live-page, .find-mentor-page, .reading-library-page > .dashboard-main, .rb-workspace, .qbank-workspace, .mock-dashboard-main, .ba-main, .mc-workspace, .setting-shell > .setting-main, .tp-page, .uq-workspace, .dashboard-teacher-body, .cc-page__content, .pv-workspace, .ielts-teacher-main, .ielts-upload-content, .ielts-reading-upload-content, .ielts-writing-upload-content, .ielts-speaking-upload-content'
    );
    if (scrollEl) scrollEl.scrollTop = 0;

    if (pendingStageEnterRef.current) {
      pendingStageEnterRef.current = false;
      animateStageEnter(stageRef.current, transitionDirRef.current);
    }
  }, [displayLocation.pathname, displayIsPersistent]);

  // Phase 3: Directional sub-view slide for query-driven steps, sections, & drill-downs
  useLayoutEffect(() => {
    if (!displayIsPersistent || !stageRef.current) return undefined;
    const prev = prevSubLocRef.current;
    if (prev.pathname !== activeLocation.pathname || prev.search === activeLocation.search) {
      return undefined;
    }

    const dir = getTransitionDirection(
      prev.pathname,
      activeLocation.pathname,
      prev.search,
      activeLocation.search
    );
    const prevStep = new URLSearchParams(prev.search).get('step');
    const nextStep = new URLSearchParams(activeLocation.search).get('step');
    if (prevStep !== nextStep) {
      const wizardScroll = stageRef.current.querySelector('.mock-dashboard-main, .ba-main');
      if (wizardScroll) wizardScroll.scrollTop = 0;
    }
    const anim = animateSubViewTransition(stageRef.current, dir);
    return () => anim?.cancel?.();
  }, [activeLocation.pathname, activeLocation.search, displayIsPersistent]);

  useEffect(() => {
    prevSubLocRef.current = activeLocation;
  }, [activeLocation]);

  const routeTree = (
    <Suspense fallback={<RouteFallback />}>
      {titleKey && languageLoading ? <RouteFallback /> : (
        <Routes location={activeLocation}>
          <Route
            path="/"
            element={<LandingShell />}
          />
          <Route path="/signup" element={<LandingShell initialAuthMode="signup" />} />
          <Route path="/login" element={<LandingShell initialAuthMode="login" />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/contests" element={<Contests />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/qbank" element={<QuestionBank />} />
          <Route path="/qbank/source-questions" element={<BoardQuestionsView />} />
          <Route path="/qbank/varsity-written" element={<VarsityWrittenView />} />
          <Route path="/setting" element={<Setting />} />
          <Route path="/settings" element={<Setting />} />
          <Route path="/teacher" element={<BecomeTeacher />} />
          <Route path="/upload-question" element={<UploadQuestion />} />
          <Route path="/mock-test" element={<MockTest />} />
          <Route path="/mock-test/exam" element={<MockTestExam />} />
          <Route path="/study-routine" element={<PageSession title="Study Routine" activeTab="study-routine"><StudyRoutinePage /></PageSession>} />
          <Route path="/practice-history" element={<PageSession title={t('db.menu.practice_history')} titleLang={language} activeTab="practice-history"><PracticeHistory /></PageSession>} />
          <Route path="/student/find-mentor" element={<FindMentor />} />
          <Route path="/my-class" element={<PageSession title="My Class" activeTab="my-class"><MyClass /></PageSession>} />
          <Route path="/battle" element={<Battle />} />
          <Route path="/make-contest-question" element={<MakeContestQuestion />} />
          <Route path="/make-contest-question/next" element={<MakeContestQuestionNext />} />
          <Route path="/make-contest-question/next-two" element={<MakeContestQuestionNextTwo />} />
          <Route path="/make-contest-question/choose-qbank" element={<MakeContestQuestionChooseQBank />} />
          <Route path="/make-contest-question/confirm" element={<MakeContestQuestionConfirm />} />
          <Route path="/cheating-verify" element={<CheatingVerify />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/mentor-pricing" element={<MentorPricing />} />
          <Route path="/payment-status" element={<PaymentStatus />} />
          <Route path="/reading-books" element={<PageSession title={t('db.menu.reading_books')} titleLang={language} activeTab="reading-books"><ReadingBooks /></PageSession>} />
          <Route path="/reading-books/upload" element={<PageSession title="Upload a Book" activeTab="reading-books"><UploadBook /></PageSession>} />
          <Route path="/reading-books/:bookId/:chapterId" element={<PageSession title="Reading Books" activeTab="reading-books"><ReadingBookView /></PageSession>} />
          <Route path="/mentor/live-class" element={<MentorLiveClass />} />
          <Route path="/student/live-class" element={<PageSession title="Live Class" activeTab="live-class"><StudentLiveClass /></PageSession>} />
          <Route path="/ielts-prep" element={<IeltsPrep />} />
          <Route path="/ielts-teacher" element={<IeltsTeacher />} />
          <Route path="/ielts-teacher/listening/upload" element={<IeltsListeningUpload />} />
          <Route path="/ielts-teacher/reading/upload" element={<IeltsReadingUpload />} />
          <Route path="/ielts-teacher/writing/upload" element={<IeltsWritingUpload />} />
          <Route path="/ielts-teacher/speaking/upload" element={<IeltsSpeakingUpload />} />
          <Route path="/ielts-prep/listening" element={<IeltsListening />} />
          <Route path="/ielts-prep/reading" element={<IeltsReading />} />
          <Route path="/ielts-prep/writing" element={<IeltsWriting />} />
          <Route path="/ielts-prep/speaking" element={<IeltsSpeaking />} />
          <Route path="/ielts-prep/listening/practice" element={<IeltsListeningPractice />} />
          <Route path="/ielts-prep/reading/practice" element={<IeltsReadingPractice />} />
          <Route path="/ielts-prep/writing/practice" element={<IeltsWritingPractice />} />
          <Route path="/ielts-prep/writing/demo" element={<IeltsWritingDemo />} />
          <Route path="/ielts-prep/speaking/practice" element={<IeltsSpeakingPractice />} />
          <Route path="/ielts-prep/speaking/demo" element={<IeltsSpeakingDemo />} />
          <Route path="/support" element={<Support />} />
          <Route path="/support/:ticketId" element={<SupportTicketDetails />} />

          {renderAdminRoutes()}

          {/* Forum routes are nested under ForumShell, which provides the
              shared sidebar layout, forum context, and real-time socket
              connection for all community pages. */}
          <Route element={
            <PageSession
              title={t('features.forum.title')}
              titleLang={language}
              activeTab="forum"
            >
              <ForumShell />
            </PageSession>
          }>
            <Route path="/forum" element={<Forum />} />
            <Route path="/forum/compose" element={<ForumCompose />} />
            <Route path="/forum/post/:id" element={<ForumPostDetail />} />
            <Route path="/forum/search" element={<ForumSearch />} />
            <Route path="/forum/bookmarks" element={<ForumBookmarks />} />
            <Route path="/forum/u/:id" element={<ForumUserProfile />} />
          </Route>
        </Routes>
      )}
    </Suspense>
  );

  return (
    <>
      <BackendStatusBanner />
      <GlobalNotificationListener />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          // Tutor errors stay twice as long (HIG: avoid time-boxed messages); they also show next
          // to the field or inside the dialog, and hovering pauses them
          ...(panelRole === 'tutor' ? { error: { duration: 8000 } } : {}),
          style: {
            background: '#1b1a17',
            color: '#f1efe9',
            fontWeight: '500',
            borderRadius: '10px',
            boxShadow: '0 8px 24px rgba(27,26,23,0.18)'
          }
        }}
      />
      <PaywallListener />
      {displayIsPersistent ? (
        <PersistentSidebarContext.Provider value={sidebarCtxValue}>
          <div className="ns-persistent-shell">
            {panelRole === 'tutor' ? (
              <a
                className="tp-skip-link"
                href="#ns-stage"
                onClick={(event) => {
                  // Focus the page without touching the URL, so the router and the motion engine stay put.
                  // The stage is focusable only for this hand-off, so clicks on the page never focus it.
                  event.preventDefault();
                  const stage = document.getElementById('ns-stage');
                  // land on the page's own scroller when it has one, so PageDown keeps working
                  const target = ['.tp-page', '.pv-workspace', 'main'].map((sel) => stage?.querySelector(sel)).find(Boolean) || stage;
                  if (!target) return;
                  target.tabIndex = -1;
                  target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
                  target.focus();
                }}
              >
                {t('tp.skip_to_content')}
              </a>
            ) : null}
            <Sidebar isPersistentHost activeTab={liveActiveTab} user={shellUser} />
            <div className="ns-persistent-stage" id="ns-stage" ref={stageRef}>
              {routeTree}
            </div>
          </div>
        </PersistentSidebarContext.Provider>
      ) : (
        routeTree
      )}
    </>
  );
}

/**
 * PaywallListener — routes the user to /pricing when any API call reports a
 * plan limit / upgrade-required response (see utils/paywall.js, which toasts
 * and dispatches the `topkorbo:paywall` event).
 */
function PaywallListener() {
  const navigate = useNavigate();
  useEffect(() => {
    const onPaywall = () => navigate('/pricing');
    window.addEventListener('topkorbo:paywall', onPaywall);
    return () => window.removeEventListener('topkorbo:paywall', onPaywall);
  }, [navigate]);
  return null;
}

/**
 * Lightweight fallback shown while a lazily-loaded route chunk downloads.
 * Intentionally minimal (no heavy deps) so it never delays the first paint.
 */
function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="Loading"
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <div className="route-fallback-spinner" />
    </div>
  );
}

function App() {
  return (
    <LanguageProvider>
      <Router>
        <ForumErrorBoundary>
          <AppContent />
        </ForumErrorBoundary>
      </Router>
    </LanguageProvider>
  );
}

/**
 * ForumErrorBoundary — surfaces render errors instead of a blank white page.
 * Logs diagnostics for developers while keeping production error details
 * out of the rendered page.
 */
class ForumErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('[ForumErrorBoundary]', error, info);
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      window.__lastForumError = { message: String(error?.message || error), stack: error?.stack, info };
    }
  }
  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };
  handleHome = () => {
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            maxWidth: 600,
            margin: '60px auto',
            padding: '32px 24px',
            borderRadius: 16,
            background: '#fffdfb',
            border: '1px solid #e6ccb2',
            boxShadow: '0 10px 30px rgba(140, 90, 60, 0.1)',
            textAlign: 'center',
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif'
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: '#fff1f0',
              color: '#cf1322',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 24,
              margin: '0 auto 16px'
            }}
          >
            ⚠️
          </div>
          <h2 style={{ margin: '0 0 8px', color: '#251817', fontFamily: 'Outfit, sans-serif', fontSize: '1.4rem' }}>
            Something went wrong rendering this page
          </h2>
          <p style={{ margin: '0 0 20px', color: '#5c4d4c', fontSize: '0.95rem', lineHeight: 1.5 }}>
            A temporary component or network issue occurred while loading this view.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                padding: '10px 20px',
                borderRadius: 10,
                background: 'linear-gradient(135deg, #C08552, #8C5A3C)',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.9rem',
                boxShadow: '0 4px 12px rgba(140, 90, 60, 0.25)'
              }}
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              style={{
                padding: '10px 20px',
                borderRadius: 10,
                background: '#f7ebe1',
                color: '#4b2e2b',
                border: '1px solid #e6ccb2',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.9rem'
              }}
            >
              Back to Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default App;
