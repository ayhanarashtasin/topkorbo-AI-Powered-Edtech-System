import { useCallback, useEffect, useRef } from 'react';
import {
  drawTaperedStroke,
  computeWidth,
  clamp
} from './usePenRenderer';

const PALM_REJECTION_MS = 60;

export function useDrawing({
  canvasRef,
  pageWidth,
  pageHeight,
  color,
  baseWidth,
  pressureSimEnabled,
  active,
  onCommit
}) {
  const strokeRef = useRef([]);
  const pxRef = useRef([]);
  const drawnIdxRef = useRef(0);
  const rafIdRef = useRef(0);
  const activePointerIdRef = useRef(null);
  const activeRectRef = useRef(null);
  const lastNonTouchRef = useRef({ ts: 0, type: 'mouse' });

  const clearActiveCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [canvasRef]);

  const toLocal = useCallback((event) => {
    const rect = activeRectRef.current || canvasRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return null;
    return {
      nx: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      ny: clamp((event.clientY - rect.top) / rect.height, 0, 1),
      pressure: event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : 0,
      t: event.timeStamp || performance.now(),
      rect
    };
  }, [canvasRef]);

  // Render only new segments; work stays linear for long strokes.
  const drawPendingSegments = useCallback(() => {
    const canvas = canvasRef.current;
    const points = pxRef.current;
    if (!canvas || points.length === 0) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (drawnIdxRef.current === 0) {
      drawTaperedStroke(ctx, [points[0]], color);
      drawnIdxRef.current = 1;
    }
    if (points.length > drawnIdxRef.current) drawTaperedStroke(ctx, points.slice(drawnIdxRef.current - 1), color);
    drawnIdxRef.current = points.length;
  }, [canvasRef, color]);

  const scheduleDraw = useCallback(() => {
    if (rafIdRef.current) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = 0;
      drawPendingSegments();
    });
  }, [drawPendingSegments]);

  const appendSamples = useCallback((reactEvent) => {
    const nativeEvent = reactEvent.nativeEvent || reactEvent;
    const coalesced = typeof nativeEvent.getCoalescedEvents === 'function'
      ? nativeEvent.getCoalescedEvents()
      : [];
    const events = coalesced.length > 0 ? coalesced : [nativeEvent];
    for (const event of events) {
      const local = toLocal(event);
      if (!local) continue;
      const previous = strokeRef.current[strokeRef.current.length - 1];
      if (previous && previous.x === local.nx && previous.y === local.ny) continue;
      const raw = { x: local.nx, y: local.ny, t: local.t, p: local.pressure };
      const dt = previous ? Math.max(1, raw.t - previous.t) : 1;
      const velocity = previous
        ? Math.hypot((raw.x - previous.x) * local.rect.width, (raw.y - previous.y) * local.rect.height) / dt
        : 0;
      const targetWidth = computeWidth(velocity, baseWidth, raw.p, pressureSimEnabled);
      const width = previous
        ? (nativeEvent.type === 'pointerup' ? previous.w : previous.w + (targetWidth - previous.w) * 0.35)
        : targetWidth;
      raw.w = width;
      strokeRef.current.push(raw);
      pxRef.current.push({ x: raw.x * local.rect.width, y: raw.y * local.rect.height, w: width });
    }
  }, [baseWidth, pressureSimEnabled, toLocal]);

  const abandonStroke = useCallback((event) => {
    const pointerId = activePointerIdRef.current;
    if (pointerId === null || (event?.pointerId !== undefined && event.pointerId !== pointerId)) return;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    activePointerIdRef.current = null;
    try { canvasRef.current?.releasePointerCapture(pointerId); } catch { /* already released */ }
    activeRectRef.current = null;
    strokeRef.current = [];
    pxRef.current = [];
    drawnIdxRef.current = 0;
    clearActiveCanvas();
  }, [canvasRef, clearActiveCanvas]);

  const onPointerDown = useCallback((event) => {
    if (!active || event.isPrimary === false || activePointerIdRef.current !== null) return;
    if (event.button !== 0) return;

    if (event.pointerType === 'touch') {
      const last = lastNonTouchRef.current;
      if (last.type !== 'touch' && event.timeStamp - last.ts < PALM_REJECTION_MS) return;
    } else {
      lastNonTouchRef.current = { ts: event.timeStamp, type: event.pointerType };
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    activeRectRef.current = canvas.getBoundingClientRect();
    if (!activeRectRef.current.width || !activeRectRef.current.height) return;
    activePointerIdRef.current = event.pointerId;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* unsupported browser */ }

    strokeRef.current = [];
    pxRef.current = [];
    drawnIdxRef.current = 0;
    clearActiveCanvas();
    appendSamples(event);
    drawPendingSegments();
    event.preventDefault();
  }, [active, appendSamples, canvasRef, clearActiveCanvas, drawPendingSegments]);

  const onPointerMove = useCallback((event) => {
    if (!active || event.pointerId !== activePointerIdRef.current) return;
    appendSamples(event);
    scheduleDraw();
    event.preventDefault();
  }, [active, appendSamples, scheduleDraw]);

  const finishStroke = useCallback((event) => {
    const pointerId = activePointerIdRef.current;
    if (!active || pointerId === null || event.pointerId !== pointerId) return;
    appendSamples(event);
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    drawPendingSegments();
    const sampled = strokeRef.current;
    const referenceWidth = activeRectRef.current?.width || pageWidth;
    activePointerIdRef.current = null;
    try { canvasRef.current?.releasePointerCapture(pointerId); } catch { /* already released */ }
    activeRectRef.current = null;
    strokeRef.current = [];
    pxRef.current = [];
    drawnIdxRef.current = 0;

    if (sampled.length === 0) return;
    const points = sampled.map(({ x, y, w, p }) => ({ x, y, w, p }));
    onCommit?.({ color, baseWidth, referenceWidth, points, clientTs: Date.now() });
  }, [active, appendSamples, baseWidth, canvasRef, color, drawPendingSegments, onCommit, pageWidth]);

  useEffect(() => () => {
    if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
  }, []);

  useEffect(() => {
    if (!active) abandonStroke();
  }, [abandonStroke, active]);

  useEffect(() => () => abandonStroke(), [abandonStroke, pageWidth, pageHeight]);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishStroke,
      onPointerCancel: abandonStroke,
      onLostPointerCapture: abandonStroke
    }
  };
}

export default useDrawing;
