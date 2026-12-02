import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { DisconnectReason } from 'livekit-client';
import { HiCalendar, HiPlay, HiSearch } from 'react-icons/hi';
import Sidebar from '../components/layout/Sidebar';
import LiveClassRoom from '../components/liveclass/LiveClassRoom';
import { fetchStudentLiveSessions, joinStudentLiveClass } from '../services/liveClassApi';
import './LiveClassPages.css';

const SESSION_FILTERS = [
  { id: 'all', label: 'All classes' },
  { id: 'live', label: 'Live now', statuses: ['live'] },
  { id: 'upcoming', label: 'Upcoming', statuses: ['scheduled'] },
  { id: 'history', label: 'History', statuses: ['completed', 'cancelled'] },
];

const STATUS_LABELS = { live: 'Live now', scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled' };

function formatClassTime(value) {
  if (!value) return 'Time not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Time not set';
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export default function StudentLiveClass() {
  const [user] = useState(() => ({
    name: localStorage.getItem('topkorbo_name') || 'Student',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    role: localStorage.getItem('topkorbo_role') || 'student',
  }));
  const [sessions, setSessions] = useState(null);
  const [connection, setConnection] = useState(null);
  const [joiningRoom, setJoiningRoom] = useState('');
  const [listError, setListError] = useState('');
  const [joinError, setJoinError] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const listRequest = useRef(0);
  const joinRequest = useRef(false);
  const lastJoinRoom = useRef('');
  const directoryHeading = useRef(null);
  const joinButtons = useRef(new Map());

  const loadSessions = useCallback(async () => {
    const request = ++listRequest.current;
    try {
      const data = await fetchStudentLiveSessions();
      if (request !== listRequest.current) return;
      const next = Array.isArray(data) ? data : [];
      setSessions([...next].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')));
      setListError('');
    } catch {
      if (request === listRequest.current) setListError('Live classes could not be refreshed.');
    }
  }, []);

  useEffect(() => {
    if (user.role !== 'student') return;
    const initial = window.setTimeout(loadSessions, 0);
    const timer = window.setInterval(loadSessions, 15000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(initial);
      listRequest.current += 1;
    };
  }, [loadSessions, user.role]);

  const restoreJoinFocus = (roomName, opener) => {
    requestAnimationFrame(() => {
      const target = opener?.isConnected ? opener : joinButtons.current.get(roomName) || directoryHeading.current;
      target?.focus();
    });
  };

  const handleJoin = async (roomName, opener) => {
    if (joinRequest.current) return;
    joinRequest.current = true;
    lastJoinRoom.current = roomName;
    setJoiningRoom(roomName);
    setJoinError(null);
    try {
      const data = await joinStudentLiveClass(roomName);
      setConnection({ ...data, roomName });
    } catch {
      setJoinError({ roomName, message: 'Could not join this class. Try joining again.' });
      restoreJoinFocus(roomName, opener);
    } finally {
      joinRequest.current = false;
      setJoiningRoom('');
    }
  };

  const leaveRoom = (message) => {
    const roomName = lastJoinRoom.current;
    setConnection(null);
    if (message) setJoinError({ roomName, message });
    loadSessions();
    restoreJoinFocus(roomName);
  };

  const scope = SESSION_FILTERS.find(({ id }) => id === activeFilter);
  const search = searchQuery.trim().toLowerCase();
  const matches = (session) =>
    [session.title, session.mentor?.name, session.mentor?.department, session.mentor?.universityName]
      .some((value) => value?.toLowerCase().includes(search));
  const matchesScope = (session, filter) => !filter.statuses || filter.statuses.includes(session.status);
  const filteredSessions = (sessions || []).filter((session) => matchesScope(session, scope) && (!search || matches(session)));
  const visibleJoinError = joinError && !filteredSessions.some((session) => session.roomName === joinError.roomName && session.status === 'live');

  if (user.role !== 'student') return <Navigate to="/dashboard" replace />;

  return (
    <div className="dashboard-container">
      <Sidebar activeTab="live-class" user={user} />
      <main className="dashboard-main">
        <div className="live-page student-live-page">
          {connection ? (
            <section className="live-page__section student-live-room" aria-label="Live classroom">
              <LiveClassRoom
                token={connection.token}
                wsUrl={connection.wsUrl}
                mode="student"
                connect
                sessionTitle={connection.session?.title || 'Live Class'}
                onError={() => leaveRoom('Connection failed. Check your network and try joining again.')}
                onDisconnected={(reason) => {
                  if (reason === DisconnectReason.CLIENT_INITIATED) leaveRoom('');
                  else if (reason === DisconnectReason.ROOM_DELETED) leaveRoom('The mentor ended this class.');
                  else if (reason === DisconnectReason.DUPLICATE_IDENTITY) leaveRoom('This class was opened on another tab or device.');
                  else leaveRoom('Connection lost. Try joining the class again.');
                }}
              />
            </section>
          ) : (
            <>
              <header className="student-live-heading">
                <h1 ref={directoryHeading} tabIndex={-1}>Live Classes</h1>
                <p>Join a live session or see when your mentors are teaching next.</p>
              </header>

              <div className="live-page__filter-bar">
                <div className="live-page__tab-pills" role="group" aria-label="Class status">
                  {SESSION_FILTERS.map((filter) => (
                    <button key={filter.id} type="button"
                      className={"live-page__tab-pill" + (activeFilter === filter.id ? " live-page__tab-pill--active" : "")}
                      aria-pressed={activeFilter === filter.id}
                      onClick={() => setActiveFilter(filter.id)}>
                      {filter.label}
                      {sessions && <span className="live-page__tab-counter">{sessions.filter((session) => matchesScope(session, filter) && (!search || matches(session))).length}</span>}
                    </button>
                  ))}
                </div>
                <label className="live-page__search-box student-live-search">
                  <HiSearch size={16} aria-hidden="true" />
                  <span>Search classes</span>
                  <input type="search" placeholder="Class or mentor" value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)} />
                </label>
              </div>

              {listError && (
                <div className="live-page__error">
                  <p role="alert">{listError}{sessions ? ' Showing the last loaded schedule.' : ''}</p>
                  <button type="button" className="btn btn-secondary" onClick={loadSessions}>Try again</button>
                </div>
              )}
              {visibleJoinError && <p className="live-page__error" role="alert">{joinError.message}</p>}

              <section className="live-page__section" aria-label="Class schedule">
                {sessions && <p className="student-live-count" role="status">{filteredSessions.length} {filteredSessions.length === 1 ? 'class' : 'classes'}</p>}
                {!sessions && !listError && <p role="status">Loading live classes…</p>}
                {filteredSessions.length > 0 ? (
                  <div className="live-page__cards-grid">
                    {filteredSessions.map((session) => {
                      const isLive = session.status === 'live';
                      const tag = session.status === 'scheduled' ? 'upcoming' : session.status;
                      const isJoining = joiningRoom === session.roomName;
                      const errorId = 'join-error-' + session._id;
                      const error = joinError?.roomName === session.roomName && joinError.message;
                      return (
                        <article key={session._id} className="live-page__card">
                          <div>
                            <div className="live-page__card-header">
                              <span className={"live-page__card-tag live-page__card-tag--" + tag}>{STATUS_LABELS[session.status]}</span>
                              {session.durationMinutes > 0 && <span>{session.durationMinutes} min</span>}
                            </div>
                            <h2 className="live-page__card-title">{session.title}</h2>
                            <div className="live-page__card-meta">
                              <span className="live-page__card-meta-item">
                                <HiCalendar size={15} aria-hidden="true" />
                                {formatClassTime(session.actualStart || session.scheduledStart)}
                              </span>
                            </div>
                            {session.description && <p className="live-page__card-desc">{session.description}</p>}
                            <div className="live-page__card-mentor-row">
                              <div className="live-page__card-avatar" aria-hidden="true">
                                {session.mentor?.avatar
                                  ? <img src={session.mentor.avatar} alt="" referrerPolicy="no-referrer" />
                                  : (session.mentor?.name || 'M').charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <strong>{session.mentor?.name || 'Mentor'}</strong>
                                {(session.mentor?.department || session.mentor?.universityName) && (
                                  <div className="student-live-mentor-detail">{session.mentor.department || session.mentor.universityName}</div>
                                )}
                              </div>
                            </div>
                          </div>
                          {isLive && (
                            <div className="live-page__card-actions">
                              {error && <p id={errorId} role="alert">{error}</p>}
                              <button type="button" className="btn btn-primary"
                                ref={(element) => {
                                  if (element) joinButtons.current.set(session.roomName, element);
                                  else joinButtons.current.delete(session.roomName);
                                }}
                                aria-disabled={Boolean(joiningRoom)}
                                aria-describedby={error ? errorId : undefined}
                                onClick={(event) => handleJoin(session.roomName, event.currentTarget)}>
                                <HiPlay size={16} aria-hidden="true" />
                                {isJoining ? 'Connecting…' : 'Join class'}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : sessions && !listError && (
                  <div className="live-page__empty">
                    <h2>{search ? 'No matching classes' : activeFilter === 'live' ? 'No classes are live' : 'No classes to show'}</h2>
                    {search ? (
                      <button type="button" className="btn btn-secondary" onClick={() => setSearchQuery('')}>Clear search</button>
                    ) : activeFilter !== 'all' ? (
                      <button type="button" className="btn btn-secondary" onClick={() => setActiveFilter('all')}>See all classes</button>
                    ) : (
                      <>
                        <p>Your mentors haven’t scheduled any classes yet.</p>
                        <Link className="btn btn-secondary" to="/student/find-mentor">Find a mentor</Link>
                      </>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
