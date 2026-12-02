import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { eraseHighlightsByPath, eraseStrokeByPath, highlightIntersectsPath, strokeIntersectsPath, splitStrokePoints, strokeGroup } from './readerInputGeometry';
import { computeWidth } from '../../hooks/usePenRenderer';
import { useDrawing } from '../../hooks/useDrawing';
import { useHighlights } from '../../hooks/useHighlights';
import { syncAnnotations } from '../../services/annotationApi';

vi.mock('react-hot-toast', () => ({ default: { error: vi.fn() } }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

const stroke = { strokeWidth: 2, referenceWidth: 100, points: [{ x: 0.1, y: 0.5, w: 2, p: 0.4 }, { x: 0.9, y: 0.5, w: 2, p: 0.8 }] };
const highlight = { _id: 'saved', pageNumber: 1, text: 'A highlighted line', rects: [{ x: 0.2, y: 0.4, width: 0.6, height: 0.2 }] };

describe('continuous eraser geometry', () => {
  it('clicks through sparse pen segments and splits exactly at the swept eraser boundary', () => {
    expect(strokeIntersectsPath(stroke, [{ x: 50, y: 50 }], 100, 100, 4)).toBe(true);
    const segments = eraseStrokeByPath(stroke, [{ x: 50, y: 20 }, { x: 50, y: 80 }], 100, 100, 4);
    expect(segments).toHaveLength(2);
    expect(segments[0][0]).toMatchObject({ x: 0.1, y: 0.5 });
    expect(segments[0].at(-1).x).toBeCloseTo(0.45);
    expect(segments[1][0].x).toBeCloseTo(0.55);
    expect(segments[1].at(-1).x).toBe(0.9);
    expect(segments[0].at(-1).p).toBeGreaterThan(0.4);
  });

  it('erases dots, diagonal sweeps and zoomed pressure widths without false hits', () => {
    const dot = { ...stroke, points: [{ x: 0.5, y: 0.5, w: 10 }] };
    expect(strokeIntersectsPath(dot, [{ x: 0, y: 50 }, { x: 100, y: 50 }], 100, 100, 4)).toBe(true);
    expect(eraseStrokeByPath(dot, [{ x: 50, y: 50 }], 100, 100, 4)).toEqual([]);
    expect(strokeIntersectsPath(dot, [{ x: 100, y: 62 }], 200, 100, 4)).toBe(true);
    expect(strokeIntersectsPath(stroke, [{ x: 100, y: 50 }, { x: 120, y: 50 }], 100, 100, 4)).toBe(false);
    expect(eraseStrokeByPath(stroke, [{ x: 40, y: 20 }, { x: 60, y: 80 }], 100, 100, 4)).toHaveLength(2);
    expect(eraseStrokeByPath(stroke, [{ x: 0, y: 50 }, { x: 100, y: 50 }], 100, 100, 4)).toEqual([]);
    expect(eraseStrokeByPath(stroke, [{ x: 0, y: 0 }], 100, 100, 4)).toBeNull();
  });

  it('cuts repeated crossings into separate segments without joining erased gaps', () => {
    const path = [{ x: 30, y: 20 }, { x: 30, y: 80 }, { x: 70, y: 80 }, { x: 70, y: 20 }];
    const segments = eraseStrokeByPath(stroke, path, 100, 100, 4);
    expect(segments).toHaveLength(3);
    expect(segments[1][0].x).toBeCloseTo(0.35);
    expect(segments[1].at(-1).x).toBeCloseTo(0.65);
  });

  it('hits text highlights between events and preserves the untouched parts', () => {
    const path = [{ x: 50, y: 0 }, { x: 50, y: 100 }];
    expect(highlightIntersectsPath(highlight, path, 100, 100, 4)).toBe(true);
    expect(highlightIntersectsPath(highlight, [{ x: 0, y: 0 }, { x: 100, y: 0 }], 100, 100, 4)).toBe(false);
    const changes = eraseHighlightsByPath([highlight], path, 100, 100, 4);
    expect(changes.saved).toHaveLength(2);
    expect(changes.saved[0].x + changes.saved[0].width).toBeCloseTo(0.46);
    expect(changes.saved[1].x).toBeCloseTo(0.54);
  });
});

describe('pen input', () => {
  it('preserves all points of a long gesture within API limits and one stroke group', () => {
    const points = Array.from({ length: 12000 }, (_, i) => ({ x: i / 12000, y: 0.5 }));
    const parts = splitStrokePoints(points);
    expect(parts.map((part) => part.length)).toEqual([6000, 6000, 2]);
    expect(parts.flatMap((part, i) => i ? part.slice(1) : part)).toEqual(points);
    expect(strokeGroup({ clientId: 'stroke-id:part:0' })).toBe(strokeGroup({ clientId: 'stroke-id:part:2' }));
  });
  it('keeps the release endpoint and pressure width, rejects secondary pointers, and cancels cleanly', () => {
    const context = Object.fromEntries(['setTransform', 'clearRect', 'beginPath', 'moveTo', 'arc', 'lineTo', 'closePath', 'fill'].map((key) => [key, vi.fn()]));
    const canvasRef = { current: { getContext: () => context, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }), setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() } };
    const onCommit = vi.fn();
    const { result } = renderHook(() => useDrawing({ canvasRef, pageWidth: 100, pageHeight: 100, color: '#000000', baseWidth: 3, pressureSimEnabled: true, active: true, onCommit }));
    const event = (type, x, extra = {}) => ({ type, clientX: x, clientY: 50, timeStamp: x + 100, pointerId: 1, pointerType: 'pen', pressure: 0.7, button: 0, preventDefault() {}, ...extra });
    act(() => {
      result.current.handlers.onPointerDown(event('pointerdown', 10));
      result.current.handlers.onPointerMove(event('pointermove', 20, { pointerId: 2 }));
      result.current.handlers.onPointerMove(event('pointermove', 30));
      result.current.handlers.onPointerUp(event('pointerup', 30.01, { pressure: 0 }));
    });
    expect(onCommit).toHaveBeenCalledTimes(1);
    const points = onCommit.mock.calls[0][0].points;
    expect(points).toHaveLength(3);
    expect(points.at(-1).x).toBeCloseTo(0.3001);
    expect(points.at(-1).w).toBe(points.at(-2).w);
    act(() => {
      result.current.handlers.onPointerDown(event('pointerdown', 40));
      result.current.handlers.onPointerCancel(event('pointercancel', 50));
      result.current.handlers.onPointerUp(event('pointerup', 60));
    });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(computeWidth(3, 3, 0, true)).toBeLessThan(computeWidth(0, 3, 0, true));
    expect(computeWidth(3, 3, 0, false)).toBe(3);
  });
});

const response = (data, success = true) => ({ ok: success, json: async () => ({ success, data, message: 'Save failed' }) });
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
const settings = { bookId: 'book', chapterId: 'chapter', apiBase: '/api' };

it('saves busy pages in ordered batches within the operation and point limits', async () => {
  const fetchMock = vi.fn(async (_url, init) => {
    const body = JSON.parse(init.body);
    expect(body.upserts.length).toBeLessThanOrEqual(100);
    expect(body.deletes.length).toBeLessThanOrEqual(100);
    expect(body.upserts.reduce((sum, item) => sum + item.points.length, 0)).toBeLessThanOrEqual(50000);
    return response({ annotations: body.upserts });
  });
  vi.stubGlobal('fetch', fetchMock);
  const points = Array.from({ length: 6000 }, () => ({ x: 0.5, y: 0.5 }));
  const upserts = Array.from({ length: 101 }, (_, i) => ({ ...stroke, points: i < 10 ? points : stroke.points, clientId: `stroke-${i}` }));
  const deletes = Array.from({ length: 205 }, (_, i) => ({ clientId: `deleted-${i}` }));
  const result = await syncAnnotations({ bookId: 'book', chapterId: 'chapter', pageNumber: 1, upserts, deletes });
  expect(result.annotations).toEqual(upserts);
  expect(fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body).deletes)).toEqual(deletes);
});

describe('highlight save ordering', () => {
  it('waits for creation before erasing and never resurrects the optimistic highlight', async () => {
    localStorage.setItem('topkorbo_token', 'test');
    const create = deferred();
    const fetchMock = vi.fn().mockResolvedValueOnce(response({ highlights: [] })).mockReturnValueOnce(create.promise).mockResolvedValueOnce(response({}));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useHighlights(settings));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let add;
    let erase;
    act(() => { add = result.current.addHighlight(highlight); });
    const id = result.current.highlights[0]._id;
    act(() => { erase = result.current.deleteHighlight(id); });
    expect(result.current.highlights).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => { create.resolve(response({ ...highlight, _id: 'server-id' })); await Promise.all([add, erase]); });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/highlights/server-id');
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
    expect(result.current.highlights).toEqual([]);
  });

  it('serializes rapid partial erases and keeps the latest geometry during old responses', async () => {
    localStorage.setItem('topkorbo_token', 'test');
    const first = deferred();
    const second = deferred();
    const fetchMock = vi.fn().mockResolvedValueOnce(response({ highlights: [highlight] })).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useHighlights(settings));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const rects1 = [{ ...highlight.rects[0], width: 0.4 }];
    const rects2 = [{ ...highlight.rects[0], width: 0.2 }];
    let save1;
    let save2;
    act(() => { save1 = result.current.updateHighlight('saved', { rects: rects1 }); save2 = result.current.updateHighlight('saved', { rects: rects2 }); });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(result.current.highlights[0].rects).toEqual(rects2);
    await act(async () => { first.resolve(response({ ...highlight, rects: rects1 })); await save1; });
    expect(result.current.highlights[0].rects).toEqual(rects2);
    await act(async () => { second.resolve(response({ ...highlight, rects: rects2 })); await save2; });
    expect(result.current.highlights[0].rects).toEqual(rects2);
  });

  it('rolls back only the failed change and ignores a previous chapter response', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('topkorbo_token', 'test');
    const failed = deferred();
    const success = deferred();
    const oldChapter = deferred();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(response({ highlights: [highlight] })).mockReturnValueOnce(failed.promise).mockReturnValueOnce(success.promise).mockReturnValueOnce(oldChapter.promise).mockResolvedValueOnce(response({ highlights: [] })));
    const { result, rerender } = renderHook((props) => useHighlights(props), { initialProps: settings });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let add1;
    let add2;
    act(() => { add1 = result.current.addHighlight({ ...highlight, text: 'first' }); add2 = result.current.addHighlight({ ...highlight, text: 'second' }); });
    await act(async () => { failed.resolve(response(null, false)); await add1; });
    expect(result.current.highlights.map((item) => item.text)).toEqual([highlight.text, 'second']);
    await act(async () => { success.resolve(response({ ...highlight, _id: 'second-id', text: 'second' })); await add2; });
    rerender({ ...settings, chapterId: 'old-chapter' });
    rerender({ ...settings, chapterId: 'new-chapter' });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { oldChapter.resolve(response({ highlights: [highlight] })); });
    expect(result.current.highlights).toEqual([]);
  });
});
