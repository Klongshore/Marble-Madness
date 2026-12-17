/*
 * Sugarslope - isometric math shared by the renderer and the input code.
 * World: x and y run across the ground in tile units, z is height.
 * Screen: u to the right, v downward, in pixels.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Iso = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TILE_W = 64; // width of one tile's diamond in pixels
  const TILE_H = 32; // height of one tile's diamond in pixels
  const Z_SCALE = 32; // pixels per world unit of height

  function project(x, y, z) {
    return {
      u: (x - y) * (TILE_W / 2),
      v: (x + y) * (TILE_H / 2) - z * Z_SCALE,
    };
  }

  /**
   * Turns a direction on screen into a direction on the ground, so that
   * pushing toward a spot on screen rolls the ball toward that spot.
   * Returns a unit vector, or {x:0,y:0} for no direction.
   */
  function screenDirToWorld(u, v) {
    const a = u / (TILE_W / 2); // x - y
    const b = v / (TILE_H / 2); // x + y
    const x = (a + b) / 2;
    const y = (b - a) / 2;
    const len = Math.hypot(x, y);
    if (len < 1e-9) return { x: 0, y: 0 };
    return { x: x / len, y: y / len };
  }

  return { TILE_W, TILE_H, Z_SCALE, project, screenDirToWorld };
});
