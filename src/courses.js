/*
 * Sugarslope - the six courses, easiest first.
 *
 * Each course is a list of segments for Course.buildCourse:
 *   dir      direction of travel: E, S, W or N (S and E run down the screen)
 *   len      tiles to lay
 *   w        width of the path in tiles
 *   drop     height levels lost per tile (1 gentle ramp, 2 steep ramp)
 *   ledge    height levels to drop off a small cliff first
 *   surface  frost (plain), taffy (sticky), mint (slippery), wafer (breaks),
 *            boost (sprinkle strip), goal
 *   items    things placed at step t along the segment, lat tiles to the side
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Courses = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COURSES = [
    {
      name: 'Frosting Steps',
      subtitle: 'Practice run. Roll Pip down to the gold ribbon.',
      time: 40,
      startHeight: 30,
      startDir: 'E',
      palette: { skyTop: '#ffd6e8', skyBottom: '#fff4d6', top: '#ffb3cf', side: '#e8a36b', sideDark: '#c27b45', trim: '#fff' },
      segments: [
        { dir: 'E', len: 5, w: 5 },
        { len: 4, drop: 1, items: [{ type: 'star', t: 2, lat: -1 }] },
        { len: 3 },
        { dir: 'S', len: 3, w: 5 },
        { len: 4, drop: 1 },
        { len: 2, items: [{ type: 'star', t: 1, lat: 1 }] },
        { len: 3, ledge: 2 },
        { dir: 'E', len: 5, w: 5, items: [{ type: 'bumper', t: 3, lat: 1 }] },
        { len: 5, drop: 1 },
        { len: 2 },
        { dir: 'S', len: 3, w: 5 },
        { len: 3, drop: 2, items: [{ type: 'star', t: 1, lat: 0 }] },
        { len: 2 },
        { len: 3, surface: 'goal' },
      ],
    },
    {
      name: 'Taffy Terraces',
      subtitle: 'Taffy is sticky and mint is slippery. Gumdrop guards are pacing.',
      time: 35,
      startHeight: 34,
      startDir: 'S',
      palette: { skyTop: '#ffe3c2', skyBottom: '#fff8e8', top: '#ffd08a', side: '#b9784a', sideDark: '#8e5530', trim: '#fff6e0' },
      segments: [
        { dir: 'S', len: 4, w: 5 },
        { len: 4, drop: 1 },
        { len: 4, surface: 'taffy', items: [{ type: 'star', t: 2, lat: 0 }] },
        { len: 2 },
        { dir: 'E', len: 5, w: 5, items: [{ type: 'guard', t: 2, speed: 1.3 }] },
        { len: 4, drop: 1 },
        { len: 2 },
        { len: 3, ledge: 2 },
        { dir: 'S', len: 5, w: 3, surface: 'mint' },
        { len: 3, drop: 1, surface: 'mint' },
        { len: 2, w: 5 },
        { dir: 'E', len: 7, w: 5, items: [
          { type: 'guard', t: 1.5, phase: 0.5 },
          { type: 'guard', t: 4.5, phase: 0 },
          { type: 'star', t: 6, lat: 2 },
        ] },
        { len: 4, drop: 2 },
        { len: 2 },
        { dir: 'S', len: 3, w: 5, surface: 'goal' },
      ],
    },
    {
      name: 'Licorice Loop',
      subtitle: 'Licorice sweepers swing across the path. Pick your moment.',
      time: 40,
      startHeight: 40,
      startDir: 'E',
      palette: { skyTop: '#e7d4ff', skyBottom: '#fdf0ff', top: '#d8b8ff', side: '#a8607a', sideDark: '#7a3d55', trim: '#fff' },
      segments: [
        { dir: 'E', len: 4, w: 5 },
        { len: 3, drop: 1 },
        { len: 6, items: [{ type: 'sweeper', t: 3, lat: 0, arm: 1.9, spin: 1.3 }] },
        { dir: 'S', len: 4, w: 3 },
        { len: 4, drop: 1 },
        { len: 2 },
        { dir: 'E', len: 3, w: 3 },
        { len: 7, w: 5, items: [
          { type: 'sweeper', t: 3, lat: 0, arm: 2.1, spin: -1.5, arms: 3 },
          { type: 'star', t: 6, lat: -2 },
        ] },
        { len: 3, w: 3 },
        { dir: 'S', len: 5, drop: 1, w: 3, items: [{ type: 'bumper', t: 2, lat: 1 }] },
        { len: 2, w: 5 },
        { len: 2, ledge: 3 },
        { dir: 'E', len: 6, w: 5, items: [{ type: 'sweeper', t: 3, lat: 0, arm: 2.1, spin: 1.8, arms: 2 }] },
        { len: 3, drop: 2, w: 3 },
        { len: 2 },
        { dir: 'S', len: 3, w: 5, surface: 'goal' },
      ],
    },
    {
      name: 'Fizzwater Falls',
      subtitle: 'Fizz vents throw you up in the air. Sprinkle strips speed you up.',
      time: 40,
      startHeight: 44,
      startDir: 'S',
      palette: { skyTop: '#c9f1ff', skyBottom: '#f0fcff', top: '#9fe3e0', side: '#7c8fc4', sideDark: '#556699', trim: '#fff' },
      segments: [
        { dir: 'S', len: 4, w: 5 },
        { len: 3, drop: 1 },
        { len: 4, w: 3, surface: 'boost' },
        { len: 4, w: 5, items: [{ type: 'star', t: 2, lat: 2 }] },
        { len: 3, ledge: 2 },
        { dir: 'E', len: 8, w: 5, items: [
          { type: 'vent', t: 2, lat: 0 },
          { type: 'vent', t: 5, lat: 1, phase: 1.2 },
        ] },
        { len: 3, drop: 1 },
        { len: 2 },
        { dir: 'S', len: 7, w: 5, items: [
          { type: 'vent', t: 1, lat: -1, phase: 0.6 },
          { type: 'vent', t: 3, lat: 1, phase: 1.8 },
          { type: 'guard', t: 5 },
        ] },
        { len: 2, ledge: 2 },
        { len: 4, drop: 2, w: 3 },
        { len: 2 },
        { dir: 'E', len: 4, w: 3, surface: 'boost' },
        { len: 4, w: 5, surface: 'taffy', items: [{ type: 'star', t: 2, lat: -2 }] },
        { len: 2 },
        { dir: 'S', len: 3, w: 5, surface: 'goal' },
      ],
    },
    {
      name: 'Wafer Wharf',
      subtitle: 'Wafer bridges crumble if you linger. Keep rolling.',
      time: 45,
      startHeight: 48,
      startDir: 'E',
      palette: { skyTop: '#ffe9b8', skyBottom: '#fffaf0', top: '#f7e2a0', side: '#c48a52', sideDark: '#93602f', trim: '#fff' },
      segments: [
        { dir: 'E', len: 4, w: 5 },
        { len: 3, drop: 1 },
        { len: 5, w: 3, surface: 'wafer' },
        { len: 3, w: 5, items: [{ type: 'star', t: 1, lat: 2 }] },
        { dir: 'S', len: 4, w: 3 },
        { len: 4, drop: 1, surface: 'mint' },
        { len: 3, surface: 'wafer' },
        { len: 2, w: 5 },
        { dir: 'E', len: 7, w: 5, items: [
          { type: 'guard', t: 2 },
          { type: 'guard', t: 5, phase: 0.6 },
        ] },
        { len: 5, w: 3, surface: 'wafer' },
        { len: 2, w: 5 },
        { dir: 'S', len: 6, w: 5, items: [{ type: 'sweeper', t: 3, lat: 0, arm: 2.1, spin: 1.5 }] },
        { len: 3, drop: 2, w: 3 },
        { len: 2 },
        { len: 4, surface: 'wafer' },
        { len: 2, w: 5, items: [{ type: 'star', t: 1, lat: 0 }] },
        { dir: 'E', len: 3, w: 5, surface: 'goal' },
      ],
    },
    {
      name: 'Peppermint Peak',
      subtitle: 'The last climb down. Everything at once.',
      time: 45,
      startHeight: 56,
      startDir: 'S',
      palette: { skyTop: '#d4f5e0', skyBottom: '#ffffff', top: '#f4f8f6', side: '#d84a5a', sideDark: '#a3303d', trim: '#ff8a96' },
      segments: [
        { dir: 'S', len: 3, w: 5 },
        { len: 4, drop: 2, w: 3 },
        { len: 2 },
        { dir: 'E', len: 5, w: 3 },
        { len: 5, w: 5, surface: 'mint', items: [
          { type: 'bumper', t: 1, lat: -1 },
          { type: 'bumper', t: 3, lat: 2 },
        ] },
        { len: 2 },
        { dir: 'S', len: 7, w: 5, items: [
          { type: 'sweeper', t: 3, lat: 0, arm: 2.2, spin: -1.8, arms: 3 },
          { type: 'star', t: 6, lat: 2 },
        ] },
        { len: 4, drop: 1, w: 3 },
        { len: 2 },
        { dir: 'E', len: 7, w: 5, items: [
          { type: 'vent', t: 1, lat: 0 },
          { type: 'guard', t: 3.5, speed: 2 },
          { type: 'vent', t: 5.5, lat: 1, phase: 1.2 },
        ] },
        { len: 4, w: 3, surface: 'wafer' },
        { len: 3, ledge: 2, w: 5 },
        { dir: 'S', len: 4, w: 3, surface: 'boost' },
        { len: 4, w: 5, surface: 'taffy' },
        { dir: 'E', len: 6, w: 5, items: [
          { type: 'sweeper', t: 2, lat: 0, arm: 2.2, spin: 2.0, arms: 2 },
          { type: 'guard', t: 5 },
        ] },
        { len: 3, drop: 2, w: 3 },
        { len: 2 },
        { dir: 'S', len: 3, w: 5, surface: 'goal' },
      ],
    },
  ];

  return { COURSES };
});
