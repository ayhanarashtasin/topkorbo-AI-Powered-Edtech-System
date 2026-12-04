import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  animateStageExit,
  consumeRouteDirection,
  getActiveTabFromPath,
  getRouteOrder,
  getPanelRole,
  getTransitionDirection,
  isPersistentShellRoute,
  isStudentPanelRoute,
  isStudentRole,
  isTutorPanelRoute,
  mountStudentSwitchers,
  moveLiquidPill,
  saveSidebarScroll,
  getSidebarScroll
} from './studentMotion';
import { runViewTransition } from './studentMotion';

describe('studentMotion utilities', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('matches student panel routes while excluding landing, admin, and pricing', () => {
    expect(isStudentPanelRoute('/dashboard')).toBe(true);
    expect(isStudentPanelRoute('/qbank/source-questions')).toBe(true);
    expect(isStudentPanelRoute('/forum/post/123')).toBe(true);
    expect(isStudentPanelRoute('/ielts-prep/reading')).toBe(true);
    expect(isStudentPanelRoute('/')).toBe(false);
    expect(isStudentPanelRoute('/login')).toBe(false);
    expect(isStudentPanelRoute('/admin/users')).toBe(false);
    expect(isStudentPanelRoute('/pricing')).toBe(false);
  });

  it('identifies student vs mentor/teacher/admin roles', () => {
    expect(isStudentRole()).toBe(true);
    localStorage.setItem('topkorbo_role', 'student');
    expect(isStudentRole()).toBe(true);
    localStorage.setItem('topkorbo_role', 'tutor');
    expect(isStudentRole()).toBe(false);
    localStorage.setItem('topkorbo_role', 'teacher');
    expect(isStudentRole()).toBe(false);
    localStorage.setItem('topkorbo_role', 'admin');
    expect(isStudentRole()).toBe(false);
  });

  it('computes forward and backward directional signs across student routes', () => {
    expect(getRouteOrder('/dashboard')).toBeLessThan(getRouteOrder('/contests'));
    consumeRouteDirection('/dashboard');
    const forward = consumeRouteDirection('/contests');
    expect(forward.changed).toBe(true);
    expect(forward.dir).toBe(1);

    const backward = consumeRouteDirection('/qbank');
    expect(backward.changed).toBe(true);
    expect(backward.dir).toBe(-1);
  });

  it('persists sidebar scroll offset cleanly', () => {
    saveSidebarScroll(142);
    expect(getSidebarScroll()).toBe(142);
    saveSidebarScroll(-20);
    expect(getSidebarScroll()).toBe(0);
  });

  it('hides the liquid pill when target is null and sets clip-path when measurable', () => {
    const nav = document.createElement('nav');
    const pill = document.createElement('span');
    nav.appendChild(pill);

    moveLiquidPill(pill, null, { animate: false });
    expect(pill.style.opacity).toBe('0');

    const btn = document.createElement('button');
    nav.appendChild(btn);
    Object.defineProperty(nav, 'offsetWidth', { value: 240 });
    Object.defineProperty(nav, 'offsetHeight', { value: 600 });
    Object.defineProperty(btn, 'offsetWidth', { value: 200 });
    Object.defineProperty(btn, 'offsetHeight', { value: 40 });
    nav.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 600 });
    btn.getBoundingClientRect = () => ({ left: 20, top: 80, width: 200, height: 40 });

    moveLiquidPill(pill, btn, { animate: false, radius: 10 });
    expect(pill.style.opacity).toBe('1');
    expect(pill.style.clipPath).toContain('inset(80.0px 20.0px 480.0px 20.0px round 10px)');
  });

  it('scopes persistent shell routes cleanly while excluding reader, exam, landing, and admin', () => {
    expect(isPersistentShellRoute('/dashboard')).toBe(true);
    expect(isPersistentShellRoute('/forum')).toBe(true);
    expect(isPersistentShellRoute('/study-routine')).toBe(true);
    expect(isPersistentShellRoute('/reading-books')).toBe(true);
    expect(isPersistentShellRoute('/reading-books/book1/ch2')).toBe(false);
    expect(isPersistentShellRoute('/mock-test/exam')).toBe(false);
    expect(isPersistentShellRoute('/qbank/source-questions')).toBe(false);
    expect(isPersistentShellRoute('/')).toBe(false);
    expect(isPersistentShellRoute('/admin/users')).toBe(false);
  });

  it('maps student paths to canonical sidebar activeTab IDs and directional transition signs', () => {
    expect(getActiveTabFromPath('/dashboard')).toBe('dashboard');
    expect(getActiveTabFromPath('/forum/post/99')).toBe('forum');
    expect(getActiveTabFromPath('/study-routine')).toBe('study-routine');
    expect(getActiveTabFromPath('/settings')).toBe('setting');

    expect(getTransitionDirection('/forum', '/study-routine')).toBe(1);
    expect(getTransitionDirection('/study-routine', '/forum')).toBe(-1);
    expect(getTransitionDirection('/ielts-prep', '/ielts-prep/reading')).toBe(1);
    expect(getTransitionDirection('/ielts-prep/reading', '/ielts-prep')).toBe(-1);
    expect(getTransitionDirection('/forum', '/forum/post/123')).toBe(1);
    expect(getTransitionDirection('/forum/post/123', '/forum')).toBe(-1);
  });

  it('clears the exit animation from a reused route layout, header, and cards', async () => {
    const stage = document.createElement('div');
    stage.innerHTML = '<div class="forum-shell"><header class="forum-header"></header><article class="forum-post"></article></div>';
    stage.animate = vi.fn();
    stage.querySelector('article').getBoundingClientRect = () => ({ top: 120, bottom: 280 });

    const targets = stage.querySelectorAll('.forum-shell, .forum-header, .forum-post');
    const animations = Array.from(targets, (target) => {
      const animation = { finished: Promise.resolve(), cancel: vi.fn() };
      target.animate = vi.fn().mockReturnValue(animation);
      return animation;
    });

    const exit = animateStageExit(stage);
    await exit.finished;
    exit.cancel();

    for (const animation of animations) {
      expect(animation.cancel).toHaveBeenCalledTimes(1);
    }
  });

  it('auto-mounts liquid switcher pills on student tab bars and animates when active button switches', async () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(88);
    try {
      const stage = document.createElement('div');
      const tabs = document.createElement('div');
      tabs.className = 'sr-view-tabs';
      const btnDay = document.createElement('button');
      btnDay.className = 'sr-tab-btn sr-tab-btn--active';
      const btnWeek = document.createElement('button');
      btnWeek.className = 'sr-tab-btn';
      tabs.append(btnDay, btnWeek);
      stage.appendChild(tabs);
      document.body.appendChild(stage);

      Object.defineProperty(tabs, 'offsetWidth', { value: 400 });
      Object.defineProperty(tabs, 'offsetHeight', { value: 48 });
      [btnDay, btnWeek].forEach((b) => {
        Object.defineProperty(b, 'offsetWidth', { value: 180 });
        Object.defineProperty(b, 'offsetHeight', { value: 40 });
      });
      tabs.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 48 });
      btnDay.getBoundingClientRect = () => ({ left: 4, top: 4, width: 180, height: 40 });
      btnWeek.getBoundingClientRect = () => ({ left: 196, top: 4, width: 180, height: 40 });

      const unmount = mountStudentSwitchers(stage);
      const pill = tabs.querySelector('.ns-glide-pill');
      expect(pill).not.toBeNull();
      expect(pill.style.opacity).toBe('1');
      expect(pill.style.clipPath).toContain('inset(4.0px 216.0px 4.0px 4.0px round 12px)');

      // Switch active class from Day -> Week (mimicking React state commit)
      btnDay.className = 'sr-tab-btn';
      btnWeek.className = 'sr-tab-btn sr-tab-btn--active';
      await new Promise((r) => setTimeout(r, 10));

      expect(pill.__rafId).toBe(88);
      expect(pill.__targetRect.l).toBeCloseTo(196, 1);

      unmount();
      expect(tabs.querySelector('.ns-glide-pill')).toBeNull();
      stage.remove();
    } finally {
      rafSpy.mockRestore();
    }
  });

  it('auto-mounts solid liquid glide pill on ReadingBooks stream pills and animates transitions', async () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(91);
    try {
      const stage = document.createElement('div');
      const pills = document.createElement('div');
      pills.className = 'rb-group-pills';
      const btnAll = document.createElement('button');
      btnAll.className = 'rb-group-pill rb-group-pill--active';
      const btnSci = document.createElement('button');
      btnSci.className = 'rb-group-pill';
      pills.append(btnAll, btnSci);
      stage.appendChild(pills);
      document.body.appendChild(stage);

      Object.defineProperty(pills, 'offsetWidth', { value: 300 });
      Object.defineProperty(pills, 'offsetHeight', { value: 44 });
      [btnAll, btnSci].forEach((b) => {
        Object.defineProperty(b, 'offsetWidth', { value: 120 });
        Object.defineProperty(b, 'offsetHeight', { value: 36 });
      });
      pills.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 44 });
      btnAll.getBoundingClientRect = () => ({ left: 4, top: 4, width: 120, height: 36 });
      btnSci.getBoundingClientRect = () => ({ left: 132, top: 4, width: 120, height: 36 });

      const unmount = mountStudentSwitchers(stage);
      const pill = pills.querySelector('.ns-glide-pill--solid');
      expect(pill).not.toBeNull();
      expect(pill.style.opacity).toBe('1');

      btnAll.className = 'rb-group-pill';
      btnSci.className = 'rb-group-pill rb-group-pill--active';
      await new Promise((r) => setTimeout(r, 10));

      expect(pill.__rafId).toBe(91);
      expect(pill.__targetRect.l).toBeCloseTo(132, 1);

      unmount();
      stage.remove();
    } finally {
      rafSpy.mockRestore();
    }
  });

  it('does not cancel an in-flight liquid pill glide when ResizeObserver calls animate:false for the same target', () => {
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(77);
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    try {
      const nav = document.createElement('nav');
      const pill = document.createElement('span');
      const btnA = document.createElement('button');
      const btnB = document.createElement('button');
      nav.append(pill, btnA, btnB);

      Object.defineProperty(nav, 'offsetWidth', { value: 240 });
      Object.defineProperty(nav, 'offsetHeight', { value: 600 });
      [btnA, btnB].forEach((b) => {
        Object.defineProperty(b, 'offsetWidth', { value: 200 });
        Object.defineProperty(b, 'offsetHeight', { value: 40 });
      });

      nav.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 600 });
      btnA.getBoundingClientRect = () => ({ left: 20, top: 40, width: 200, height: 40 });
      btnB.getBoundingClientRect = () => ({ left: 20, top: 120, width: 200, height: 40 });

      moveLiquidPill(pill, btnA, { animate: false, radius: 10 });
      moveLiquidPill(pill, btnB, { animate: true, radius: 10 });
      expect(pill.__rafId).toBe(77);

      // Simulate ResizeObserver firing mid-flight with animate: false toward the same destination
      moveLiquidPill(pill, btnB, { animate: false, radius: 10 });
      expect(cancelSpy).not.toHaveBeenCalledWith(77);
      expect(pill.__rafId).toBe(77);
    } finally {
      rafSpy.mockRestore();
      cancelSpy.mockRestore();
    }
  });
});

describe('tutor panel routing', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('maps stored and explicit roles to a sidebar shell', () => {
    expect(getPanelRole()).toBe('student');
    localStorage.setItem('topkorbo_role', 'teacher');
    expect(getPanelRole()).toBe('tutor');
    expect(getPanelRole('tutor')).toBe('tutor');
    expect(getPanelRole('mentor')).toBe('tutor');
    expect(getPanelRole('admin')).toBeNull();
    expect(getPanelRole('student')).toBe('student');
  });

  it('keeps every tutor sidebar destination except pricing inside the persistent shell', () => {
    for (const path of [
      '/dashboard',
      '/forum/post/7',
      '/qbank',
      '/mock-test',
      '/upload-question',
      '/mentor/live-class',
      '/teacher',
      '/battle',
      '/make-contest-question',
      '/make-contest-question/choose-qbank',
      '/cheating-verify',
      '/ielts-teacher',
      '/ielts-teacher/reading/upload',
      '/support',
      '/setting'
    ]) {
      expect(isPersistentShellRoute(path, 'tutor'), path).toBe(true);
      expect(isTutorPanelRoute(path), path).toBe(true);
    }
    expect(isPersistentShellRoute('/pricing', 'tutor')).toBe(false);
    expect(isPersistentShellRoute('/mock-test/exam', 'tutor')).toBe(false);
    expect(isPersistentShellRoute('/upload-question', 'student')).toBe(false);
    expect(isPersistentShellRoute('/dashboard', null)).toBe(false);
    expect(isTutorPanelRoute('/pricing')).toBe(false);
    expect(isTutorPanelRoute('/admin/users')).toBe(false);
  });

  it('maps tutor paths to their sidebar items so the pill moves on the first frame', () => {
    expect(getActiveTabFromPath('/upload-question')).toBe('upload-question');
    expect(getActiveTabFromPath('/mentor/live-class')).toBe('live-class');
    expect(getActiveTabFromPath('/teacher')).toBe('teacher');
    expect(getActiveTabFromPath('/make-contest-question/confirm')).toBe('make-contest-question');
    expect(getActiveTabFromPath('/cheating-verify')).toBe('cheating-verify');
    expect(getActiveTabFromPath('/ielts-teacher')).toBe('ielts-teacher');
    expect(getActiveTabFromPath('/ielts-teacher/speaking/upload')).toBe('ielts-teacher-speaking');
  });

  it('slides in tutor sidebar order and walks the contest wizard by step', () => {
    expect(getTransitionDirection('/dashboard', '/forum')).toBe(1);
    expect(getTransitionDirection('/upload-question', '/mock-test')).toBe(-1);
    expect(getTransitionDirection('/mentor/live-class', '/teacher')).toBe(1);
    expect(getTransitionDirection('/make-contest-question', '/cheating-verify')).toBe(1);
    expect(getTransitionDirection('/cheating-verify', '/battle')).toBe(-1);
    expect(getRouteOrder('/qbank')).toBeLessThan(getRouteOrder('/upload-question'));

    expect(getTransitionDirection('/make-contest-question', '/make-contest-question/next-two')).toBe(1);
    expect(getTransitionDirection('/make-contest-question/next-two', '/make-contest-question/choose-qbank')).toBe(1);
    expect(getTransitionDirection('/make-contest-question/choose-qbank', '/make-contest-question/next-two')).toBe(-1);
    expect(getTransitionDirection('/make-contest-question/next-two', '/make-contest-question/confirm')).toBe(1);
    expect(getTransitionDirection('/make-contest-question/next-two', '/make-contest-question/next')).toBe(-1);
    expect(getTransitionDirection('/ielts-teacher/writing/upload', '/ielts-teacher/speaking/upload')).toBe(1);
  });
});

describe('getTransitionDirection query and sub-route direction', () => {
  it('computes forward and backward directions for step and settings section queries', () => {
    expect(getTransitionDirection('/mock-test', '/mock-test', '', '?step=2')).toBe(1);
    expect(getTransitionDirection('/mock-test', '/mock-test', '?step=2', '?step=1')).toBe(-1);
    expect(getTransitionDirection('/battle', '/battle', '?step=1', '?step=3')).toBe(1);
    expect(getTransitionDirection('/battle', '/battle', '?step=3', '?step=2')).toBe(-1);
    expect(getTransitionDirection('/setting', '/setting', '?section=personal', '?section=academic')).toBe(1);
    expect(getTransitionDirection('/setting', '/setting', '?section=subscription', '?section=linking')).toBe(-1);
  });
});

describe('moveLiquidPill underline mode', () => {
  it('anchors an underline inset bar across bottom edge when line is true', () => {
    const container = document.createElement('div');
    const pill = document.createElement('span');
    const target = document.createElement('button');
    container.appendChild(pill);
    container.appendChild(target);
    Object.defineProperties(container, {
      clientWidth: { value: 320, configurable: true },
      clientHeight: { value: 44, configurable: true },
      scrollLeft: { value: 0, configurable: true },
      scrollTop: { value: 0, configurable: true },
    });
    Object.defineProperties(target, {
      offsetLeft: { value: 96, configurable: true },
      offsetTop: { value: 0, configurable: true },
      offsetWidth: { value: 88, configurable: true },
      offsetHeight: { value: 44, configurable: true },
    });
    pill.animate = vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() }));

    moveLiquidPill(pill, target, { animate: false, line: true });

    expect(pill.style.opacity).toBe('1');
    expect(pill.style.clipPath).toMatch(/^inset\(\d+(\.\d+)?px /);
  });
});

describe('mountStudentSwitchers forum tabs and pricing toggle', () => {
  it('attaches .ns-glide-pill--line for forum tabs and .ns-glide-pill for pricing toggle', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div class="forum-feed-tabs">
        <button class="forum-feed-tab forum-feed-tab--active">Latest</button>
        <button class="forum-feed-tab">Trending</button>
      </div>
      <div class="pricing-toggle-container">
        <button type="button" class="pricing-toggle-option selected" aria-pressed="true">Yearly</button>
        <button type="button" class="pricing-toggle-option" aria-pressed="false">Monthly</button>
      </div>
    `;
    document.body.appendChild(root);
    const cleanup = mountStudentSwitchers(root);

    expect(root.querySelector('.forum-feed-tabs > .ns-glide-pill--line')).not.toBeNull();
    expect(root.querySelector('.pricing-toggle-container > .ns-glide-pill')).not.toBeNull();

    cleanup();
    root.remove();
  });

  it('attaches .ns-glide-pill--card to Contests leaderboard segmented toggle', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div class="ct-segmented" role="group">
        <button type="button" class="ct-segmented__btn is-active" aria-pressed="true">By points</button>
        <button type="button" class="ct-segmented__btn" aria-pressed="false">By rating</button>
      </div>
    `;
    document.body.appendChild(root);
    const cleanup = mountStudentSwitchers(root);

    expect(root.querySelector('.ct-segmented > .ns-glide-pill--card')).not.toBeNull();

    cleanup();
    root.remove();
  });
});

describe('runViewTransition', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.vtDir;
  });

  it('calls update synchronously as a fallback when startViewTransition is unavailable', () => {
    const orig = document.startViewTransition;
    document.startViewTransition = undefined;
    const update = vi.fn();

    runViewTransition(update, 1);

    expect(update).toHaveBeenCalledTimes(1);
    document.startViewTransition = orig;
  });

  it('uses startViewTransition, sets data-vt-dir during flight, and clears on finish', async () => {
    const orig = document.startViewTransition;
    let seenDir;
    let resolveFinished;
    const finished = new Promise((r) => {
      resolveFinished = r;
    });
    document.startViewTransition = vi.fn((arg) => {
      seenDir = document.documentElement.dataset.vtDir;
      if (typeof arg === 'function') arg();
      else arg?.update?.();
      return { finished };
    });

    const update = vi.fn();
    runViewTransition(update, -1);

    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(seenDir).toBe('backward');

    resolveFinished();
    await finished;
    await Promise.resolve();
    expect(document.documentElement.dataset.vtDir).toBeUndefined();
    document.startViewTransition = orig;
  });
});
