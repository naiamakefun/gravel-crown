// The ring road as geometry: a closed Catmull-Rom spine sampled once, with arc length, tangent and
// normal at every sample, plus the quarry cut that shortcuts the right-hand sweep. Everything the
// race asks about the ground goes through here: where a kart is on the road, which way it points,
// whether it is on asphalt, gravel or the cut, and how far round it has come.

import { TRACK_POINTS, TRACK_HALF_WIDTH, SHORTCUT, CHECKPOINTS, WORLD } from './config.js';

const SAMPLE_COUNT = 960;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const wrapIndex = (i, m = SAMPLE_COUNT) => ((i % m) + m) % m;

/** A segment's distance and the closest point on it, used by the cut as well as by wall queries. */
export function segmentHit(ax, ay, bx, by, px, py) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { t, x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

export function buildTrack() {
  const n = SAMPLE_COUNT;
  const count = TRACK_POINTS.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const half = new Float64Array(n);
  const s = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const u = (i / n) * count;
    const seg = Math.floor(u);
    const t = u - seg;
    const p0 = TRACK_POINTS[wrapIndex(seg - 1, count)];
    const p1 = TRACK_POINTS[wrapIndex(seg, count)];
    const p2 = TRACK_POINTS[wrapIndex(seg + 1, count)];
    const p3 = TRACK_POINTS[wrapIndex(seg + 2, count)];
    const [px, py] = catmull(p0, p1, p2, p3, t);
    x[i] = px;
    y[i] = py;
    const w0 = TRACK_HALF_WIDTH[wrapIndex(seg, count)];
    const w1 = TRACK_HALF_WIDTH[wrapIndex(seg + 1, count)];
    half[i] = w0 + (w1 - w0) * (t * t * (3 - 2 * t));
  }
  for (let i = 1; i <= n; i += 1) {
    const a = wrapIndex(i - 1);
    const b = wrapIndex(i);
    s[i] = s[i - 1] + Math.hypot(x[b] - x[a], y[b] - y[a]);
  }
  const length = s[n];

  const track = {
    n,
    x,
    y,
    half,
    s,
    length,
    /** Distance along the spine for a fraction of the lap. */
    dist(fraction) {
      return ((fraction % 1) + 1) % 1 * length;
    },
    /** The sample nearest a distance along the spine. */
    indexAt(dist) {
      const target = ((dist % length) + length) % length;
      let lo = 0;
      let hi = n;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (s[mid + 1] < target) lo = mid + 1;
        else hi = mid;
      }
      return wrapIndex(lo);
    },
    /** The point, heading and normal (pointing left of travel) at a distance along the spine. */
    at(dist, lateral = 0) {
      const i = track.indexAt(dist);
      const j = wrapIndex(i + 1);
      const segLen = s[i + 1] - s[i] || 1;
      const along = ((((dist % length) + length) % length) - s[i]) / segLen;
      const px = x[i] + (x[j] - x[i]) * along;
      const py = y[i] + (y[j] - y[i]) * along;
      const heading = Math.atan2(y[j] - y[i], x[j] - x[i]);
      const nx = Math.sin(heading);
      const ny = -Math.cos(heading);
      return { x: px + nx * lateral, y: py + ny * lateral, heading, nx, ny, halfWidth: half[i] };
    },
    /**
     * Where a point sits on the road, searching near a hint index so a kart that moved a little
     * costs a little. Returns the sample, the signed lateral offset (positive to the left) and the
     * distance along the spine.
     */
    project(px, py, hint = -1) {
      let best = -1;
      let bestDist = Infinity;
      if (hint < 0) {
        for (let i = 0; i < n; i += 1) {
          const d = (x[i] - px) ** 2 + (y[i] - py) ** 2;
          if (d < bestDist) { bestDist = d; best = i; }
        }
      } else {
        for (let k = -14; k <= 14; k += 1) {
          const i = wrapIndex(hint + k);
          const d = (x[i] - px) ** 2 + (y[i] - py) ** 2;
          if (d < bestDist) { bestDist = d; best = i; }
        }
      }
      const i = best;
      const j = wrapIndex(i + 1);
      const hit = segmentHit(x[i], y[i], x[j], y[j], px, py);
      const segLen = Math.hypot(x[j] - x[i], y[j] - y[i]) || 1;
      const heading = Math.atan2(y[j] - y[i], x[j] - x[i]);
      const nx = Math.sin(heading);
      const ny = -Math.cos(heading);
      const offset = (px - hit.x) * nx + (py - hit.y) * ny;
      return {
        index: i,
        offset,
        halfWidth: half[i],
        dist: s[i] + hit.t * segLen,
        heading,
        onRoad: Math.abs(offset) <= half[i],
      };
    },
    /** The cut, as a corridor between two distances along the spine. */
    cut: null,
  };

  const a = track.at(track.dist(SHORTCUT.from));
  const b = track.at(track.dist(SHORTCUT.to));
  const cutLen = Math.hypot(b.x - a.x, b.y - a.y);
  const arcLen = track.dist(SHORTCUT.to) - track.dist(SHORTCUT.from);
  track.cut = {
    ax: a.x, ay: a.y, bx: b.x, by: b.y,
    length: cutLen,
    arcLength: arcLen,
    saved: arcLen - cutLen,
    halfWidth: SHORTCUT.halfWidth,
    heading: Math.atan2(b.y - a.y, b.x - a.x),
    /** How far inside the corridor a point is, or null when it is outside it. */
    probe(px, py) {
      const hit = segmentHit(a.x, a.y, b.x, b.y, px, py);
      if (hit.dist > SHORTCUT.halfWidth) return null;
      return { along: hit.t, offset: hit.dist, side: 0, heading: track.cut.heading };
    },
    pointAt(along, lateral = 0) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len;
      const ny = -dx / len;
      return { x: a.x + dx * along + nx * lateral, y: a.y + dy * along + ny * lateral, heading: track.cut.heading };
    },
  };

  track.checkpointDists = CHECKPOINTS.map((f) => track.dist(f));
  return track;
}

/** What a kart is standing on, and how much the ground takes off it. */
export function surfaceAt(track, kart) {
  const cut = track.cut.probe(kart.x, kart.y);
  if (cut) {
    const flying = kart.boost > 0;
    return {
      kind: 'cut',
      grip: flying ? SHORTCUT.boostGrip : SHORTCUT.grip,
      speed: flying ? SHORTCUT.boostFactor : SHORTCUT.speedFactor,
      flying,
      cut,
    };
  }
  const proj = kart.proj;
  if (!proj || Math.abs(proj.offset) > proj.halfWidth) {
    return { kind: 'gravel', grip: 0.55, speed: KART_OFF_TRACK, flying: false, cut: null };
  }
  return { kind: 'road', grip: 1, speed: 1, flying: false, cut: null };
}

const KART_OFF_TRACK = 0.62;

/** The fraction of the lap a kart has covered, 0 at the line and rising as it goes round. */
export function lapFraction(track, kart) {
  return (((kart.proj.dist % track.length) + track.length) % track.length) / track.length;
}

/** A point a little way along the spine from a kart, for steering the rivals down the road. */
export function lookAhead(track, kart, distance, lateral = 0) {
  return track.at(kart.proj.dist + distance, lateral);
}

/** The nearest kart ahead of `kart` inside a cone, or null. */
export function rivalAhead(karts, kart, range, cone) {
  let best = null;
  let bestDist = range;
  for (const other of karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const dist = Math.hypot(dx, dy);
    if (dist > bestDist || dist < 1) continue;
    let delta = Math.atan2(dy, dx) - kart.heading;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) > cone) continue;
    bestDist = dist;
    best = other;
  }
  return best;
}

export const WORLD_BOUNDS = WORLD;
