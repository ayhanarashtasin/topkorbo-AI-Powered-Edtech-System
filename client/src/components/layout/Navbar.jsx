import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LuArrowUpRight,
  LuChartLine,
  LuChevronDown,
  LuGlobe,
  LuLibrary,
  LuMenu,
  LuMessageCircleQuestion,
  LuSettings,
  LuSwords,
  LuTrophy,
  LuVideo,
  LuX,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import BrandMark from '../landing/BrandMark';
import { SPRING_PILL } from '../landing/motionTokens';
import SignUpModal from './SignUpModal';
import { clearAuthStorage, clearAuthReturn, takeAuthReturn } from '../../utils/authStorage';
import '../landing/landing.css';
import './Navbar.css';

// Landing sections grouped into two short menus; the rest are plain links.
const MENUS = [
  {
    id: 'practice',
    label: 'nav.practice',
    heading: 'nav.practice_heading',
    items: [
      { href: '#questionbank', icon: LuLibrary, title: 'nav.qbank', desc: 'nav.qbank_desc' },
      { href: '#ai', icon: LuMessageCircleQuestion, title: 'nav.ai', desc: 'nav.ai_desc' },
      { href: '#analytics', icon: LuChartLine, title: 'nav.analytics', desc: 'nav.analytics_desc' },
    ],
  },
  {
    id: 'compete',
    label: 'nav.compete',
    heading: 'nav.compete_heading',
    items: [
      { href: '#arena', icon: LuTrophy, title: 'nav.arena', desc: 'nav.arena_desc' },
      { href: '#battle', icon: LuSwords, title: 'nav.battle', desc: 'nav.battle_desc' },
    ],
  },
];

const LINKS = [
  { href: '#mentors', label: 'nav.mentors' },
  { href: '/pricing', label: 'nav.pricing' },
];

const DESKTOP = '(min-width: 1024px)';
const isDesktop = () => window.matchMedia(DESKTOP).matches;

function Avatar({ src, name }) {
  return src ? (
    <img src={src} referrerPolicy="no-referrer" alt="" className="tk-nav__avatar" />
  ) : (
    <span className="tk-nav__avatar tk-nav__avatar--fallback" aria-hidden="true">
      {name ? name.charAt(0).toUpperCase() : 'U'}
    </span>
  );
}

function readInitialNavAuth(initialAuthMode) {
  if (typeof window === 'undefined') {
    return {
      isLoggedIn: false,
      userName: '',
      userAvatar: '',
      userRole: '',
      showSignUpModal: Boolean(initialAuthMode),
      modalMode: initialAuthMode === 'login' ? 'login' : 'signup',
    };
  }

  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get('token');
  const signupRequired = params.get('signupRequired') === 'true';
  const isComplete = params.get('isComplete') === 'true';

  if (signupRequired) {
    return {
      isLoggedIn: false,
      userName: '',
      userAvatar: '',
      userRole: '',
      showSignUpModal: true,
      modalMode: 'signup',
    };
  }

  if (urlToken) {
    return {
      isLoggedIn: true,
      userName: params.get('name') ? decodeURIComponent(params.get('name')) : '',
      userAvatar: params.get('avatar') ? decodeURIComponent(params.get('avatar')) : '',
      userRole: params.get('role') || '',
      showSignUpModal: !isComplete,
      modalMode: 'signup',
    };
  }

  const storedToken = localStorage.getItem('topkorbo_token');
  return {
    isLoggedIn: Boolean(storedToken),
    userName: storedToken ? localStorage.getItem('topkorbo_name') || '' : '',
    userAvatar: storedToken ? localStorage.getItem('topkorbo_avatar') || '' : '',
    userRole: storedToken ? localStorage.getItem('topkorbo_role') || '' : '',
    showSignUpModal: Boolean(initialAuthMode),
    modalMode: initialAuthMode === 'login' ? 'login' : 'signup',
  };
}

export default function Navbar({ initialAuthMode = null }) {
  const { t, language, toggleLanguage } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [openMenu, setOpenMenu] = useState(null); // 'practice' | 'compete' | 'account' | null
  const [hoveredNav, setHoveredNav] = useState(null); // 'practice' | 'compete' | '#mentors' | '/pricing' | null
  const [mobileOpen, setMobileOpen] = useState(false);
  const [initialAuth] = useState(() => readInitialNavAuth(initialAuthMode));
  const [showSignUpModal, setShowSignUpModal] = useState(initialAuth.showSignUpModal);
  const [modalMode, setModalMode] = useState(initialAuth.modalMode); // 'signup' or 'login'
  const [isLoggedIn] = useState(initialAuth.isLoggedIn);
  const [userName] = useState(initialAuth.userName);
  const [userAvatar] = useState(initialAuth.userAvatar);
  const [userRole] = useState(initialAuth.userRole);
  const headerRef = useRef(null);
  const pointerTypeRef = useRef('mouse');
  const closeTimerRef = useRef(null);

  // Persist Google OAuth callback storage & redirect side effects on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const signupRequired = params.get('signupRequired') === 'true';
    const isComplete = params.get('isComplete') === 'true';

    if (signupRequired) {
      clearAuthStorage();
    } else if (token) {
      localStorage.setItem('topkorbo_token', token);

      const name = params.get('name');
      const email = params.get('email');
      const avatar = params.get('avatar');
      const role = params.get('role');
      const forumRole = params.get('forumRole');

      if (name) localStorage.setItem('topkorbo_name', decodeURIComponent(name));
      if (email) localStorage.setItem('topkorbo_email', decodeURIComponent(email));
      if (avatar) localStorage.setItem('topkorbo_avatar', decodeURIComponent(avatar));
      if (role) localStorage.setItem('topkorbo_role', role);
      if (forumRole) localStorage.setItem('topkorbo_forum_role', decodeURIComponent(forumRole));

      if (isComplete) {
        const returnTo = takeAuthReturn(role, forumRole);
        window.history.replaceState({}, document.title, window.location.pathname);
        window.location.href = returnTo || (forumRole === 'admin' ? '/admin/dashboard' : '/dashboard');
      }
    } else if (params.has('error')) {
      clearAuthReturn();
    }
  }, []);

  // Outside press and Escape close whatever is open; Escape hands focus back to its trigger.
  useEffect(() => {
    if (!openMenu && !mobileOpen) return undefined;
    const onPointerDown = (event) => {
      if (!headerRef.current?.contains(event.target)) {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      const trigger = openMenu
        ? document.getElementById(`tk-nav-trigger-${openMenu}`)
        : document.getElementById('mobile-menu-toggle');
      if (openMenu) setOpenMenu(null);
      else setMobileOpen(false);
      trigger?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu, mobileOpen]);

  useEffect(() => () => clearTimeout(closeTimerRef.current), []);

  const closeAll = () => {
    setOpenMenu(null);
    setHoveredNav(null);
    setMobileOpen(false);
  };

  // A mouse opens a menu on hover and a click never closes it under the pointer;
  // keyboard and touch toggle it.
  const onTriggerClick = (id, event, hoverable = true) => {
    const mouseOnDesktop = hoverable && event.detail > 0 && pointerTypeRef.current === 'mouse' && isDesktop();
    setOpenMenu((current) => (mouseOnDesktop || current !== id ? id : null));
  };

  // Tabbing out of a desktop dropdown closes it; phone menus stay open while you move through them.
  const closeOnFocusLeave = (id, event) => {
    const next = event.relatedTarget;
    if (next && !event.currentTarget.contains(next) && isDesktop()) {
      setOpenMenu((current) => (current === id ? null : current));
    }
  };

  const hoverOpen = (id, event) => {
    if (event.pointerType !== 'mouse' || !isDesktop()) return;
    clearTimeout(closeTimerRef.current);
    setHoveredNav(id);
    setOpenMenu(id);
  };

  const hoverLink = (href, event) => {
    if (event.pointerType !== 'mouse' || !isDesktop()) return;
    clearTimeout(closeTimerRef.current);
    setHoveredNav(href);
    setOpenMenu((current) => (current === 'account' ? current : null));
  };

  const hoverClose = (event) => {
    if (event.pointerType !== 'mouse' || !isDesktop()) return;
    clearTimeout(closeTimerRef.current);
    setHoveredNav(null);
    closeTimerRef.current = setTimeout(() => setOpenMenu((current) => (current === 'account' ? current : null)), 180);
  };

  const activeNavPill = hoveredNav || (openMenu === 'practice' || openMenu === 'compete' ? openMenu : null);

  const panelMotion = reduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1, transition: { duration: 0.14 } },
        exit: { opacity: 0, transition: { duration: 0.1 } },
      }
    : {
        initial: { opacity: 0, y: -4, scale: 0.98 },
        animate: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { type: 'spring', bounce: 0, duration: 0.28 },
        },
        exit: {
          opacity: 0,
          y: -4,
          scale: 0.98,
          transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
        },
      };

  const openAuth = (mode) => {
    setModalMode(mode);
    setShowSignUpModal(true);
    closeAll();
  };

  const liveClassHref = userRole === 'student'
    ? '/student/live-class'
    : (userRole === 'tutor' || userRole === 'teacher' ? '/mentor/live-class' : '');

  const dashboardLabel = t('db.menu.dashboard') || 'Dashboard';

  return (
    <>
      <div className="tk-nav-wrap">
        <header
          className="tk-nav"
          ref={headerRef}
          id="navbar"
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeAll();
          }}
        >
          <div className="tk-nav__bar">
            <a href="#main-content" className="tk-nav__skip">
              {language === 'bn' ? 'মূল বিষয়বস্তুতে যান' : 'Skip to main content'}
            </a>
            <a href="/" className="tk-nav__brand" id="nav-logo" aria-label={t('nav.home')}>
              <BrandMark size={20} className="tk-nav__mark" />
              <span className="tk-nav__wordmark" aria-hidden="true">TopKorbo</span>
            </a>

            <nav className="tk-nav__nav" aria-label={t('nav.main')}>
              <ul
                id="tk-nav-menu"
                className="tk-nav__list"
                data-open={mobileOpen}
                onPointerLeave={hoverClose}
                onPointerEnter={() => clearTimeout(closeTimerRef.current)}
              >
                {MENUS.map((menu) => {
                  const open = openMenu === menu.id;
                  const isHighlighted = activeNavPill === menu.id;
                  return (
                    <li
                      key={menu.id}
                      className="tk-nav__item"
                      onPointerEnter={(event) => hoverOpen(menu.id, event)}
                      onBlur={(event) => closeOnFocusLeave(menu.id, event)}
                    >
                      <button
                        type="button"
                        id={`tk-nav-trigger-${menu.id}`}
                        className={isHighlighted ? 'tk-nav__link is-highlighted' : 'tk-nav__link'}
                        aria-expanded={open}
                        aria-controls={`tk-nav-panel-${menu.id}`}
                        onPointerDown={(event) => { pointerTypeRef.current = event.pointerType; }}
                        onClick={(event) => onTriggerClick(menu.id, event)}
                      >
                        {isHighlighted && (
                          <motion.span
                            layoutId={reduceMotion ? undefined : 'tk-nav-hover-pill'}
                            className="tk-nav__pill"
                            initial={reduceMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ layout: SPRING_PILL, opacity: { duration: 0.14 } }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="tk-nav__link-label">{t(menu.label)}</span>
                        <LuChevronDown className="tk-nav__chevron" aria-hidden="true" />
                      </button>
                      <AnimatePresence initial={false}>
                        {open && (
                          <motion.div
                            key="panel"
                            id={`tk-nav-panel-${menu.id}`}
                            className="tk-nav__panel-pos"
                            aria-labelledby={`tk-nav-trigger-${menu.id}`}
                            {...panelMotion}
                          >
                            <div className="tk-nav__panel">
                              <p className="tk-nav__group-title">{t(menu.heading)}</p>
                              <ul className="tk-nav__sublist">
                                {menu.items.map(({ href, icon: Icon, title, desc }) => (
                                  <li key={href}>
                                    <a href={href} className="tk-nav__sublink" onClick={closeAll}>
                                      <span className="tk-nav__tile" aria-hidden="true"><Icon /></span>
                                      <span className="tk-nav__sub-text">
                                        <span className="tk-nav__sub-title">{t(title)}</span>
                                        <span className="tk-nav__sub-desc">{t(desc)}</span>
                                      </span>
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </li>
                  );
                })}

                {LINKS.map((link) => {
                  const isHighlighted = activeNavPill === link.href;
                  return (
                    <li
                      key={link.href}
                      className="tk-nav__item"
                      onPointerEnter={(event) => hoverLink(link.href, event)}
                    >
                      <a
                        href={link.href}
                        className={isHighlighted ? 'tk-nav__link is-highlighted' : 'tk-nav__link'}
                        onClick={closeAll}
                      >
                        {isHighlighted && (
                          <motion.span
                            layoutId={reduceMotion ? undefined : 'tk-nav-hover-pill'}
                            className="tk-nav__pill"
                            initial={reduceMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ layout: SPRING_PILL, opacity: { duration: 0.14 } }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="tk-nav__link-label">{t(link.label)}</span>
                      </a>
                    </li>
                  );
                })}

                {/* Phone menu only: account rows that live in the bar on desktop */}
                <li className="tk-nav__mobile-only tk-nav__divider" aria-hidden="true" />
                {isLoggedIn ? (
                  <>
                    <li className="tk-nav__mobile-only">
                      <a href="/setting" className="tk-nav__profile" id="nav-user-name-mobile" onClick={closeAll}>
                        <Avatar src={userAvatar} name={userName} />
                        <span className="tk-nav__sub-text">
                          <span className="tk-nav__sub-title">{userName || dashboardLabel}</span>
                          <span className="tk-nav__sub-desc">{t('nav.settings')}</span>
                        </span>
                      </a>
                    </li>
                    {liveClassHref ? (
                      <li className="tk-nav__mobile-only">
                        <a href={liveClassHref} className="tk-nav__link" id="nav-live-class-mobile" onClick={closeAll}>
                          {t('nav.live_class')}
                        </a>
                      </li>
                    ) : null}
                  </>
                ) : (
                  <li className="tk-nav__mobile-only">
                    <button type="button" className="tk-nav__btn tk-nav__btn--outline" id="nav-login-mobile" onClick={() => openAuth('login')}>
                      {t('nav.login')}
                    </button>
                  </li>
                )}
              </ul>
            </nav>

            <div className="tk-nav__actions">
              <button
                type="button"
                className="tk-nav__icon-btn tk-nav__lang"
                id="lang-toggle"
                onClick={toggleLanguage}
                aria-label={t('nav.lang_switch')}
              >
                <LuGlobe aria-hidden="true" />
                <span lang={language === 'en' ? 'bn' : 'en'}>{language === 'en' ? 'বাং' : 'EN'}</span>
              </button>

              {isLoggedIn ? (
                <>
                  <a href="/dashboard" className="tk-nav__btn tk-nav__btn--primary" id="nav-dashboard-btn">
                    {dashboardLabel}
                    <LuArrowUpRight aria-hidden="true" />
                  </a>
                  <div className="tk-nav__account" onBlur={(event) => closeOnFocusLeave('account', event)}>
                    <button
                      type="button"
                      id="tk-nav-trigger-account"
                      className="tk-nav__account-btn"
                      aria-expanded={openMenu === 'account'}
                      aria-controls="tk-nav-panel-account"
                      aria-label={t('nav.account')}
                      title={userName || undefined}
                      onClick={(event) => onTriggerClick('account', event, false)}
                    >
                      <Avatar src={userAvatar} name={userName} />
                      <LuChevronDown className="tk-nav__chevron" aria-hidden="true" />
                    </button>
                    <AnimatePresence initial={false}>
                      {openMenu === 'account' && (
                        <motion.div
                          key="account"
                          id="tk-nav-panel-account"
                          className="tk-nav__panel-pos tk-nav__panel-pos--end"
                          {...panelMotion}
                        >
                          <div className="tk-nav__panel">
                            {userName ? <p className="tk-nav__group-title">{userName}</p> : null}
                            <ul className="tk-nav__sublist">
                              {liveClassHref ? (
                                <li>
                                  <a href={liveClassHref} className="tk-nav__sublink tk-nav__sublink--compact" id="nav-live-class-btn" onClick={closeAll}>
                                    <span className="tk-nav__tile" aria-hidden="true"><LuVideo /></span>
                                    <span className="tk-nav__sub-title">{t('nav.live_class')}</span>
                                  </a>
                                </li>
                              ) : null}
                              <li>
                                <a href="/setting" className="tk-nav__sublink tk-nav__sublink--compact" id="nav-user-name" onClick={closeAll}>
                                  <span className="tk-nav__tile" aria-hidden="true"><LuSettings /></span>
                                  <span className="tk-nav__sub-title">{t('nav.settings')}</span>
                                </a>
                              </li>
                            </ul>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </>
              ) : (
                <>
                  <button type="button" className="tk-nav__link tk-nav__login" id="nav-login" onClick={() => openAuth('login')}>
                    {t('nav.login')}
                  </button>
                  <button type="button" className="tk-nav__btn tk-nav__btn--primary" id="nav-signup" onClick={() => openAuth('signup')}>
                    {t('nav.signup')}
                    <LuArrowUpRight aria-hidden="true" />
                  </button>
                </>
              )}

              <button
                type="button"
                className="tk-nav__icon-btn tk-nav__toggle"
                id="mobile-menu-toggle"
                aria-expanded={mobileOpen}
                aria-controls="tk-nav-menu"
                aria-label={mobileOpen ? t('nav.menu_close') : t('nav.menu_open')}
                onClick={() => { setMobileOpen((open) => !open); setOpenMenu(null); }}
              >
                {mobileOpen ? <LuX aria-hidden="true" /> : <LuMenu aria-hidden="true" />}
              </button>
            </div>
          </div>
        </header>
      </div>

      {/* Render SignUp/Login Modal at root level to guarantee independent pointer events and z-index stack */}
      <SignUpModal
        key={modalMode}
        isOpen={showSignUpModal}
        onClose={() => setShowSignUpModal(false)}
        initialMode={modalMode}
      />
    </>
  );
}
