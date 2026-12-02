/**
 * Student Panel Motion & Smoothness Engine (Exact Nousa `So` + `xl` + `Ut` Physics)
 *
 * Zero-dependency, compositor-first motion primitives faithfully ported from D:\Design:
 * - `moveLiquidPill` (Nousa `So()`): interruptible asymmetric clip-path inset stretch
 *   (360ms power3.out leading edge, 550ms power3.inOut trailing edge, 450ms cross axis),
 *   guarding against ResizeObserver cancelling an in-flight glide to the same target.
 * - `animateStageExit` / `animateStageEnter` (Nousa `xl()`): 180ms power2.in directional
 *   card/header exit followed by 700ms expo.out directional view slide & staggered reveals.
 * - `captureSidebarFlipAnchors` / `playSidebarFlipAnchors` (Nousa `Ut()`): 2-stage FLIP
 *   sidebar <-> 80px rail morph.
 * - `moveRailMark`: 450ms back.out(1.6) vertical guide-rail active bar glide.
 * - `animateCounter`, `animateSvgStroke`, `bindHoverLift`, `popIcon`, and hover chunk prefetch.
 */

export const STUDENT_ROUTE_ORDER = [
  '/dashboard',
  '/forum',
  '/study-routine',
  '/reading-books',
  '/qbank',
  '/mock-test',
  '/practice-history',
  '/student/find-mentor',
  '/my-class',
  '/student/live-class',
  '/battle',
  '/contests',
  '/ielts-prep',
  '/pricing',
  '/support',
  '/setting',
  '/settings'
];

export const STUDENT_PANEL_PREFIXES = [
  '/dashboard',
  '/forum',
  '/study-routine',
  '/reading-books',
  '/qbank',
  '/mock-test',
  '/practice-history',
  '/student/find-mentor',
  '/my-class',
  '/student/live-class',
  '/battle',
  '/contests',
  '/ielts-prep',
  '/support',
  '/setting',
  '/settings',
  '/leaderboard'
];

const EASE_EXPO_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EASE_POWER3_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_POWER3_INOUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
const EASE_POWER2_IN = 'cubic-bezier(0.55, 0, 1, 0.45)';
const EASE_POWER1_IN = 'cubic-bezier(0.42, 0, 1, 1)';
const EASE_BACK_OUT = 'cubic-bezier(0.34, 1.46, 0.64, 1)';

const power3Out = (t) => 1 - Math.pow(1 - t, 3);
const power3InOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Cross-route memory (fallback for non-persistent mounts & route direction tracking)
const motionMemory = {
  lastRouteOrder: 0,
  lastRoutePath: '',
  lastPillRect: null,
  lastPillId: '',
  sidebarScrollTop: 0
};

const prefetchRegistry = new Map();
const prefetchedPaths = new Set();

export function isReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function isStudentPanelRoute(pathname = '') {
  if (!pathname) return false;
  return STUDENT_PANEL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Routes that host the persistent student <Sidebar> shell (never unmounts on switch).
 * Explicitly excludes immersive full-screen routes (PDF reader, exam runner,
 * standalone QBank drill views, pricing, landing, and admin).
 */
export function isPersistentShellRoute(pathname = '') {
  if (!pathname) return false;
  // Exclude PDF Book Reader (/reading-books/:bookId/:chapterId)
  if (/^\/reading-books\/[^/]+\/[^/]+/.test(pathname)) return false;
  // Exclude immersive exam runner & standalone drill views that don't mount Sidebar
  if (pathname.startsWith('/mock-test/exam')) return false;
  if (pathname.startsWith('/qbank/source-questions')) return false;
  if (pathname.startsWith('/qbank/varsity-written')) return false;
  if (pathname === '/leaderboard') return false;

  const prefixes = [
    '/dashboard',
    '/forum',
    '/study-routine',
    '/reading-books',
    '/qbank',
    '/mock-test',
    '/practice-history',
    '/student/find-mentor',
    '/my-class',
    '/student/live-class',
    '/battle',
    '/contests',
    '/ielts-prep',
    '/support',
    '/setting',
    '/settings'
  ];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Derive the canonical sidebar activeTab ID directly from the URL so the
 * persistent sidebar begins gliding its liquid pill on frame 0 upon click.
 */
export function getActiveTabFromPath(pathname = '') {
  if (pathname === '/dashboard') return 'dashboard';
  if (pathname === '/forum' || pathname.startsWith('/forum/')) return 'forum';
  if (pathname === '/study-routine' || pathname.startsWith('/study-routine/')) return 'study-routine';
  if (pathname === '/reading-books' || pathname.startsWith('/reading-books/')) return 'reading-books';
  if (pathname === '/qbank' || pathname.startsWith('/qbank/')) return 'qbank';
  if (pathname === '/mock-test' || pathname.startsWith('/mock-test/')) return 'mock-test';
  if (pathname === '/practice-history' || pathname.startsWith('/practice-history/')) return 'practice-history';
  if (pathname.startsWith('/student/find-mentor')) return 'find-mentor';
  if (pathname === '/my-class' || pathname.startsWith('/my-class/')) return 'my-class';
  if (pathname.startsWith('/student/live-class')) return 'live-class';
  if (pathname === '/battle' || pathname.startsWith('/battle/')) return 'battle';
  if (pathname === '/contests' || pathname.startsWith('/contests/')) return 'contests';
  if (pathname === '/ielts-prep' || pathname.startsWith('/ielts-prep/')) return 'ielts-prep';
  if (pathname === '/support' || pathname.startsWith('/support/')) return 'support';
  if (pathname === '/setting' || pathname === '/settings') return 'setting';
  return 'dashboard';
}

export function isStudentRole() {
  if (typeof window === 'undefined') return false;
  try {
    const role = (localStorage.getItem('topkorbo_role') || 'student').toLowerCase();
    return role !== 'tutor' && role !== 'mentor' && role !== 'teacher' && role !== 'admin';
  } catch {
    return true;
  }
}

export const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';
const VALID_COLOR_SCHEMES = new Set(['light', 'dark']);

/**
 * Return the saved theme override ('light' | 'dark'), or 'system' when unset.
 */
export function getStoredColorScheme() {
  if (typeof window === 'undefined') return 'system';
  try {
    const value = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    return VALID_COLOR_SCHEMES.has(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Return the active OS color scheme ('light' | 'dark').
 */
export function getSystemColorScheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Sync <meta name="color-scheme"> to 'light', 'dark', or 'light dark' (system).
 */
export function applyColorScheme(scheme = 'system') {
  if (typeof document === 'undefined' || !document.head) return 'light dark';
  const content = VALID_COLOR_SCHEMES.has(scheme) ? scheme : 'light dark';
  let meta = document.head.querySelector('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  if (meta.content !== content) {
    meta.content = content;
  }
  return content;
}

/**
 * Persist a user theme override ('light' | 'dark'), or clear storage for 'system'.
 */
export function setColorSchemePreference(scheme = 'system') {
  const normalized = VALID_COLOR_SCHEMES.has(scheme) ? scheme : 'system';
  if (typeof window !== 'undefined') {
    try {
      if (normalized === 'system') {
        localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      } else {
        localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage write errors in restricted contexts
    }
  }
  applyColorScheme(normalized);
  return normalized;
}

export function getRouteOrder(pathname = '') {
  const idx = STUDENT_ROUTE_ORDER.findIndex(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return idx === -1 ? 0 : idx;
}

export function getTransitionDirection(fromPath = '', toPath = '') {
  const fromOrder = getRouteOrder(fromPath);
  const toOrder = getRouteOrder(toPath);
  if (fromOrder !== toOrder) {
    return toOrder > fromOrder ? 1 : -1;
  }
  // Same feature family sub-route (e.g. /ielts-prep -> /ielts-prep/reading or /forum -> /forum/post/1)
  const fromDepth = fromPath.split('/').filter(Boolean).length;
  const toDepth = toPath.split('/').filter(Boolean).length;
  if (fromDepth !== toDepth) {
    return toDepth > fromDepth ? 1 : -1;
  }
  return toPath >= fromPath ? 1 : -1;
}

export function consumeRouteDirection(pathname = '') {
  const nextOrder = getRouteOrder(pathname);
  const prevOrder = motionMemory.lastRouteOrder;
  const changed = Boolean(motionMemory.lastRoutePath && motionMemory.lastRoutePath !== pathname);
  const dir = nextOrder >= prevOrder ? 1 : -1;
  motionMemory.lastRouteOrder = nextOrder;
  motionMemory.lastRoutePath = pathname;
  return { dir, changed };
}

export function saveSidebarScroll(scrollTop) {
  motionMemory.sidebarScrollTop = Math.max(0, Number(scrollTop) || 0);
}

export function getSidebarScroll() {
  return motionMemory.sidebarScrollTop;
}

export function registerRoutePrefetchers(entries) {
  Object.entries(entries).forEach(([path, loader]) => {
    if (typeof loader === 'function') {
      prefetchRegistry.set(path, loader);
    }
  });
}

export function prefetchStudentRoute(path) {
  if (!path || prefetchedPaths.has(path)) return;
  const loader = prefetchRegistry.get(path);
  if (!loader) return;
  prefetchedPaths.add(path);
  try {
    Promise.resolve(loader()).catch(() => {
      prefetchedPaths.delete(path);
    });
  } catch {
    prefetchedPaths.delete(path);
  }
}

function measureInsetRect(container, target) {
  const baseW = container.clientWidth || container.offsetWidth;
  const baseH = container.clientHeight || container.offsetHeight;
  const scrollW = container.scrollWidth > baseW ? container.scrollWidth : baseW;
  const scrollH = container.scrollHeight > baseH ? container.scrollHeight : baseH;

  // Prefer layout-space offsetParent coordinates (exact Nousa math — immune to ancestor scale transforms)
  let left = 0;
  let top = 0;
  let width = target.offsetWidth;
  let height = target.offsetHeight;
  let node = target;
  let reachedContainer = false;

  while (node && node !== container) {
    left += node.offsetLeft || 0;
    top += node.offsetTop || 0;
    if (node !== target) {
      left += node.clientLeft || 0;
      top += node.clientTop || 0;
    }
    node = node.offsetParent;
    if (node === container) {
      reachedContainer = true;
      break;
    }
  }

  if (!reachedContainer) {
    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    left = targetRect.left - (containerRect.left + (container.clientLeft || 0)) + container.scrollLeft;
    top = targetRect.top - (containerRect.top + (container.clientTop || 0)) + container.scrollTop;
    width = targetRect.width;
    height = targetRect.height;
  }

  return {
    l: Math.max(0, left),
    r: Math.max(0, scrollW - (left + width)),
    t: Math.max(0, top),
    b: Math.max(0, scrollH - (top + height)),
    scrollW,
    scrollH,
    baseW,
    baseH
  };
}

function sameInset(a, b) {
  return (
    a &&
    b &&
    Math.abs(a.l - b.l) < 1 &&
    Math.abs(a.r - b.r) < 1 &&
    Math.abs(a.t - b.t) < 1 &&
    Math.abs(a.b - b.b) < 1
  );
}

function formatInset(rect, radius) {
  return `inset(${rect.t.toFixed(1)}px ${rect.r.toFixed(1)}px ${rect.b.toFixed(1)}px ${rect.l.toFixed(1)}px round ${radius}px)`;
}

/**
 * Exact port of Nousa `So()` liquid clip-path elastic pill glide.
 * - Leading edge: 360ms power3.out (stretches quickly toward destination)
 * - Trailing edge: 550ms power3.inOut (glides smoothly behind and snaps in)
 * - Cross axis: 450ms power3.inOut
 * - Interruptible: re-targeting mid-flight continues smoothly from live `__currentRect`.
 * - Non-destructive resize guard: `!animate` calls targeting the same destination never
 *   cancel an in-flight rAF glide.
 */
export function moveLiquidPill(pillEl, targetEl, options = {}) {
  const { animate = true, radius = 10, persistKey = '' } = options;
  if (!pillEl) return;
  const container = pillEl.parentElement;
  if (!container) return;

  if (!targetEl || !targetEl.offsetWidth || !targetEl.offsetHeight) {
    if (pillEl.__rafId) {
      cancelAnimationFrame(pillEl.__rafId);
      pillEl.__rafId = 0;
    }
    pillEl.style.opacity = '0';
    pillEl.__targetRect = null;
    return;
  }

  const next = measureInsetRect(container, targetEl);

  if (next.scrollW > next.baseW) {
    pillEl.style.width = `${next.scrollW}px`;
  } else {
    pillEl.style.removeProperty('width');
  }
  if (next.scrollH > next.baseH) {
    pillEl.style.height = `${next.scrollH}px`;
  } else {
    pillEl.style.removeProperty('height');
  }

  const nextBox = { l: next.l, r: next.r, t: next.t, b: next.b };

  // Never cancel an in-flight liquid glide on ResizeObserver / layout settle (`animate: false`):
  // instead update the live destination rect in place so `tick()` homes cleanly without snapping.
  if (!animate && pillEl.__rafId && pillEl.__targetRect) {
    pillEl.__targetRect.l = nextBox.l;
    pillEl.__targetRect.r = nextBox.r;
    pillEl.__targetRect.t = nextBox.t;
    pillEl.__targetRect.b = nextBox.b;
    return;
  }

  // Seed starting box from live interpolated frame (interruptible!) or cross-route memory
  let start = pillEl.__currentRect ? { ...pillEl.__currentRect } : null;
  if (!start && persistKey && motionMemory.lastPillRect && motionMemory.lastPillId !== persistKey) {
    start = {
      l: motionMemory.lastPillRect.l,
      r: motionMemory.lastPillRect.r,
      t: motionMemory.lastPillRect.t,
      b: Math.max(0, next.scrollH - (motionMemory.lastPillRect.t + motionMemory.lastPillRect.h))
    };
  }

  const targetHeight = Math.max(0, next.scrollH - next.t - next.b);
  if (persistKey) {
    motionMemory.lastPillRect = { l: next.l, r: next.r, t: next.t, h: targetHeight };
    motionMemory.lastPillId = persistKey;
  }

  const wasHidden = Number(getComputedStyle(pillEl).opacity) === 0;
  const targetBox = { ...nextBox };
  pillEl.__targetRect = targetBox;

  if (pillEl.__rafId) {
    cancelAnimationFrame(pillEl.__rafId);
    pillEl.__rafId = 0;
  }

  if (!animate || isReducedMotion() || !start || (wasHidden && !pillEl.__currentRect) || sameInset(start, targetBox)) {
    pillEl.__currentRect = { ...targetBox };
    pillEl.style.clipPath = formatInset(targetBox, radius);
    pillEl.style.opacity = '1';
    return;
  }

  const vertical = Math.abs(targetBox.t - start.t) >= Math.abs(targetBox.l - start.l);
  const forward = vertical ? targetBox.t > start.t : targetBox.l > start.l;
  const [leadKey, trailKey] = vertical
    ? (forward ? ['b', 't'] : ['t', 'b'])
    : (forward ? ['r', 'l'] : ['l', 'r']);
  const crossKeys = vertical ? ['l', 'r'] : ['t', 'b'];

  const D_LEAD = 360;
  const D_TRAIL = 550;
  const D_CROSS = 450;
  const t0 = performance.now();

  pillEl.style.opacity = '1';

  const tick = (now) => {
    const dt = now - t0;
    const pLead = power3Out(Math.min(1, dt / D_LEAD));
    const pTrail = power3InOut(Math.min(1, dt / D_TRAIL));
    const pCross = power3InOut(Math.min(1, dt / D_CROSS));

    const cur = {
      l: start.l,
      r: start.r,
      t: start.t,
      b: start.b
    };

    cur[leadKey] = start[leadKey] + (targetBox[leadKey] - start[leadKey]) * pLead;
    cur[trailKey] = start[trailKey] + (targetBox[trailKey] - start[trailKey]) * pTrail;
    cur[crossKeys[0]] = start[crossKeys[0]] + (targetBox[crossKeys[0]] - start[crossKeys[0]]) * pCross;
    cur[crossKeys[1]] = start[crossKeys[1]] + (targetBox[crossKeys[1]] - start[crossKeys[1]]) * pCross;

    pillEl.__currentRect = cur;
    pillEl.style.clipPath = formatInset(cur, radius);

    if (dt < D_TRAIL) {
      pillEl.__rafId = requestAnimationFrame(tick);
    } else {
      pillEl.__rafId = 0;
      pillEl.__currentRect = { ...targetBox };
      pillEl.style.clipPath = formatInset(targetBox, radius);
    }
  };

  pillEl.__rafId = requestAnimationFrame(tick);
}

/**
 * Smooth vertical guide-rail active marker glide (Nousa `.snav__mark`: 450ms back.out(1.6)).
 */
export function moveRailMark(markEl, targetEl, animate = true) {
  if (!markEl) return;
  if (!targetEl || !targetEl.offsetHeight) {
    markEl.style.opacity = '0';
    return;
  }
  const y = targetEl.offsetTop + targetEl.offsetHeight / 2 - 8;
  const prevY = markEl.__railY;
  markEl.__railY = y;
  markEl.style.opacity = '1';

  if (!animate || prevY === undefined || Math.abs(prevY - y) < 0.5 || isReducedMotion() || typeof markEl.animate !== 'function') {
    markEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    return;
  }

  markEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  markEl.animate(
    [
      { transform: `translate3d(0, ${prevY.toFixed(1)}px, 0)` },
      { transform: `translate3d(0, ${y.toFixed(1)}px, 0)` }
    ],
    {
      duration: 450,
      easing: EASE_BACK_OUT
    }
  );
}

const STAGE_CARD_SELECTOR = [
  '[data-ns-card]',
  '[data-ns-kpi]',
  '.dashboard-panel',
  '.sr-hero',
  '.sr-wizard-card',
  '.qbank-card',
  '.qbank-controls',
  '.mock-stepper',
  '.mock-card',
  '.mock-standard-card',
  '.ba-stepper',
  '.ba-mode-card',
  '.ba-step',
  '.mc-card',
  '.mc-item',
  '.find-mentor-hero',
  '.find-mentor-card',
  '.ielts-overview-card',
  '.ielts-module-card',
  '.live-page__intro',
  '.live-page__card',
  '.forum-community-intro',
  '.forum-topic-desk',
  '.forum-feed-board',
  '.forum-post',
  '.contests-filter-bar',
  '.contests-table-container',
  '.support-ticket-card',
  '.support-header'
].join(', ');

/**
 * Exact Nousa `xl()` Phase 1: Directional Exit (180ms power2.in).
 * Fades/scales only currently visible cards/headers and nudges view `-dir * 16px`.
 */
export function animateStageExit(stageEl, dir = 1) {
  if (!stageEl || isReducedMotion() || typeof stageEl.animate !== 'function') {
    return null;
  }

  const EXIT_MS = 180;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const animations = [];

  const cards = [...stageEl.querySelectorAll(STAGE_CARD_SELECTOR)]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh;
    })
    .slice(0, 10);

  cards.forEach((card, i) => {
    if (typeof card.animate !== 'function') return;
    animations.push(card.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
        { opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.985)' }
      ],
      {
        duration: EXIT_MS,
        delay: Math.min(64, i * 8),
        easing: EASE_POWER2_IN,
        fill: 'forwards'
      }
    ));
  });

  const headers = [...stageEl.querySelectorAll('.forum-header, .ielts-prep-header, .sr-view-tabs, .qbank-tabs-wrapper')].slice(0, 4);
  headers.forEach((el) => {
    if (typeof el.animate !== 'function') return;
    animations.push(el.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        { opacity: 0, transform: 'translate3d(0, -6px, 0)' }
      ],
      {
        duration: Math.round(EXIT_MS * 0.8),
        easing: EASE_POWER1_IN,
        fill: 'forwards'
      }
    ));
  });

  const target = stageEl.firstElementChild || stageEl;
  const viewAnimation = target.animate(
    [
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      { opacity: 0, transform: `translate3d(${-dir * 16}px, 0, 0)` }
    ],
    {
      duration: EXIT_MS,
      easing: EASE_POWER2_IN,
      fill: 'forwards'
    }
  );
  animations.push(viewAnimation);

  return {
    finished: viewAnimation.finished.catch(() => {}),
    cancel: () => animations.forEach((animation) => animation.cancel())
  };
}

/**
 * Exact Nousa `xl()` Phase 2: Directional Enter (700ms expo.out).
 * Glides incoming view from `+dir * 26px` -> `0` and staggers above-the-fold cards & KPIs.
 */
export function animateStageEnter(stageEl, dir = 1) {
  if (!stageEl || isReducedMotion() || typeof stageEl.animate !== 'function') return;

  const target = stageEl.firstElementChild || stageEl;
  if (typeof target.animate === 'function') {
    target.animate(
      [
        { opacity: 0, transform: `translate3d(${dir * 26}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ],
      {
        duration: 700,
        easing: EASE_EXPO_OUT
      }
    );
  }

  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const cards = [...stageEl.querySelectorAll(STAGE_CARD_SELECTOR)]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh + 120;
    })
    .slice(0, 8);

  cards.forEach((card, index) => {
    if (typeof card.animate !== 'function') return;
    card.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 22px, 0) scale(0.985)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
      ],
      {
        duration: 760,
        delay: Math.min(260, index * 55),
        easing: EASE_EXPO_OUT,
        fill: 'backwards'
      }
    );
  });

  const kpis = [...stageEl.querySelectorAll('[data-ns-kpi]')].slice(0, 8);
  kpis.forEach((kpi, index) => {
    if (typeof kpi.animate !== 'function') return;
    const tilt = index % 2 === 0 ? -1.4 : 1.4;
    kpi.animate(
      [
        { opacity: 0, transform: `translate3d(0, 30px, 0) rotate(${tilt}deg) scale(0.955)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0) rotate(0deg) scale(1)' }
      ],
      {
        duration: 820,
        delay: Math.min(280, 60 + index * 65),
        easing: EASE_BACK_OUT,
        fill: 'backwards'
      }
    );
  });
}

/**
 * Two-stage FLIP morph for desktop Sidebar <-> Compact Rail (252px <-> 80px).
 */
export function captureSidebarFlipAnchors(asideEl) {
  if (!asideEl || isReducedMotion() || typeof asideEl.animate !== 'function') return null;
  const selectors = [
    '.dashboard-sidebar__logo-mark',
    '.dashboard-sidebar__toggle-btn',
    '.dashboard-sidebar__menu-btn[data-nav-id]',
    '.dashboard-sidebar__avatar-wrapper'
  ];
  const map = new Map();
  asideEl.querySelectorAll(selectors.join(', ')).forEach((el, index) => {
    const key = el.dataset.navId || el.dataset.flipKey || `a-${index}`;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      map.set(key, rect);
    }
  });
  return map;
}

export function playSidebarFlipAnchors(asideEl, beforeMap, expanding) {
  if (!asideEl || !beforeMap || isReducedMotion() || typeof asideEl.animate !== 'function') return;

  const selectors = [
    '.dashboard-sidebar__logo-mark',
    '.dashboard-sidebar__toggle-btn',
    '.dashboard-sidebar__menu-btn[data-nav-id]',
    '.dashboard-sidebar__avatar-wrapper'
  ];

  asideEl.querySelectorAll(selectors.join(', ')).forEach((el, index) => {
    const key = el.dataset.navId || el.dataset.flipKey || `a-${index}`;
    const prev = beforeMap.get(key);
    if (!prev) return;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) + Math.abs(dy) < 0.75) return;

    el.animate(
      [
        { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' }
      ],
      {
        duration: expanding ? 450 : 360,
        easing: expanding ? EASE_EXPO_OUT : EASE_POWER3_OUT
      }
    );
  });

  if (expanding) {
    const labels = asideEl.querySelectorAll(
      '.dashboard-sidebar__logo-brand, .dashboard-sidebar__section-title, .dashboard-sidebar__menu-label, .dashboard-sidebar__user-info'
    );
    labels.forEach((label, idx) => {
      if (typeof label.animate !== 'function') return;
      label.animate(
        [
          { opacity: 0, transform: 'translate3d(-8px, 0, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: 380,
          delay: Math.min(200, 80 + idx * 10),
          easing: EASE_POWER3_OUT,
          fill: 'backwards'
        }
      );
    });
  }
}

export function animateCounter(el, target, format = (v) => String(Math.round(v)), options = {}) {
  if (!el) return () => {};
  const numericTarget = Number(target);
  if (!Number.isFinite(numericTarget)) {
    el.textContent = String(target ?? 0);
    return () => {};
  }

  const { duration = 850, delay = 0 } = options;
  if (isReducedMotion() || duration <= 0) {
    el.textContent = format(numericTarget);
    return () => {};
  }

  let rafId = 0;
  let timerId = 0;
  const startVal = 0;

  const run = () => {
    const startTime = performance.now();
    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = power3Out(progress);
      el.textContent = format(startVal + (numericTarget - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        el.textContent = format(numericTarget);
      }
    };
    rafId = requestAnimationFrame(step);
  };

  if (delay > 0) {
    el.textContent = format(startVal);
    timerId = window.setTimeout(run, delay);
  } else {
    run();
  }

  return () => {
    if (timerId) clearTimeout(timerId);
    if (rafId) cancelAnimationFrame(rafId);
  };
}

export function animateSvgStroke(pathEl, options = {}) {
  if (!pathEl || typeof pathEl.getTotalLength !== 'function') return () => {};
  if (isReducedMotion() || typeof pathEl.animate !== 'function') return () => {};
  const { duration = 1050, delay = 120 } = options;

  let length = 0;
  try {
    length = pathEl.getTotalLength();
  } catch {
    return () => {};
  }
  if (!length || !Number.isFinite(length)) return () => {};

  pathEl.style.strokeDasharray = `${length}`;
  pathEl.style.strokeDashoffset = `${length}`;

  const anim = pathEl.animate(
    [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
    { duration, delay, easing: EASE_POWER3_INOUT, fill: 'forwards' }
  );

  const cleanup = () => {
    pathEl.style.removeProperty('stroke-dasharray');
    pathEl.style.removeProperty('stroke-dashoffset');
  };

  anim.onfinish = cleanup;
  return () => {
    anim.cancel();
    cleanup();
  };
}

export function bindHoverLift(rootEl, liftPx = -3) {
  if (!rootEl || !isFinePointer() || isReducedMotion()) return () => {};
  const listeners = [];

  rootEl.querySelectorAll('[data-lift]').forEach((el) => {
    if (typeof el.animate !== 'function') return;
    const onEnter = () => {
      if (isReducedMotion()) return;
      el.style.transform = `translate3d(0, ${liftPx}px, 0)`;
    };
    const onLeave = () => {
      el.style.transform = '';
    };
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointerleave', onLeave);
    listeners.push(() => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointerleave', onLeave);
      el.style.transform = '';
    });
  });

  return () => listeners.forEach((off) => off());
}

export function popIcon(el) {
  if (!el || isReducedMotion() || typeof el.animate !== 'function') return;
  const target = el.querySelector('svg');
  if (!target || typeof target.animate !== 'function') return;
  target.animate(
    [{ transform: 'scale(0.76)' }, { transform: 'scale(1)' }],
    { duration: 420, easing: EASE_BACK_OUT }
  );
}

/**
 * Crisp directional panel cross-slide when switching in-page tabs/segments (Nousa tab transition).
 */
export function animateTabPanel(panelEl, dir = 1, vertical = false) {
  if (!panelEl || isReducedMotion() || typeof panelEl.animate !== 'function') return;
  const dx = vertical ? 0 : dir * 12;
  const dy = vertical ? dir * 10 : 0;
  panelEl.animate(
    [
      { opacity: 0.45, transform: `translate3d(${dx}px, ${dy}px, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' }
    ],
    {
      duration: 380,
      easing: EASE_EXPO_OUT
    }
  );
}

/**
 * Declarative registry of EVERY button switcher / segmented control / tab strip
 * across all student panel pages. Automatically attaches Nousa's asymmetric
 * liquid `clip-path` pill (`So()`), optional gliding rail mark, and directional
 * content panel transitions with zero boilerplate inside individual pages.
 */
export const STUDENT_SWITCHER_RULES = [
  {
    selector: '.forum-search-tabs',
    itemSelector: '.forum-search-tab',
    activeSelector: '.forum-search-tab--active, [aria-selected="true"]',
    radius: 10,
    tone: 'card'
  },
  {
    selector: '.sr-view-tabs',
    itemSelector: '.sr-tab-btn',
    activeSelector: '.sr-tab-btn--active',
    radius: 12,
    tone: 'solid',
    panelSibling: true
  },
  {
    selector: '.sr-step-rail',
    itemSelector: '.sr-step-item',
    activeSelector: '.sr-step-item--active',
    radius: 99,
    tone: 'soft',
    panelSelector: '.sr-wizard-card'
  },
  {
    selector: '.qbank-tabs-wrapper',
    itemSelector: '.qbank-tab-btn',
    activeSelector: '.qbank-tab-btn--active',
    radius: 12,
    tone: 'card',
    panelSelector: '.qbank-grid-container'
  },
  {
    selector: '.qbank-admission-segments',
    itemSelector: '.qbank-segment-btn',
    activeSelector: '.qbank-segment-btn--active',
    radius: 99,
    tone: 'solid',
    panelSelector: '.qbank-admission-container'
  },
  {
    selector: '.mock-type-pills',
    itemSelector: '.mock-type-pill',
    activeSelector: '.mock-type-pill--selected',
    radius: 12,
    tone: 'solid'
  },
  {
    selector: '.mock-presets-row',
    itemSelector: '.mock-preset-chip',
    activeSelector: '.mock-preset-chip--selected',
    radius: 10,
    tone: 'solid'
  },
  {
    selector: '.ba-type-pills',
    itemSelector: '.ba-type-pill',
    activeSelector: '.ba-type-pill--selected',
    radius: 12,
    tone: 'solid'
  },
  {
    selector: '.ba-preset-row',
    itemSelector: '.ba-preset',
    activeSelector: '.ba-preset--selected',
    radius: 10,
    tone: 'solid'
  },
  {
    selector: '.mc-segmented',
    itemSelector: 'button',
    activeSelector: '[aria-pressed="true"]',
    radius: 99,
    tone: 'card',
    panelSelector: '.mc-list, .mc-stream, .mc-empty'
  },
  {
    selector: '.mc-chips',
    itemSelector: '.mc-chip',
    activeSelector: '[aria-pressed="true"]',
    radius: 99,
    tone: 'solid',
    panelSelector: '.mc-list'
  },
  {
    selector: '.live-page__tab-pills',
    itemSelector: '.live-page__tab-pill',
    activeSelector: '.live-page__tab-pill--active',
    radius: 99,
    tone: 'solid',
    panelSelector: '.live-page__grid, .live-page__empty'
  },
  {
    selector: '.contests-lb-toggle',
    itemSelector: '.contest-table-cta',
    activeSelector: '.contest-table-cta--active',
    radius: 99,
    tone: 'solid',
    panelSibling: true
  },
  {
    selector: '[role="tablist"]',
    itemSelector: '[role="tab"]',
    activeSelector: '[aria-selected="true"], [aria-current="page"], [aria-pressed="true"]',
    radius: 10,
    tone: 'card'
  }
];

function isOwnMotionNode(node) {
  return (
    node &&
    node.nodeType === 1 &&
    (node.classList.contains('ns-glide-pill') || node.classList.contains('ns-glide-mark'))
  );
}

/**
 * Mounts ONE centralized Nousa liquid switcher + click-spring engine across the
 * entire student panel stage. Every page's tab strips, segmented controls, filter
 * chips, step rails, and settings sidebars automatically receive smooth elastic
 * clip-path pill transitions and directional content slides.
 */
export function mountStudentSwitchers(stageEl) {
  if (!stageEl || typeof MutationObserver === 'undefined') return () => {};

  const controllers = new Map();
  let resizeObserver = null;

  const findRule = (el) => {
    for (const rule of STUDENT_SWITCHER_RULES) {
      if (el.matches(rule.selector)) return rule;
    }
    return null;
  };

  const resolvePanel = (container, rule) => {
    if (rule.panelSelector) {
      return stageEl.querySelector(rule.panelSelector);
    }
    if (rule.panelSibling) {
      let sib = container.nextElementSibling;
      while (sib && sib.classList.contains('sr-active-session-banner')) {
        sib = sib.nextElementSibling;
      }
      return sib;
    }
    return null;
  };

  const syncController = (container, animate) => {
    const state = controllers.get(container);
    if (!state) return;
    const { rule, pillEl, markEl } = state;

    const items = [...container.querySelectorAll(rule.itemSelector)];
    const activeEl = container.querySelector(rule.activeSelector) || null;
    const nextIdx = activeEl ? items.indexOf(activeEl) : -1;
    const activeChanged = state.initialized && activeEl !== state.lastActiveEl;

    if (!activeEl) {
      moveLiquidPill(pillEl, null, { animate: false, radius: rule.radius });
      if (markEl) moveRailMark(markEl, null, false);
      state.lastActiveEl = null;
      state.lastIdx = -1;
      state.initialized = true;
      return;
    }

    const shouldAnimate = animate && state.initialized && activeChanged;
    moveLiquidPill(pillEl, activeEl, { animate: shouldAnimate, radius: rule.radius });

    if (markEl) {
      moveRailMark(markEl, activeEl, shouldAnimate);
    }

    if (shouldAnimate) {
      const dir = state.lastIdx >= 0 && nextIdx >= 0 ? (nextIdx >= state.lastIdx ? 1 : -1) : 1;
      popIcon(activeEl);
      if (typeof activeEl.scrollIntoView === 'function' && container.scrollWidth > container.clientWidth) {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
      const panelEl = resolvePanel(container, rule);
      if (panelEl) {
        animateTabPanel(panelEl, dir, Boolean(rule.vertical));
      }
    }

    state.lastActiveEl = activeEl;
    state.lastIdx = nextIdx;
    state.initialized = true;
  };

  const attachContainer = (container) => {
    if (!container || controllers.has(container)) return;
    if (container.closest('.dashboard-sidebar')) return;
    const rule = findRule(container);
    if (!rule) return;

    const computedPos = getComputedStyle(container).position;
    if (computedPos === 'static') {
      container.dataset.nsGlidePos = 'rel';
    }
    container.dataset.nsGlide = rule.tone;

    const pillEl = document.createElement('span');
    pillEl.className = `ns-glide-pill ns-glide-pill--${rule.tone}`;
    pillEl.setAttribute('aria-hidden', 'true');
    container.appendChild(pillEl);

    let markEl = null;
    if (rule.verticalMark) {
      markEl = document.createElement('span');
      markEl.className = 'ns-glide-mark';
      markEl.setAttribute('aria-hidden', 'true');
      container.appendChild(markEl);
    }

    controllers.set(container, {
      rule,
      pillEl,
      markEl,
      lastActiveEl: null,
      lastIdx: -1,
      initialized: false
    });

    if (resizeObserver) {
      resizeObserver.observe(container);
    }

    syncController(container, false);
  };

  const detachStale = () => {
    for (const [container, state] of controllers.entries()) {
      if (!stageEl.contains(container)) {
        if (state.pillEl?.__rafId) {
          cancelAnimationFrame(state.pillEl.__rafId);
          state.pillEl.__rafId = 0;
        }
        if (resizeObserver) resizeObserver.unobserve(container);
        controllers.delete(container);
      }
    }
  };

  const scan = () => {
    detachStale();
    const combined = STUDENT_SWITCHER_RULES.map((r) => r.selector).join(', ');
    stageEl.querySelectorAll(combined).forEach(attachContainer);
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (controllers.has(entry.target)) {
          syncController(entry.target, false);
        }
      }
    });
  }

  let syncScheduled = false;
  const dirtyContainers = new Set();

  const flushDirty = () => {
    syncScheduled = false;
    scan();
    dirtyContainers.forEach((container) => {
      if (controllers.has(container)) {
        syncController(container, true);
      }
    });
    dirtyContainers.clear();
  };

  const mutationObserver = new MutationObserver((mutations) => {
    let needsScan = false;
    for (const m of mutations) {
      if (m.type === 'childList') {
        const added = [...m.addedNodes];
        const removed = [...m.removedNodes];
        if (
          added.length + removed.length > 0 &&
          added.every(isOwnMotionNode) &&
          removed.every(isOwnMotionNode)
        ) {
          continue;
        }
        needsScan = true;
        if (m.target && m.target.nodeType === 1) {
          const host = m.target.closest('[data-ns-glide]');
          if (host) dirtyContainers.add(host);
        }
      } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
        if (isOwnMotionNode(m.target)) continue;
        const host = m.target.closest('[data-ns-glide]');
        if (host) dirtyContainers.add(host);
      }
    }

    if ((needsScan || dirtyContainers.size > 0) && !syncScheduled) {
      syncScheduled = true;
      queueMicrotask(flushDirty);
    }
  });

  // Delegated tactile icon spring on clicks across all student pages
  const onStageClick = (e) => {
    const btn = e.target?.closest?.('button:not(:disabled), a[href]');
    if (!btn || !stageEl.contains(btn)) return;
    if (btn.closest('[data-ns-glide]')) return; // switcher handles its own pop
    if (btn.querySelector('svg')) {
      popIcon(btn);
    }
  };

  scan();
  mutationObserver.observe(stageEl, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'aria-selected', 'aria-pressed', 'aria-current']
  });
  stageEl.addEventListener('click', onStageClick, { passive: true });

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      controllers.forEach((_, container) => syncController(container, false));
    }).catch(() => {});
  }

  return () => {
    mutationObserver.disconnect();
    if (resizeObserver) resizeObserver.disconnect();
    stageEl.removeEventListener('click', onStageClick);
    for (const [container, state] of controllers.entries()) {
      if (state.pillEl?.__rafId) {
        cancelAnimationFrame(state.pillEl.__rafId);
        state.pillEl.__rafId = 0;
      }
      state.pillEl?.remove();
      state.markEl?.remove();
      delete container.dataset.nsGlide;
      delete container.dataset.nsGlidePos;
    }
    controllers.clear();
  };
}
