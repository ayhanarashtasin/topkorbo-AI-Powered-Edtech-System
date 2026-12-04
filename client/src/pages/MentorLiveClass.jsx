import { useEffect, useState, useCallback, useMemo } from 'react';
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

const emptyDashboard = {
  sessionsThisWeek: 0,
  weeklyLimit: 4,
  activeSession: null,
  scheduledSessions: [],
  classHistory: [],
};

const TEMPLATE_TITLES = [
  'Weekly Doubt Clearing Session',
  'Mock Test Question Analysis',
  'Important Problem Solving Class',
  'Concept Breakdown & Quick Revision',
  'Exam Strategy & Time Management',
];

export default function MentorLiveClass() {
  const [user] = useState({
    name: localStorage.getItem('topkorbo_name') || 'Mentor',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'tutor',
  });

  const [scheduleForm, setScheduleForm] = useState({
    editingSessionId: '',
    title: 'Weekly Live Class',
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
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'completed' | 'cancelled'

  const formatDisconnectReason = useCallback((reason) => {
    if (reason === undefined || reason === null) return '';
    const name = DisconnectReason[reason] || String(reason);
    if (name === 'DUPLICATE_IDENTITY') {
      return 'LiveKit disconnected because another browser tab/device connected with the same mentor identity.';
    }
    if (name === 'ROOM_DELETED') {
      return 'The live session was closed. You can restart or rejoin whenever you are ready.';
    }
    if (name === 'JOIN_FAILURE') {
      return 'LiveKit connection failed while joining. Please check permissions and room token.';
    }
    return `Disconnected: ${name}.`;
  }, []);

  const formatClassTime = useCallback((value) => {
    if (!value) return 'Time not set';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Time not set';
    return date.toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }, []);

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
      setError(err.message || 'Failed to load live class dashboard.');
    }
  }, []);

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
      title: 'Weekly Live Class',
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
      title: session.title || 'Weekly Live Class',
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
      setError(err.message || `Failed to ${scheduleForm.editingSessionId ? 'update' : 'schedule'} live class.`);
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
      setError(err.message || 'Failed to start live class.');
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
      setError(err.message || 'Failed to end live class.');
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
      setError(err.message || 'Failed to cancel scheduled class.');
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
                <h1 className="tp-head__title">Live classes</h1>
                <p className="tp-head__sub">
                  Schedule a class, start it on time and teach your students with video and screen sharing
                </p>
              </div>

              <div className="tp-stat tp-live__quota">
                <span className="tp-stat__label">Classes this week</span>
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
              <section className="tp-card tp-live__room" aria-label="Live classroom">
                <LiveClassRoom
                  token={connection.token}
                  wsUrl={connection.wsUrl}
                  mode="mentor"
                  connect={true}
                  sessionTitle={connection.session?.title || 'Live Class'}
                  onConnected={() => {
                    setError('');
                  }}
                  onError={(err) => {
                    console.error('LiveKit mentor connection error:', err);
                    const msg = err?.message || '';
                    if (msg.toLowerCase().includes('permission denied') || msg.toLowerCase().includes('notallowederror')) {
                      setError('The browser blocked the camera or microphone. Allow both in the address bar, then reload the page.');
                    } else {
                      setError(`Couldn't connect to the live room: ${msg}`);
                    }
                  }}
                  onDisconnected={(reason) => {
                    setConnection(null);
                    loadDashboard();
                    setError((prev) => prev || `Live class ended. ${formatDisconnectReason(reason)}`);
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
                    Live now
                  </span>
                  <h2 className="tp-card__title" id="live-active-title">
                    {dashboard.activeSession.title || 'Live class'}
                  </h2>
                  <p className="tp-meta">
                    Started {formatClassTime(dashboard.activeSession.actualStart)} · {dashboard.activeSession.durationMinutes || 60} min
                  </p>
                </div>
                <div className="tp-head__actions">
                  <button type="button" className="tp-btn tp-btn--secondary" disabled={busy} onClick={handleEndClass}>
                    End class
                  </button>
                  <button
                    type="button"
                    className="tp-btn tp-btn--primary"
                    disabled={busy}
                    onClick={() => handleStartClass(dashboard.activeSession)}
                  >
                    <LuPlay size={16} aria-hidden="true" />
                    Rejoin class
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
                        {scheduleForm.editingSessionId ? 'Edit class' : 'Schedule a class'}
                      </h2>
                      <p className="tp-card__sub">
                        {scheduleForm.editingSessionId
                          ? 'Change the details or the start time. Invited students see the update.'
                          : 'Invited students are notified as soon as you schedule'}
                      </p>
                    </div>
                    {scheduleForm.editingSessionId ? (
                      <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={resetScheduleForm}>
                        Cancel edit
                      </button>
                    ) : null}
                  </div>

                  <div className="tp-live__form">
                    {!scheduleForm.editingSessionId ? (
                      <div className="tp-field">
                        <span className="tp-label" id="live-template-label">Suggested titles</span>
                        <div className="tp-chips" role="group" aria-labelledby="live-template-label">
                          {TEMPLATE_TITLES.map((title) => (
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
                        <label className="tp-label" htmlFor="class-title-input">Class title</label>
                        <input
                          id="class-title-input"
                          className="tp-input"
                          value={scheduleForm.title}
                          onChange={(e) => updateScheduleForm('title', e.target.value)}
                          maxLength={140}
                          placeholder="Higher math: calculus problem solving"
                        />
                      </div>

                      <div className="tp-field">
                        <label className="tp-label" htmlFor="class-date-input">Date and time</label>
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
                        <span className="tp-label" id="live-duration-label">Duration</span>
                        <div className="tp-segmented" role="group" aria-labelledby="live-duration-label">
                          {['30', '45', '60', '90', '120'].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              aria-pressed={scheduleForm.durationMinutes === mins}
                              onClick={() => updateScheduleForm('durationMinutes', mins)}
                            >
                              {mins} min
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="tp-field">
                        <label className="tp-label" htmlFor="class-audience-select">Who can join</label>
                        <select
                          id="class-audience-select"
                          className="tp-select"
                          value={scheduleForm.audienceType}
                          onChange={(e) => updateScheduleForm('audienceType', e.target.value)}
                        >
                          <option value="all_accepted">All your students ({acceptedStudents.length})</option>
                          <option value="selected">Only the students I pick</option>
                        </select>
                      </div>
                    </div>

                    <div className="tp-field">
                      <label className="tp-label" htmlFor="class-desc-input">Agenda</label>
                      <textarea
                        id="class-desc-input"
                        className="tp-textarea"
                        value={scheduleForm.description}
                        onChange={(e) => updateScheduleForm('description', e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="Chapter 4, problems 1–15, then open doubts"
                      />
                    </div>

                    {scheduleForm.audienceType === 'selected' ? (
                      <div className="tp-field">
                        <div className="tp-live__picker-head">
                          <span className="tp-label" id="live-students-label">
                            Students ({scheduleForm.studentIds.length} selected)
                          </span>
                          <div className="tp-head__actions">
                            <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={selectAllStudents}>
                              Select all
                            </button>
                            <button type="button" className="tp-btn tp-btn--ghost tp-btn--sm" onClick={clearSelectedStudents}>
                              Clear
                            </button>
                          </div>
                        </div>

                        <label className="tp-search">
                          <LuSearch size={16} aria-hidden="true" />
                          <input
                            type="search"
                            className="tp-input"
                            placeholder="Search students"
                            aria-label="Search students"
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
                                  <span>{entry.student?.name || 'Student'}</span>
                                </button>
                              );
                            })
                          ) : (
                            <p className="tp-meta">No students match this search</p>
                          )}
                        </div>
                      </div>
                    ) : null}

                    <div className="tp-live__submit">
                      {acceptedStudents.length === 0 ? (
                        <span className="tp-meta">Accept a join request on your dashboard before scheduling</span>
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
                          ? (scheduleForm.editingSessionId ? 'Saving…' : 'Scheduling…')
                          : (scheduleForm.editingSessionId ? 'Save changes' : 'Schedule class')}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Upcoming */}
                <section className="tp-card" aria-labelledby="live-upcoming-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-upcoming-title">Upcoming classes</h2>
                      <p className="tp-card__sub">Start a class from here when it is time</p>
                    </div>
                    <span className="tp-card__meta">{dashboard.scheduledSessions?.length || 0} scheduled</span>
                  </div>

                  {dashboard.scheduledSessions?.length ? (
                    <div className="tp-live__sessions">
                      {dashboard.scheduledSessions.map((session) => (
                        <article key={session._id} className="tp-live__session">
                          <div className="tp-live__session-copy">
                            <h3 className="tp-live__session-title">{session.title}</h3>
                            <p className="tp-meta">
                              {formatClassTime(session.scheduledStart)} · {session.durationMinutes || 60} min ·{' '}
                              {session.audienceType === 'selected' ? 'Selected students' : 'All your students'}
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
                              Edit
                            </button>
                            <button
                              type="button"
                              className="tp-btn tp-btn--ghost tp-btn--sm"
                              disabled={busy}
                              onClick={() => setCancelSession(session)}
                            >
                              <LuX size={15} aria-hidden="true" />
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="tp-btn tp-btn--primary tp-btn--sm"
                              disabled={busy || dashboard.sessionsThisWeek >= dashboard.weeklyLimit}
                              onClick={() => handleStartClass(session)}
                            >
                              <LuPlay size={15} aria-hidden="true" />
                              Start
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="tp-empty">
                      <span className="tp-empty__icon"><LuCalendarDays size={18} aria-hidden="true" /></span>
                      <p className="tp-empty__title">No classes scheduled</p>
                      <p>Classes you schedule above appear here</p>
                    </div>
                  )}
                </section>

                {/* History */}
                <section className="tp-card" aria-labelledby="live-history-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-history-title">Past classes</h2>
                      <p className="tp-card__sub">Classes you taught or cancelled</p>
                    </div>
                    <div className="tp-segmented" role="group" aria-label="Filter past classes">
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'all'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('all')}
                      >
                        All {dashboard.classHistory?.length || 0}
                      </button>
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'completed'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('completed')}
                      >
                        Taught
                      </button>
                      <button
                        type="button"
                        aria-pressed={historyFilter === 'cancelled'}
                        aria-controls="live-history-list"
                        onClick={() => setHistoryFilter('cancelled')}
                      >
                        Cancelled
                      </button>
                    </div>
                  </div>

                  <div id="live-history-list">
                    {filteredHistory.length ? (
                      <ul className="tp-live__history">
                        {filteredHistory.map((session) => (
                          <li key={session._id} className="tp-live__history-row">
                            <span className="tp-live__history-title">{session.title || 'Live class'}</span>
                            <span className="tp-meta">
                              {session.status === 'cancelled'
                                ? formatClassTime(session.scheduledStart)
                                : `${formatClassTime(session.actualStart || session.scheduledStart)} · ${session.durationMinutes || 60} min`}
                            </span>
                            <span className={`tp-badge ${session.status === 'cancelled' ? '' : 'tp-badge--good'}`}>
                              {session.status === 'cancelled' ? 'Cancelled' : 'Taught'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="tp-meta tp-live__history-empty">No classes in this list yet</p>
                    )}
                  </div>
                </section>

                {/* Students */}
                <section className="tp-card" aria-labelledby="live-students-title">
                  <div className="tp-card__head">
                    <div>
                      <h2 className="tp-card__title" id="live-students-title">Your students</h2>
                      <p className="tp-card__sub">Everyone here can join your classes</p>
                    </div>
                    <span className="tp-card__meta">{acceptedStudents.length}</span>
                  </div>

                  {acceptedStudents.length === 0 ? (
                    <div className="tp-empty">
                      <span className="tp-empty__icon"><LuUsers size={18} aria-hidden="true" /></span>
                      <p className="tp-empty__title">No students yet</p>
                      <p>Accept join requests on your dashboard and they appear here</p>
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
                            <span className="tp-live__student-name">{entry.student?.name || 'Student'}</span>
                            <span className="tp-meta">
                              {entry.student?.collegeName || entry.student?.stream || entry.student?.academicStatus || 'Student'}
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
          <div
            className="tp-modal-backdrop"
            role="presentation"
            onClick={() => {
              if (!busy) setCancelSession(null);
            }}
          >
            <div
              className="tp-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-class-title"
              aria-describedby="cancel-class-desc"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="tp-modal__title" id="cancel-class-title">Cancel this class?</h2>
              <p className="tp-modal__body" id="cancel-class-desc">
                <strong>{cancelSession.title || 'This class'}</strong>, {formatClassTime(cancelSession.scheduledStart)} ({cancelSession.durationMinutes || 60} min).
                Invited students are told the class is off. This can't be undone.
              </p>
              <div className="tp-modal__actions">
                <button
                  type="button"
                  className="tp-btn tp-btn--secondary"
                  disabled={busy}
                  onClick={() => setCancelSession(null)}
                >
                  Keep class
                </button>
                <button
                  type="button"
                  className="tp-btn tp-btn--danger-solid"
                  disabled={busy}
                  onClick={() => handleCancelScheduledClass(cancelSession)}
                >
                  {busy ? 'Cancelling…' : 'Cancel class'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
