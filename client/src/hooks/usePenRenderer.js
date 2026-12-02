export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Velocity is in CSS pixels/ms. The caller ignores synthetic mouse pressure.
export function computeWidth(velocity, baseWidth, pressure, pressureSimEnabled) {
  if (!(pressure > 0) && !pressureSimEnabled) return baseWidth;
  const p = pressure > 0 ? clamp(pressure, 0, 1) : clamp(1 - velocity * 0.3, 0.2, 1);
  return baseWidth * (0.45 + 1.1 * p);
}

// Live and saved strokes share round, variable-width segments.
// One filled path prevents holes at sharp turns and self intersections.
export function drawTaperedStroke(ctx, points, color) {
  if (!points?.length) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const radius = (point.w || 3) / 2;
    ctx.moveTo(point.x + radius, point.y);
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    if (!index) continue;
    const previous = points[index - 1];
    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const nx = -dy / length;
    const ny = dx / length;
    const previousRadius = (previous.w || 3) / 2;
    ctx.moveTo(previous.x + nx * previousRadius, previous.y + ny * previousRadius);
    ctx.lineTo(previous.x - nx * previousRadius, previous.y - ny * previousRadius);
    ctx.lineTo(point.x - nx * radius, point.y - ny * radius);
    ctx.lineTo(point.x + nx * radius, point.y + ny * radius);
    ctx.closePath();
  }
  ctx.fill();
}
