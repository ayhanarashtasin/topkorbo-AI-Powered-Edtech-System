import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import LiveClassRoom from '../components/liveclass/LiveClassRoom';
import {
  cancelMentorScheduledLiveClass,
  endMentorLiveClass,
  fetchMentorLiveDashboard,
  scheduleMentorLiveClass,
  startMentorLiveClass,
  updateMentorScheduledLiveClass,
} from '../services/liveClassApi';
import { fetchMentorDashboard } from '../services/mentorApi';
import { DisconnectReason } from 'livekit-client';
import { LuCalendarDays, LuUsers, LuPencil, LuPlay, LuCircleAlert, LuSearch, LuCheck, LuX } from 'react-icons/lu';
import ConfirmDialog from '../components/common/ConfirmDialog';
import { useLanguage } from '../hooks/useLanguage';

const emptyDashboard = {
  sessionsThisWeek: 0,
  weeklyLimit: 4,
  activeSession: null,
  scheduledSessions: [],
  classHistory: [],
};

const TEMPLATE_TITLES = {
  en: [
    'Weekly Doubt Clearing Session',
    'Mock Test Question Analysis',
    'Important Problem Solving Class',
    'Concept Breakdown & Quick Revision',
    'Exam Strategy & Time Management',
  ],
  bn: [
    'সাপ্তাহিক প্রশ্নোত্তর সেশন',
    'মক টেস্টের প্রশ্ন বিশ্লেষণ',
    'গুরুত্বপূর্ণ সমস্যা সমাধান ক্লাস',
    'ধারণা ব্যাখ্যা ও দ্রুত রিভিশন',
    'পরীক্ষার কৌশল ও সময় ব্যবস্থাপনা',
  ],
};

export default function MentorLiveClass() {
  const { language } = useLanguage();
  const en = language === 'en';
  const L = (enText, bnText) => (en ? enText : bnText);
  const [user] = useState({
    name: localStorage.getItem('topkorbo_name') || 'Mentor',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'tutor',
  });

  const [scheduleForm, setScheduleForm] = useState({
    editingSessionId: '',
    title: L('Weekly Live Class', 'সাপ্তাহিক লাইভ ক্লাস'),
    scheduledStart: '',
    durationMinutes: '60',
    description: '',
    audienceType: 'all_accepted',
    studentIds: [],
  });

  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [acceptedStudents, setAcceptedStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [connection, setConnection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cancelSession, setCancelSession] = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'completed' | 'cancelled'

  const formatDisconnectReason = useCallback((reason) => {
    if (reason === undefined || reason === null) return '';
    const name = DisconnectReason[reason] || String(reason);
    const isEn = language === 'en';
    if (name === 'DUPLICATE_IDENTITY') {
      return isEn
        ? 'You joined this class from another tab or device, so this one was disconnected.'
        : 'অন্য একটি ট্যাব বা ডিভাইস থেকে যোগ দেওয়ায় এখানকার সংযোগ বিচ্ছিন্ন হয়েছে।';
    }
    if (name === 'ROOM_DELETED') {
      return isEn
        ? 'The live session was closed. You can restart or rejoin whenever you are ready.'
        : 'লাইভ সেশন বন্ধ হয়েছে। প্রস্তুত হলে আবার শুরু করতে বা যোগ দিতে পারবেন।';
    }
    if (name === 'JOIN_FAILURE') {
      return isEn
        ? "Couldn't join the live room. Check camera and microphone permissions, then try again."
        : 'লাইভ রুমে যোগ দেওয়া যায়নি। ক্যামেরা ও মাইক্রোফোনের অনুমতি দেখে আবার চেষ্টা করুন।';
    }
    return isEn ? `Disconnected: ${name}.` : `সংযোগ বিচ্ছিন্ন: ${name}।`;
  }, [language]);

  const formatClassTime = useCallback((value) => {
    const isEn = language === 'en';
    if (!value) return isEn ? 'Time not set' : 'সময় ঠিক করা হয়নি';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return isEn ? 'Time not set' : 'সময় ঠিক করা হয়নি';
    return date.toLocaleString(isEn ? [] : 'bn-BD-u-nu-latn', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }, [language]);

  const toDateTimeInputValue = useCallback((value) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const [liveData, mentorData] = await Promise.all([
        fetchMentorLiveDashboard(),
        fetchMentorDashboard(),
      ]);
      setDashboard({ ...emptyDashboard, ...(liveData || {}) });
      setAcceptedStudents(Array.isArray(mentorData?.students) ? mentorData.students : []);
    } catch (err) {
      setError(err.message || (language === 'en' ? 'Failed to load live class dashboard.' : 'লাইভ ক্লাসের তথ্য লোড করা যায়নি।'));
    }
  }, [language]);

  useEffect(() => {
    if (!['tutor', 'teacher'].includes(user.role)) {
      window.location.href = '/dashboard';
      return;
    }
    const currentPlan = localStorage.getItem('topkorbo_plan') || 'free';
    if (user.role === 'tutor' && !['mentor_pro', 'mentor_3months', 'mentor_6months', 'mentor_yearly'].includes(currentPlan)) {
      window.location.href = '/mentor-pricing';
      return;
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDashboard();
    const timer = window.setInterval(loadDashboard, 15000);
    return () => window.clearInterval(timer);
  }, [user.role, loadDashboard]);

  const updateScheduleForm = (field, value) => {
    setScheduleForm((prev) => ({ ...prev, [field]: value }));
  };

  const toggleScheduleStudent = (studentId) => {
    setScheduleForm((prev) => {
      const current = new Set(prev.studentIds);
      if (current.has(studentId)) current.delete(studentId);
      else current.add(studentId);
      return { ...prev, studentIds: Array.from(current) };
    });
  };

  const selectAllStudents = () => {
    const allIds = acceptedStudents.map((entry) => String(entry.student?._id || '')).filter(Boolean);
    setScheduleForm((prev) => ({ ...prev, studentIds: allIds }));
  };

  const clearSelectedStudents = () => {
    setScheduleForm((prev) => ({ ...prev, studentIds: [] }));
  };

  const resetScheduleForm = () => {
    setScheduleForm({
      editingSessionId: '',
      title: L('Weekly Live Class', 'সাপ্তাহিক লাইভ ক্লাস'),
      scheduledStart: '',
      durationMinutes: '60',
      description: '',
      audienceType: 'all_accepted',
      studentIds: [],
    });
  };

  const handleEditScheduledClass = (session) => {
    setError('');
    setScheduleForm({
      editingSessionId: session._id,
      title: session.title || L('Weekly Live Class', 'সাপ্তাহিক লাইভ ক্লাস'),
      scheduledStart: toDateTimeInputValue(session.scheduledStart),
      durationMinutes: String(session.durationMinutes || 60),
      description: session.description || '',
      audienceType: session.audienceType || 'all_accepted',
      studentIds: Array.isArray(session.invitedStudents)
        ? session.invitedStudents.map((id) => String(id))
        : [],
    });
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  const handleScheduleClass = async () => {
    try {
      setBusy(true);
      setError('');
      const payload = {
        title: scheduleForm.title,
        description: scheduleForm.description,
        scheduledStart: new Date(scheduleForm.scheduledStart).toISOString(),
        durationMinutes: Number(scheduleForm.durationMinutes) || 60,
        audienceType: scheduleForm.audienceType,
        studentIds: scheduleForm.studentIds,
      };
      if (scheduleForm.editingSessionId) {
        await updateMentorScheduledLiveClass(scheduleForm.editingSessionId, payload);
      } else {
        await scheduleMentorLiveClass(payload);
      }
      resetScheduleForm();
      await loadDashboard();
    } catch (err) {
      setError(err.message || (en ? `Failed to ${scheduleForm.editingSessionId ? 'update' : 'schedule'} live class.` : 'লাইভ ক্লাস সংরক্ষণ করা যায়নি।'));
    } finally {
      setBusy(false);
    }
  };

  const handleStartClass = async (session = null) => {
    try {
      setBusy(true);
      setError('');
      const data = await startMentorLiveClass({
        title: session?.title || 'Live Class',
        roomName: dashboard.activeSession?.roomName || session?.roomName || '',
        sessionId: session?._id || '',
      });
      setConnection(data);
      setDashboard((prev) => ({
        ...prev,
        sessionsThisWeek: data.sessionsThisWeek,
        weeklyLimit: data.weeklyLimit,
        activeSession: data.session,
        scheduledSessions: (prev.scheduledSessions || []).filter((item) => item._id !== data.session?._id),
      }));
    } catch (err) {
      setError(err.message || L('Failed to start live class.', 'লাইভ ক্লাস শুরু করা যায়নি।'));
    } finally {
      setBusy(false);
    }
  };

  const handleEndClass = async () => {
    if (!dashboard.activeSession?._id) return;
    try {
      setBusy(true);
      await endMentorLiveClass(dashboard.activeSession._id);
      setConnection(null);
      await loadDashboard();
    } catch (err) {
      setError(err.message || L('Failed to end live class.', 'লাইভ ক্লাস শেষ করা যায়নি।'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelScheduledClass = async (session) => {
    if (!session?._id) return;

    try {
      setBusy(true);
      setError('');
      await cancelMentorScheduledLiveClass(session._id);
      setCancelSession(null);
      if (scheduleForm.editingSessionId === session._id) {
        resetScheduleForm();
      }
      await loadDashboard();
    } catch (err) {
      setError(err.message || L('Failed to cancel scheduled class.', 'নির্ধারিত ক্লাস বাতিল করা যায়নি।'));
      setCancelError(err.message || L("Couldn't cancel the class. Try again.", 'ক্লাস বাতিল করা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      setBusy(false);
    }
  };

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return acceptedStudents;
    const q = studentSearch.toLowerCase();
    return acceptedStudents.filter((entry) => {
      const name = (entry.student?.name || '').toLowerCase();
      const stream = (entry.student?.stream || '').toLowerCase();
      const college = (entry.student?.collegeName || '').toLowerCase();
      return name.includes(q) || stream.includes(q) || college.includes(q);
    });
  }, [acceptedStudents, studentSearch]);

  const filteredHistory = useMemo(() => {
    const history = dashboard.classHistory || [];
    if (historyFilter === 'completed') return history.filter((item) => item.status === 'completed');
    if (historyFilter === 'cancelled') return history.filter((item) => item.status === 'cancelled');
    return history;
  }, [dashboard.classHistory, historyFilter]);

  const usagePercent = Math.min(
    100,
    Math.round(((dashboard.sessionsThisWeek || 0) / (dashboard.weeklyLimit || 4)) * 100)
  );

  return (
    <div className="dashboard-container">
      <Sidebar activeTab="live-class" user={user} />
      <main className="dashboard-main">
        <div className="tp-page">
          <div className="tp-page__inner">
            <header className="tp-head">
              <div className="tp-head__copy">
                <h1 className="tp-head__title">{L('Live classes', 'লাইভ ক্লাস')}</h1>
                <p className="tp-head__sub">
                  {L('Schedule a class, start it on time and teach your students with video and screen sharing', 'ক্লাসের সময় ঠিক করুন, সময়মতো শুরু করুন এবং ভিডিও ও স্ক্রিন শেয়ার করে শিক্ষার্থীদের পড়ান')}
                </p>
              </div>

              <div className="tp-stat tp-live__quota">
                <span className="tp-stat__label">{L('Classes this week', 'এই সপ্তাহের ক্লাস')}</span>
                <span className="tp-stat__value">
                  {dashboard.sessionsThisWeek}<small>/{dashboard.weeklyLimit}</small>
                </span>
                <span className="tp-meter" aria-hidden="true">
                  <i style={{ width: `${Math.max(2, usagePercent)}%` }} />
                </span>
              </div>
            </header>

            {error ? (
              <div className="tp-notice tp-notice--bad" role="alert">
                <LuCircleAlert size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Active live room */}
            {connection ? (
              <section className="tp-card tp-live__room" aria-label={L('Live classroom', 'লাইভ ক্লাসরুম')}>
                <LiveClassRoom
                  token={connection.token}
                  wsUrl={connection.wsUrl}
                  mode="mentor"
                  connect={true}
                  sessionTitle={connection.session?.title || L('Live class', 'লাইভ ক্লাস')}
                  onConnected={() => {
                    setError('');
                  }}
                  onError={(err) => {
                    console.error('LiveKit mentor connection error:', err);
                    const msg = err?.message || '';
                    if (msg.toLowerCase().includes('permission denied') || msg.toLowerCase().includes('notallowederror')) {
                      setError(L('The browser blocked the camera or microphone. Allow both in the address bar, then reload the page.', 'ব্রাউজার ক্যামেরা বা মাইক্রোফোন আটকে দিয়েছে। ঠিকানা বার থেকে দুটোই চালু করে পেজটি আবার লোড করুন।'));
                    } else {
                      setError(L(`Couldn't connect to the live room: ${msg}`, `লাইভ রুমে যুক্ত হওয়া যায়নি: ${msg}`));
                    }
                  }}
                  onDisconnected={(reason) => {
                    setConnection(null);
                    loadDashboard();
                    setError((prev) => prev || L(`Live class ended. ${formatDisconnectReason(reason)}`, `লাইভ ক্লাস শেষ হয়েছে। ${formatDisconnectReason(reason)}`));
                  }}
                  onEndClass={handleEndClass}
                />
              </section>
            ) : null}

            {/* A class is running but this tab is not connected */}
            {!connection && dashboard.activeSession ? (
              <section className="tp-card tp-card--mark tp-live__active" aria-labelledby="live-active-title">
                <div className="tp-live__active-copy">
                  <span className="tp-badge tp-badge--bad tp-badge--plain">
                    <span className="live-room__live-pulse" aria-hidden="true" />
                    {L('Live now', 'এখন লাইভ')}
                  </span>
                  <h2 className="tp-card__title" id="live-active-title">
                    {dashboard.activeSession.title || L('Live class', 'লাইভ ক্লাস')}
                  </h2>
                  <p className="tp-meta">
                    {L('Started', 'শুরু')} {formatClassTime(dashboard.activeSession.actualStart)} · {dashboard.activeSession.durationMinutes || 60} {L('min', 'মিনিট')}
                  </p>
                </div>
                <div className="tp-head__actions">
                  <button type="button" className="tp-btn tp-btn--secondary" disabled={busy} onClick={handleEndClass}>
                    {L('End class', 'ক্লাস শেষ করুন')}
                  </button>
                  <button
                    type="button"
                    className="tp-btn tp-btn--primary"
                    disabled={busy}
                    onClick={() => handleStartClass(dashboard.activeSession)}
                  >
                    <LuPlay size={16} aria-hidden="true" />
                    {L('Rejoin class', 'আবার যোগ দিন')}
                  </button>
                </div>
              </section>
            ) : null}

            {!connection ? (
              <>
                {/* Schedule */}
                <section className="tp-card" aria-labelledby="live-schedule-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-schedule-title">
                        {scheduleForm.editingSessionId ? L('Edit class', 'ক্লাস এডিট করুন') : L('Schedule a class', 'ক্লাসের সময় ঠিক করুন')}
                      </h2>
                      <p className="tp-card__sub">
                        {scheduleForm.editingSessionId
                          ? L('Change the details or the start time. Invited students see the update.', 'বিবরণ বা শুরুর সময় বদলান। আমন্ত্রিত শিক্ষার্থীরা পরিবর্তন দেখতে পাবে।')
                          : L('Invited students are notified as soon as you schedule', 'সময় ঠিক করলেই আমন্ত্রিত শিক্ষার্থীরা জানতে পারবে')}
                      </p>
                    </div>
                    {scheduleForm.editingSessionId ? (
                      <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={resetScheduleForm}>
                        {L('Cancel edit', 'এডিট বাতিল')}
                      </button>
                    ) : null}
                  </div>

                  <div className="tp-live__form">
                    {!scheduleForm.editingSessionId ? (
                      <div className="tp-field">
                        <span className="tp-label" id="live-template-label">{L('Suggested titles', 'প্রস্তাবিত শিরোনাম')}</span>
                        <div className="tp-chips" role="group" aria-labelledby="live-template-label">
                          {TEMPLATE_TITLES[en ? 'en' : 'bn'].map((title) => (
                            <button
                              key={title}
                              type="button"
                              className="tp-chip"
                              aria-pressed={scheduleForm.title === title}
                              onClick={() => updateScheduleForm('title', title)}
                            >
                              {title}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="tp-live__grid">
                      <div className="tp-field">
                        <label className="tp-label" htmlFor="class-title-input">{L('Class title', 'ক্লাসের শিরোনাম')}</label>
                        <input
                          id="class-title-input"
                          className="tp-input"
                          value={scheduleForm.title}
                          onChange={(e) => updateScheduleForm('title', e.target.value)}
                          maxLength={140}
                          placeholder={L('Higher math: calculus problem solving', 'উচ্চতর গণিত: ক্যালকুলাস সমস্যা সমাধান')}
                        />
                      </div>

                      <div className="tp-field">
                        <label className="tp-label" htmlFor="class-date-input">{L('Date and time', 'তারিখ ও সময়')}</label>
                        <input
                          id="class-date-input"
                          className="tp-input"
                          type="datetime-local"
                          value={scheduleForm.scheduledStart}
                          onChange={(e) => updateScheduleForm('scheduledStart', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="tp-live__grid">
                      <div className="tp-field">
                        <span className="tp-label" id="live-duration-label">{L('Duration', 'সময়কাল')}</span>
                        <div className="tp-segmented" role="group" aria-labelledby="live-duration-label">
                          {['30', '45', '60', '90', '120'].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              aria-pressed={scheduleForm.durationMinutes === mins}
                              onClick={() => updateScheduleForm('durationMinutes', mins)}
                            >
                              {mins} {L('min', 'মিনিট')}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="tp-field">
                        <label className="tp-label" htmlFor="class-audience-select">{L('Who can join', 'কারা যোগ দিতে পারবে')}</label>
                        <select
                          id="class-audience-select"
                          className="tp-select"
                          value={scheduleForm.audienceType}
                          onChange={(e) => updateScheduleForm('audienceType', e.target.value)}
                        >
                          <option value="all_accepted">{L('All your students', 'আপনার সব শিক্ষার্থী')} ({acceptedStudents.length})</option>
                          <option value="selected">{L('Only the students I pick', 'শুধু আমার বাছাই করা শিক্ষার্থী')}</option>
                        </select>
                      </div>
                    </div>

                    <div className="tp-field">
                      <label className="tp-label" htmlFor="class-desc-input">{L('Agenda', 'আলোচ্য বিষয়')}</label>
                      <textarea
                        id="class-desc-input"
                        className="tp-textarea"
                        value={scheduleForm.description}
                        onChange={(e) => updateScheduleForm('description', e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder={L('Chapter 4, problems 1–15, then open doubts', 'অধ্যায় 4, সমস্যা 1–15, তারপর প্রশ্নোত্তর')}
                      />
                    </div>

                    {scheduleForm.audienceType === 'selected' ? (
                      <div className="tp-field">
                        <div className="tp-live__picker-head">
                          <span className="tp-label" id="live-students-label">
                            {L('Students', 'শিক্ষার্থী')} ({scheduleForm.studentIds.length} {L('selected', 'জন বাছাই করা')})
                          </span>
                          <div className="tp-head__actions">
                            <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={selectAllStudents}>
                              {L('Select all', 'সব বাছাই করুন')}
                            </button>
                            <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={clearSelectedStudents}>
                              {L('Clear', 'মুছুন')}
                            </button>
                          </div>
                        </div>

                        <label className="tp-search">
                          <LuSearch size={16} aria-hidden="true" />
                          <input
                            type="search"
                            className="tp-input"
                            placeholder={L('Search students', 'শিক্ষার্থী খুঁজুন')}
                            aria-label={L('Search students', 'শিক্ষার্থী খুঁজুন')}
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                          />
                        </label>

                        <div className="tp-picks" role="group" aria-labelledby="live-students-label">
                          {filteredStudents.length ? (
                            filteredStudents.map((entry) => {
                              const studentId = String(entry.student?._id || '');
                              const isSelected = scheduleForm.studentIds.includes(studentId);
                              return (
                                <button
                                  key={entry.connectionId}
                                  type="button"
                                  className="tp-chip"
                                  aria-pressed={isSelected}
                                  onClick={() => toggleScheduleStudent(studentId)}
                                >
                                  {isSelected ? <LuCheck size={14} aria-hidden="true" /> : null}
                                  <span>{entry.student?.name || L('Student', 'শিক্ষার্থী')}</span>
                                </button>
                              );
                            })
                          ) : (
                            <p className="tp-meta">{L('No students match this search', 'এই খোঁজের সাথে কোনো শিক্ষার্থী মেলেনি')}</p>
                          )}
                        </div>
                      </div>
                    ) : null}

                    <div className="tp-live__submit">
                      {acceptedStudents.length === 0 ? (
                        <span className="tp-meta">{L('Accept a join request on your dashboard before scheduling', 'ক্লাসের সময় ঠিক করার আগে ড্যাশবোর্ডে একটি যোগদানের অনুরোধ গ্রহণ করুন')}</span>
                      ) : null}
                      <button
                        type="button"
                        className="tp-btn tp-btn--primary"
                        disabled={
                          busy
                          || !scheduleForm.scheduledStart
                          || acceptedStudents.length === 0
                          || (scheduleForm.audienceType === 'selected' && scheduleForm.studentIds.length === 0)
                        }
                        onClick={handleScheduleClass}
                      >
                        <LuCalendarDays size={16} aria-hidden="true" />
                        {busy
                          ? (scheduleForm.editingSessionId ? L('Saving…', 'সংরক্ষণ হচ্ছে…') : L('Scheduling…', 'সময় ঠিক হচ্ছে…'))
                          : (scheduleForm.editingSessionId ? L('Save changes', 'পরিবর্তন সংরক্ষণ করুন') : L('Schedule class', 'ক্লাসের সময় ঠিক করুন'))}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Upcoming */}
                <section className="tp-card" aria-labelledby="live-upcoming-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-upcoming-title">{L('Upcoming classes', 'আসন্ন ক্লাস')}</h2>
                      <p className="tp-card__sub">{L('Start a class from here when it is time', 'সময় হলে এখান থেকে ক্লাস শুরু করুন')}</p>
                    </div>
                    <span className="tp-card__meta">{L(`${dashboard.scheduledSessions?.length || 0} scheduled`, `${dashboard.scheduledSessions?.length || 0}টি নির্ধারিত`)}</span>
                  </div>

                  {dashboard.scheduledSessions?.length ? (
                    <div className="tp-live__sessions">
                      {dashboard.scheduledSessions.map((session) => (
                        <article key={session._id} className="tp-live__session">
                          <div className="tp-live__session-copy">
                            <h3 className="tp-live__session-title">{session.title}</h3>
                            <p className="tp-meta">
                              {formatClassTime(session.scheduledStart)} · {session.durationMinutes || 60} {L('min', 'মিনিট')} ·{' '}
                              {session.audienceType === 'selected' ? L('Selected students', 'বাছাই করা শিক্ষার্থী') : L('All your students', 'আপনার সব শিক্ষার্থী')}
                            </p>
                            {session.description ? (
                              <p className="tp-live__session-desc">{session.description}</p>
                            ) : null}
                          </div>
                          <div className="tp-live__session-actions">
                            <button
                              type="button"
                              className="tp-btn tp-btn--ghost tp-btn--sm"
                              disabled={busy}
                              onClick={() => handleEditScheduledClass(session)}
                            >
                              <LuPencil size={15} aria-hidden="true" />
                              {L('Edit', 'এডিট')}
                            </button>
                            <button
                              type="button"
                              className="tp-btn tp-btn--ghost tp-btn--sm"
                              disabled={busy}
                              onClick={() => {
                                setCancelError('');
                                setCancelSession(session);
                              }}
                            >
                              <LuX size={15} aria-hidden="true" />
                              {L('Cancel', 'বাতিল')}
                            </button>
                            <button
                              type="button"
                              className="tp-btn tp-btn--primary tp-btn--sm"
                              disabled={busy || dashboard.sessionsThisWeek >= dashboard.weeklyLimit}
                              onClick={() => handleStartClass(session)}
                            >
                              <LuPlay size={15} aria-hidden="true" />
                              {L('Start', 'শুরু করুন')}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="tp-empty">
                      <span className="tp-empty__icon"><LuCalendarDays size={18} aria-hidden="true" /></span>
                      <p className="tp-empty__title">{L('No classes scheduled', 'কোনো ক্লাস নির্ধারিত নেই')}</p>
                      <p>{L('Classes you schedule above appear here', 'ওপরে যে ক্লাসের সময় ঠিক করবেন, তা এখানে দেখাবে')}</p>
                    </div>
                  )}
                </section>

                {/* History */}
                <section className="tp-card" aria-labelledby="live-history-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-history-title">{L('Past classes', 'আগের ক্লাস')}</h2>
                      <p className="tp-card__sub">{L('Classes you taught or cancelled', 'যেসব ক্লাস নিয়েছেন বা বাতিল করেছেন')}</p>
                    </div>
                    <div className="tp-segmented" role="group" aria-label={L('Filter past classes', 'আগের ক্লাস ফিল্টার করুন')}>
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'all'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('all')}
                      >
                        {L('All', 'সব')} {dashboard.classHistory?.length || 0}
                      </button>
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'completed'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('completed')}
                      >
                        {L('Taught', 'নেওয়া হয়েছে')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'cancelled'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('cancelled')}
                      >
                        {L('Cancelled', 'বাতিল হয়েছে')}
                      </button>
                    </div>
                  </div>

                  <div id="live-history-list">
                    {filteredHistory.length ? (
                      <ul className="tp-live__history">
                        {filteredHistory.map((session) => (
                          <li key={session._id} className="tp-live__history-row">
                            <span className="tp-live__history-title">{session.title || L('Live class', 'লাইভ ক্লাস')}</span>
                            <span className="tp-meta">
                              {session.status === 'cancelled'
                                ? formatClassTime(session.scheduledStart)
                                : `${formatClassTime(session.actualStart || session.scheduledStart)} · ${session.durationMinutes || 60} ${L('min', 'মিনিট')}`}
                            </span>
                            <span className={`tp-badge ${session.status === 'cancelled' ? '' : 'tp-badge--good'}`}>
                              {session.status === 'cancelled' ? L('Cancelled', 'বাতিল হয়েছে') : L('Taught', 'নেওয়া হয়েছে')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="tp-meta tp-live__history-empty">{L('No classes in this list yet', 'এই তালিকায় এখনো কোনো ক্লাস নেই')}</p>
                    )}
                  </div>
                </section>

                {/* Students */}
                <section className="tp-card" aria-labelledby="live-students-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-students-title">{L('Your students', 'আপনার শিক্ষার্থী')}</h2>
                      <p className="tp-card__sub">{L('Everyone here can join your classes', 'এখানের সবাই আপনার ক্লাসে যোগ দিতে পারবে')}</p>
                    </div>
                    <span className="tp-card__meta">{acceptedStudents.length}</span>
                  </div>

                  {acceptedStudents.length === 0 ? (
                    <div className="tp-empty">
                      <span className="tp-empty__icon"><LuUsers size={18} aria-hidden="true" /></span>
                      <p className="tp-empty__title">{L('No students yet', 'এখনো কোনো শিক্ষার্থী নেই')}</p>
                      <p>{L('Accept join requests on your dashboard and they appear here', 'ড্যাশবোর্ডে যোগদানের অনুরোধ গ্রহণ করলে তারা এখানে দেখাবে')}</p>
                      <Link className="tp-btn tp-btn--secondary tp-btn--sm" to="/dashboard">
                        {L('Open your class', 'আপনার ক্লাস খুলুন')}
                      </Link>
                    </div>
                  ) : (
                    <ul className="tp-live__students">
                      {acceptedStudents.map((entry) => (
                        <li key={entry.connectionId} className="tp-live__student">
                          <span className="tp-live__avatar" aria-hidden="true">
                            {entry.student?.avatar ? (
                              <img src={entry.student.avatar} alt="" referrerPolicy="no-referrer" />
                            ) : (
                              (entry.student?.name || 'S').charAt(0).toUpperCase()
                            )}
                          </span>
                          <span className="tp-live__student-copy">
                            <span className="tp-live__student-name">{entry.student?.name || L('Student', 'শিক্ষার্থী')}</span>
                            <span className="tp-meta">
                              {entry.student?.collegeName || entry.student?.stream || entry.student?.academicStatus || L('Student', 'শিক্ষার্থী')}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            ) : null}
          </div>
        </div>

        {/* Cancel a scheduled class */}
        {cancelSession ? (
          <ConfirmDialog
            title={L('Cancel this class?', 'এই ক্লাস বাতিল করবেন?')}
            confirmLabel={L('Cancel class', 'ক্লাস বাতিল করুন')}
            busyLabel={L('Cancelling…', 'বাতিল হচ্ছে…')}
            cancelLabel={L('Keep class', 'ক্লাস রাখুন')}
            busy={busy}
            error={cancelError}
            onConfirm={() => handleCancelScheduledClass(cancelSession)}
            onCancel={() => setCancelSession(null)}
          >
            <p>
              <strong>{cancelSession.title || L('This class', 'এই ক্লাস')}</strong>, {formatClassTime(cancelSession.scheduledStart)} ({cancelSession.durationMinutes || 60} {L('min', 'মিনিট')}).{' '}
              {L("Invited students are told the class is off. This can't be undone.", 'আমন্ত্রিত শিক্ষার্থীদের জানানো হবে যে ক্লাসটি হচ্ছে না। এই কাজ আর ফিরিয়ে আনা যাবে না।')}
            </p>
          </ConfirmDialog>
        ) : null}
      </main>
    </div>
  );
}
