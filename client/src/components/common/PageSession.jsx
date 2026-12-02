import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Sidebar from '../layout/Sidebar';
import httpClient from '../../services/httpClient';
import { getAuthToken, SESSION_EXPIRED_EVENT, signInUrl } from '../../utils/authStorage';
import { useLanguage } from '../../hooks/useLanguage';
import './PageSession.css';

export default function PageSession({
  title,
  titleLang = 'en',
  activeTab,
  children
}) {
  const { t } = useLanguage();
  const location = useLocation();
  const token = getAuthToken();
  const [expiredToken, setExpiredToken] = useState(null);

  useEffect(() => {
    if (!token) return;
    let mounted = true;
    const expire = () => { if (mounted) setExpiredToken(token); };
    httpClient.request('/auth/me', { showSlowMessage: false })
      .catch((error) => { if (error.status === 401) expire(); });
    window.addEventListener(SESSION_EXPIRED_EVENT, expire);
    return () => {
      mounted = false;
      window.removeEventListener(SESSION_EXPIRED_EVENT, expire);
    };
  }, [token]);

  if (token && expiredToken !== token) return children;
  return (
    <div className="dashboard-container">
      <Sidebar activeTab={activeTab} />
      <main className={`dashboard-main page-session${activeTab === 'forum' ? ' page-session--forum' : ''}`}>
        <section className="page-session__card" aria-labelledby="page-session-title">
          <h1 id="page-session-title" lang={titleLang}>{title}</h1>
          <p role="status">{t(token ? 'session.expired' : activeTab === 'forum' ? 'session.forum' : 'session.continue')}</p>
          <Link className="page-session__action" to={signInUrl(location.pathname + location.search + location.hash)}>{t('session.sign_in')}</Link>
        </section>
      </main>
    </div>
  );
}
