/*
 * Sugarslope - the ground model and the course builder.
 *
 * A course is a grid of tiles. Each tile has a height level (h) for its
 * high side and may slope down toward one compass direction:
 *   E = +x, W = -x, S = +y, N = -y.
 * One height level is LEVEL world units. A gentle ramp drops one level per
 * tile; a steep ramp drops two.
 *
 * Courses are written as a list of segments (see courses.js), which the
 * builder turns into tiles, a center line (path) and placed objects.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Course = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LEVEL = 0.5;
  const DIRS = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
  // "Right hand" side of each travel direction, used for lateral offsets.
  const PERP = { E: [0, 1], S: [-1, 0], W: [0, -1], N: [1, 0] };
  const OPPOSITE = { E: 'W', W: 'E', S: 'N', N: 'S' };
  const SURFACES = ['frost', 'taffy', 'mint', 'wafer', 'boost', 'goal'];

  const WAFER_DELAY = 0.7; // seconds of contact before a wafer tile breaks
  const WAFER_REGROW = 5; // seconds before a broken wafer tile is back

  function makeTile(h, dir, steep, surface) {
    return {
      h: h,
      dir: dir || null,
      steep: dir ? steep || 1 : 0,
      surface: surface || 'frost',
      boostDir: null,
      gone: false,
      crumble: 0, // seconds of contact so far (wafer)
      regrow: 0, // seconds until a broken wafer tile is back
      pad: false,
    };
  }

  /** Height of a tile's top at a point inside it (fx, fy in 0..1). */
  function tileHeight(tile, fx, fy) {
    const top = tile.h * LEVEL;
    if (!tile.dir) return top;
    const drop = tile.steep * LEVEL;
    switch (tile.dir) {
      case 'E': return top - fx * drop;
      case 'W': return top - (1 - fx) * drop;
      case 'S': return top - fy * drop;
      case 'N': return top - (1 - fy) * drop;
      default: return top;
    }
  }

  /** Rise of a tile's top per unit of x and of y. */
  function tileGradient(tile) {
    if (!tile || !tile.dir) return { gx: 0, gy: 0 };
    const drop = tile.steep * LEVEL;
    switch (tile.dir) {
      case 'E': return { gx: -drop, gy: 0 };
      case 'W': return { gx: drop, gy: 0 };
      case 'S': return { gx: 0, gy: -drop };
      case 'N': return { gx: 0, gy: drop };
      default: return { gx: 0, gy: 0 };
    }
  }

  class Course {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.tiles = new Array(width * height).fill(null);
      this.items = [];
      this.path = [];
      this.name = '';
      this.subtitle = '';
      this.time = 60;
      this.palette = null;
      this.minZ = 0;
      this.maxZ = 0;
      this.voidZ = -6;
    }

    tile(i, j) {
      if (i < 0 || j < 0 || i >= this.width || j >= this.height) return null;
      return this.tiles[j * this.width + i];
    }

    setTile(i, j, tile) {
      if (i < 0 || j < 0 || i >= this.width || j >= this.height) {
        throw new Error('Tile out of range: ' + i + ',' + j);
      }
      this.tiles[j * this.width + i] = tile;
    }

    /** The solid tile under a point, or null over empty space. */
    tileAt(x, y) {
      const t = this.tile(Math.floor(x), Math.floor(y));
      return t && !t.gone ? t : null;
    }

    groundAt(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const t = this.tile(i, j);
      if (!t || t.gone) return -Infinity;
      return tileHeight(t, x - i, y - j);
    }

    gradientAt(x, y) {
      return tileGradient(this.tileAt(x, y));
    }

    /** Called while the ball rests on a wafer tile. Returns true if it broke now. */
    touchWafer(tile, dt) {
      if (!tile || tile.surface !== 'wafer' || tile.gone) return false;
      tile.crumble += dt;
      if (tile.crumble >= WAFER_DELAY) {
        tile.gone = true;
        tile.regrow = WAFER_REGROW;
        return true;
      }
      return false;
    }

    /** Brings broken wafer tiles back after a while. */
    update(dt) {
      for (const t of this.tiles) {
        if (t && t.gone) {
          t.regrow -= dt;
          if (t.regrow <= 0) {
            t.gone = false;
            t.regrow = 0;
            t.crumble = 0;
          }
        }
      }
    }

    forEachTile(fn) {
      for (let j = 0; j < this.height; j++) {
        for (let i = 0; i < this.width; i++) {
          const t = this.tiles[j * this.width + i];
          if (t) fn(t, i, j);
        }
      }
    }
  }

  function lateralRange(w) {
    const lo = -Math.floor((w - 1) / 2);
    return { lo: lo, hi: lo + w - 1 };
  }

  /**
   * Builds a Course from a spec:
   * {
   *   name, subtitle, time, palette, startDir, startHeight,
   *   segments: [{ dir, len, w, drop, ledge, surface, items: [...] }]
   * }
   * drop: levels lost per tile (1 gentle, 2 steep, negative to climb).
   * ledge: levels to drop off a cliff before the segment's first tile.
   * items: [{ type, t, lat, ...settings }] where t is the step along the
   *        segment and lat the offset to the right of the travel direction.
   */
  function buildCourse(spec) {
    if (!spec || !Array.isArray(spec.segments) || spec.segments.length === 0) {
      throw new Error('A course needs at least one segment');
    }
    const cells = new Map();
    const key = (i, j) => i + ',' + j;
    const rawItems = [];
    const rawPath = [];

    let cx = 0;
    let cy = 0;
    let h = spec.startHeight != null ? spec.startHeight : 40;
    let dir = spec.startDir || 'E';
    let w = 3;
    let first = true;

    function paint(i, j, tile, force) {
      const k = key(i, j);
      const old = cells.get(k);
      if (!old || old.pad || force) cells.set(k, tile);
    }

    function paintPad(size) {
      const r = lateralRange(size);
      for (let a = r.lo; a <= r.hi; a++) {
        for (let b = r.lo; b <= r.hi; b++) {
          const t = makeTile(h, null, 0, 'frost');
          t.pad = true;
          paint(cx + a, cy + b, t, false);
        }
      }
    }

    for (const seg of spec.segments) {
      const newDir = seg.dir || dir;
      if (!DIRS[newDir]) throw new Error('Unknown direction: ' + newDir);
      if (seg.w) w = seg.w;
      if (!first && newDir !== dir) paintPad(w);
      dir = newDir;
      const len = seg.len || 1;
      const drop = seg.drop || 0;
      const surface = seg.surface || 'frost';
      if (SURFACES.indexOf(surface) < 0) throw new Error('Unknown surface: ' + surface);
      const d = DIRS[dir];
      const p = PERP[dir];
      const range = lateralRange(w);
      const centers = [];

      for (let s = 0; s < len; s++) {
        if (!first) {
          cx += d[0];
          cy += d[1];
        }
        first = false;
        if (s === 0 && seg.ledge) h -= seg.ledge;

        let proto;
        if (drop > 0) {
          proto = { h: h, dir: dir, steep: drop };
          h -= drop;
        } else if (drop < 0) {
          proto = { h: h - drop, dir: OPPOSITE[dir], steep: -drop };
          h -= drop;
        } else {
          proto = { h: h, dir: null, steep: 0 };
        }
        for (let k = range.lo; k <= range.hi; k++) {
          const t = makeTile(proto.h, proto.dir, proto.steep, surface);
          if (surface === 'boost') t.boostDir = dir;
          paint(cx + p[0] * k, cy + p[1] * k, t, !!seg.overwrite);
        }
        const c = { x: cx + 0.5, y: cy + 0.5 };
        centers.push(c);
        rawPath.push({ x: c.x, y: c.y, dir: dir, w: w });
      }

      for (const item of seg.items || []) {
        const t = Math.max(0, Math.min(len - 1, item.t || 0));
        const i0 = Math.floor(t);
        const i1 = Math.min(centers.length - 1, i0 + 1);
        const f = t - i0;
        const bx = centers[i0].x + (centers[i1].x - centers[i0].x) * f;
        const by = centers[i0].y + (centers[i1].y - centers[i0].y) * f;
        const lat = item.lat || 0;
        const placed = Object.assign({}, item, {
          x: bx + p[0] * lat,
          y: by + p[1] * lat,
        });
        if (item.type === 'guard') {
          const span = item.span || [range.lo, range.hi];
          placed.ax = bx + p[0] * span[0];
          placed.ay = by + p[1] * span[0];
          placed.bx = bx + p[0] * span[1];
          placed.by = by + p[1] * span[1];
        }
        rawItems.push(placed);
      }
    }

    // Fit everything into a grid with a margin around it.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const k of cells.keys()) {
      const parts = k.split(',');
      const i = +parts[0];
      const j = +parts[1];
      if (i < minX) minX = i;
      if (j < minY) minY = j;
      if (i > maxX) maxX = i;
      if (j > maxY) maxY = j;
    }
    const margin = 2;
    const ox = margin - minX;
    const oy = margin - minY;
    const course = new Course(maxX - minX + 1 + margin * 2, maxY - minY + 1 + margin * 2);
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [k, t] of cells) {
      const parts = k.split(',');
      t.pad = false;
      course.setTile(+parts[0] + ox, +parts[1] + oy, t);
      const top = t.h * LEVEL;
      const low = top - t.steep * LEVEL;
      if (low < minZ) minZ = low;
      if (top > maxZ) maxZ = top;
    }
    course.items = rawItems.map((it, n) => {
      const out = Object.assign({}, it, { id: n, x: it.x + ox, y: it.y + oy });
      if (it.type === 'guard') {
        out.ax = it.ax + ox;
        out.ay = it.ay + oy;
        out.bx = it.bx + ox;
        out.by = it.by + oy;
      }
      return out;
    });
    course.path = rawPath.map((pt) => ({ x: pt.x + ox, y: pt.y + oy, dir: pt.dir, w: pt.w }));
    // Start one tile in from the back edge, so Pip isn't right at a drop.
    const startPt = course.path[Math.min(1, course.path.length - 1)];
    course.start = { x: startPt.x, y: startPt.y };
    course.name = spec.name || 'Unnamed course';
    course.subtitle = spec.subtitle || '';
    course.time = spec.time || 60;
    course.palette = spec.palette || null;
    course.minZ = minZ;
    course.maxZ = maxZ;
    course.voidZ = minZ - 6;
    return course;
  }

  return {
    LEVEL,
    DIRS,
    PERP,
    OPPOSITE,
    SURFACES,
    WAFER_DELAY,
    WAFER_REGROW,
    makeTile,
    tileHeight,
    tileGradient,
    Course,
    buildCourse,
  };
});
