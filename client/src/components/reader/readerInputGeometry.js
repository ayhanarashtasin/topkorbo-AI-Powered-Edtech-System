export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Match the API's per-stroke limit while retaining every sample and joining endpoint.
export function splitStrokePoints(points) {
  const parts = [];
  for (let start = 0; start < Math.max(1, points.length - 1); start += 5999) {
    parts.push(points.slice(start, start + 6000));
  }
  return parts;
}

export function strokeGroup(stroke) {
  return (stroke.clientId || stroke._id || '').split(':part:')[0];
}

export function distancePointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function orientation(ax, ay, bx, by, cx, cy) {
  return (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a.x, a.y, b.x, b.y, c.x, c.y);
  const o2 = orientation(a.x, a.y, b.x, b.y, d.x, d.y);
  const o3 = orientation(c.x, c.y, d.x, d.y, a.x, a.y);
  const o4 = orientation(c.x, c.y, d.x, d.y, b.x, b.y);
  if (!(o1 * o2 <= 0 && o3 * o4 <= 0)) return false;
  return Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) <= Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x))
    && Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) <= Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y));
}

function segmentDistance(a, b, c, d) {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(
    distancePointToSegment(a.x, a.y, c.x, c.y, d.x, d.y),
    distancePointToSegment(b.x, b.y, c.x, c.y, d.x, d.y),
    distancePointToSegment(c.x, c.y, a.x, a.y, b.x, b.y),
    distancePointToSegment(d.x, d.y, a.x, a.y, b.x, b.y)
  );
}

function strokePointsPx(stroke, pageWidth, pageHeight) {
  const scale = stroke.referenceWidth ? pageWidth / stroke.referenceWidth : 1;
  return (stroke?.points || []).map((point) => ({
    x: point.x * pageWidth,
    y: point.y * pageHeight,
    radius: (point.w || stroke.strokeWidth || 3) * scale / 2
  }));
}

export function strokeIntersectsPath(stroke, path, pageWidth, pageHeight, radiusPx) {
  const strokePoints = strokePointsPx(stroke, pageWidth, pageHeight);
  if (strokePoints.length === 0 || path.length === 0) return false;
  for (let strokeIndex = 0; strokeIndex < strokePoints.length; strokeIndex += 1) {
    const from = strokePoints[Math.max(0, strokeIndex - 1)];
    const to = strokePoints[strokeIndex];
    for (let pathIndex = 0; pathIndex < path.length; pathIndex += 1) {
      if (segmentDistance(
        from, to, path[Math.max(0, pathIndex - 1)], path[pathIndex]
      ) <= radiusPx + Math.max(from.radius, to.radius)) return true;
    }
  }
  return false;
}

// Parameter intervals on AB covered by a round eraser swept from C to D.
// A capsule is the union of its rectangular middle and two circular caps.
function capsuleIntervals(a, b, c, d, radius) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lengthSquared = vx * vx + vy * vy;
  if (!lengthSquared) {
    return distancePointToSegment(a.x, a.y, c.x, c.y, d.x, d.y) <= radius ? [[0, 1]] : [];
  }
  const intervals = [];
  for (const center of [c, d]) {
    const ox = a.x - center.x;
    const oy = a.y - center.y;
    const projection = ox * vx + oy * vy;
    const discriminant = projection * projection - lengthSquared * (ox * ox + oy * oy - radius * radius);
    if (discriminant < 0) continue;
    const root = Math.sqrt(discriminant);
    const start = Math.max(0, (-projection - root) / lengthSquared);
    const end = Math.min(1, (-projection + root) / lengthSquared);
    if (end >= start) intervals.push([start, end]);
  }
  const dx = d.x - c.x;
  const dy = d.y - c.y;
  const length = Math.hypot(dx, dy);
  if (length) {
    let start = 0;
    let end = 1;
    for (const [offset, delta, min, max] of [
      [((a.x - c.x) * dx + (a.y - c.y) * dy) / length, (vx * dx + vy * dy) / length, 0, length],
      [((a.x - c.x) * -dy + (a.y - c.y) * dx) / length, (vx * -dy + vy * dx) / length, -radius, radius]
    ]) {
      if (Math.abs(delta) < 1e-10) {
        if (offset < min || offset > max) end = -1;
      } else {
        const first = (min - offset) / delta;
        const last = (max - offset) / delta;
        start = Math.max(start, Math.min(first, last));
        end = Math.min(end, Math.max(first, last));
      }
    }
    if (end >= start) intervals.push([start, end]);
  }
  return intervals;
}

export function eraseStrokeByPath(stroke, path, pageWidth, pageHeight, radiusPx) {
  const points = stroke?.points || [];
  if (points.length === 0 || path.length === 0) return null;
  if (!strokeIntersectsPath(stroke, path, pageWidth, pageHeight, radiusPx)) return null;
  if (points.length === 1) return [];
  const pixels = strokePointsPx(stroke, pageWidth, pageHeight);
  const segments = [];
  let current = [];
  const finish = () => {
    if (current.length) segments.push(current);
    current = [];
  };
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1];
    const b = points[index];
    const interpolate = (t) => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      w: (a.w || stroke.strokeWidth || 3) * (1 - t) + (b.w || stroke.strokeWidth || 3) * t,
      p: (a.p || 0) * (1 - t) + (b.p || 0) * t
    });
    const intervals = [];
    const radius = radiusPx + Math.max(pixels[index - 1].radius, pixels[index].radius);
    for (let cursor = 0; cursor < path.length; cursor += 1) {
      intervals.push(...capsuleIntervals(pixels[index - 1], pixels[index], path[Math.max(0, cursor - 1)], path[cursor], radius));
    }
    intervals.sort((left, right) => left[0] - right[0]);
    let from = 0;
    for (const [start, end] of intervals) {
      if (start > from) {
        if (!current.length) current.push(interpolate(from));
        current.push(interpolate(start));
      }
      finish();
      from = Math.max(from, end);
    }
    if (from < 1) {
      if (!current.length) current.push(interpolate(from));
      current.push(b);
    }
  }
  finish();
  return segments;
}

function samplePath(path, spacing) {
  if (path.length < 2) return path;
  const samples = [path[0]];
  for (let index = 1; index < path.length; index += 1) {
    const from = path[index - 1];
    const to = path[index];
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(distance / spacing));
    for (let step = 1; step <= steps; step += 1) {
      const ratio = step / steps;
      samples.push({ x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio });
    }
  }
  return samples;
}

export function eraseHighlightsByPath(highlights, path, pageWidth, pageHeight, radiusPx) {
  const changes = {};
  const samples = samplePath(path, Math.max(2, radiusPx / 2));
  for (const highlight of highlights || []) {
    let rects = Array.isArray(highlight.rects) ? highlight.rects : [];
    let changed = false;
    for (const cursor of samples) {
      const nextRects = [];
      for (const rect of rects) {
        const left = rect.x * pageWidth;
        const top = rect.y * pageHeight;
        const right = (rect.x + rect.width) * pageWidth;
        const bottom = (rect.y + rect.height) * pageHeight;
        const nearestX = clamp(cursor.x, left, right);
        const nearestY = clamp(cursor.y, top, bottom);
        if (Math.hypot(nearestX - cursor.x, nearestY - cursor.y) >= radiusPx) {
          nextRects.push(rect);
          continue;
        }
        changed = true;
        // Text highlights stay line-aligned; trim only the circle's horizontal reach.
        const reach = Math.sqrt(radiusPx * radiusPx - (nearestY - cursor.y) ** 2);
        const cutLeft = clamp((cursor.x - reach) / pageWidth, rect.x, rect.x + rect.width);
        const cutRight = clamp((cursor.x + reach) / pageWidth, rect.x, rect.x + rect.width);
        const leftWidth = cutLeft - rect.x;
        const rightWidth = rect.x + rect.width - cutRight;
        if (leftWidth > 0.0005) nextRects.push({ ...rect, width: leftWidth });
        if (rightWidth > 0.0005) nextRects.push({ ...rect, x: cutRight, width: rightWidth });
      }
      rects = nextRects;
      if (rects.length === 0) break;
    }
    if (changed) changes[String(highlight._id)] = rects;
  }
  return changes;
}

export function highlightIntersectsPath(highlight, path, pageWidth, pageHeight, radiusPx) {
  return (highlight?.rects || []).some((rect) => {
    const left = rect.x * pageWidth;
    const top = rect.y * pageHeight;
    const right = (rect.x + rect.width) * pageWidth;
    const bottom = (rect.y + rect.height) * pageHeight;
    const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    return path.some((cursor, index) => {
      if (Math.hypot(clamp(cursor.x, left, right) - cursor.x, clamp(cursor.y, top, bottom) - cursor.y) <= radiusPx) return true;
      const previous = path[Math.max(0, index - 1)];
      return corners.some((corner, edge) => segmentDistance(previous, cursor, corner, corners[(edge + 1) % 4]) <= radiusPx);
    });
  });
}
