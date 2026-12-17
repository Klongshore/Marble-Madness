/*
 * Sugarslope - the game's rules: courses in order, the clock, scoring,
 * falls and respawns. Knows nothing about the page, so it can be tested.
 */
(function (root, factory) {
  const req = typeof require === 'function';
  const S = root.Sugarslope || {};
  const mod = factory(
    req ? require('./course.js') : S.Course,
    req ? require('./physics.js') : S.Physics,
    req ? require('./hazards.js') : S.Hazards
  );
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Game = mod;
})(typeof self !== 'undefined' ? self : this, function (Course, Physics, Hazards) {
  'use strict';

  const STEP = 1 / 120;

  const RULES = {
    READY_TIME: 2,
    FALL_DELAY: 1.6,
    CRUNCH_DELAY: 1.4,
    CLEAR_TIME: 3.5,
    END_TIME: 3,
    CLEAR_BONUS: 1000, // times the course number
    SECOND_BONUS: 50, // per whole second left at each goal
    FINISH_BONUS: 5000,
    FINISH_SECOND_BONUS: 200, // per whole second left at the last goal
  };

  const STATE = {
    TITLE: 'title',
    READY: 'ready',
    PLAYING: 'playing',
    RESPAWN: 'respawn',
    CLEAR: 'clear',
    TIMEUP: 'timeup',
    FINISHED: 'finished',
    OVER: 'over',
  };

  class Game {
    constructor(specs, scores) {
      if (!Array.isArray(specs) || specs.length === 0) throw new Error('No courses');
      this.specs = specs;
      this.scores = scores || null;
      this.state = STATE.TITLE;
      this.paused = false;
      this.courseIndex = 0;
      this.course = null;
      this.ball = null;
      this.hazards = [];
      this.score = 0;
      this.timeLeft = 0;
      this.starsTaken = 0;
      this.stateTimer = 0;
      this.lastSafe = null;
      this.lastBonus = 0;
      this.falls = 0;
      this.respawnReason = null;
      this.events = [];
      this.accumulator = 0;
      this.goalReached = false;
    }

    startGame(startAt) {
      this.score = 0;
      this.falls = 0;
      this.starsTaken = 0;
      this.paused = false;
      this.courseIndex = startAt || 0;
      this.timeLeft = 0;
      this.loadCourse(this.courseIndex, true);
    }

    loadCourse(index, addTime) {
      const spec = this.specs[index];
      this.courseIndex = index;
      this.course = Course.buildCourse(spec);
      this.hazards = Hazards.createHazards(this.course);
      const s = this.course.start;
      this.ball = Physics.createBall(s.x, s.y, this.course.groundAt(s.x, s.y));
      this.lastSafe = { x: s.x, y: s.y };
      if (addTime) this.timeLeft += this.course.time;
      this.state = STATE.READY;
      this.stateTimer = RULES.READY_TIME;
      this.goalReached = false;
      this.accumulator = 0;
      this.emit({ type: 'course', index: index, name: this.course.name });
    }

    emit(e) {
      this.events.push(e);
    }

    /** Takes the events since the last call. */
    drainEvents() {
      const out = this.events;
      this.events = [];
      return out;
    }

    togglePause() {
      if (this.state === STATE.TITLE || this.state === STATE.OVER) return false;
      this.paused = !this.paused;
      this.emit({ type: this.paused ? 'pause' : 'resume' });
      return this.paused;
    }

    /** How far along the course the ball is, 0 to 1. */
    progress() {
      if (!this.course || !this.ball) return 0;
      const path = this.course.path;
      let best = 0;
      let bestD = Infinity;
      for (let n = 0; n < path.length; n++) {
        const d = Math.hypot(path[n].x - this.ball.x, path[n].y - this.ball.y);
        if (d < bestD) { bestD = d; best = n; }
      }
      // Measure from the start tile (one in from the back edge).
      const from = Math.min(1, path.length - 1);
      const span = path.length - 1 - from;
      return span > 0 ? Math.max(0, best - from) / span : 0;
    }

    isLastCourse() {
      return this.courseIndex >= this.specs.length - 1;
    }

    update(dt, input) {
      if (this.paused || this.state === STATE.TITLE || this.state === STATE.OVER) return;
      dt = Math.min(dt, 0.1);
      this.accumulator += dt;
      while (this.accumulator >= STEP) {
        this.accumulator -= STEP;
        this.tick(STEP, input);
        if (this.state === STATE.TITLE || this.state === STATE.OVER) {
          this.accumulator = 0;
          break;
        }
      }
    }

    tick(h, input) {
      switch (this.state) {
        case STATE.READY:
          this.world(h);
          this.stateTimer -= h;
          if (this.stateTimer <= 0) {
            this.state = STATE.PLAYING;
            this.emit({ type: 'go' });
          }
          break;
        case STATE.PLAYING:
          if (this.runClock(h)) break;
          this.play(h, input);
          break;
        case STATE.RESPAWN:
          if (this.runClock(h)) break;
          this.world(h);
          this.stateTimer -= h;
          if (this.stateTimer <= 0) {
            Physics.place(this.ball, this.course, this.lastSafe.x, this.lastSafe.y);
            this.state = STATE.PLAYING;
            this.emit({ type: 'respawned' });
          }
          break;
        case STATE.CLEAR:
          this.world(h);
          this.stateTimer -= h;
          if (this.stateTimer <= 0) this.loadCourse(this.courseIndex + 1, true);
          break;
        case STATE.TIMEUP:
        case STATE.FINISHED:
          this.world(h);
          this.stateTimer -= h;
          if (this.stateTimer <= 0) {
            this.state = STATE.OVER;
            this.emit({ type: 'over', score: this.score, qualifies: !!(this.scores && this.scores.qualifies(this.score)) });
          }
          break;
        default:
          break;
      }
    }

    /** Moves the clock; returns true if time ran out. */
    runClock(h) {
      this.timeLeft -= h;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.state = STATE.TIMEUP;
        this.stateTimer = RULES.END_TIME;
        this.emit({ type: 'timeup' });
        return true;
      }
      return false;
    }

    world(h) {
      Hazards.updateHazards(this.hazards, this.course, h);
      this.course.update(h);
    }

    play(h, input) {
      const ev = [];
      Physics.stepBall(this.ball, this.course, input, h, ev);
      this.world(h);
      Hazards.collide(this.hazards, this.ball, this.course, ev);
      let lost = null;
      for (const e of ev) {
        if (e.type === 'fell' || e.type === 'crunch') lost = lost || e.type;
        if (e.type === 'star') {
          this.starsTaken++;
          this.score += Hazards.H.STAR_POINTS;
          this.timeLeft += Hazards.H.STAR_SECONDS;
        }
        if (e.type === 'goal' && !lost) {
          this.reachGoal();
        }
        if (e.type !== 'goal') this.emit(e);
      }
      if (lost) {
        this.falls++;
        this.respawnReason = lost;
        this.state = STATE.RESPAWN;
        this.stateTimer = lost === 'fell' ? RULES.FALL_DELAY : RULES.CRUNCH_DELAY;
        this.ball.vx = this.ball.vy = 0;
        return;
      }
      if (this.state === STATE.PLAYING && this.ball.grounded) {
        const spot = Physics.safeSpot(this.course, this.ball.x, this.ball.y);
        if (spot) this.lastSafe = spot;
      }
    }

    reachGoal() {
      if (this.goalReached) return;
      this.goalReached = true;
      const secs = Math.ceil(this.timeLeft);
      if (this.isLastCourse()) {
        this.lastBonus = RULES.FINISH_BONUS + secs * RULES.FINISH_SECOND_BONUS;
        this.score += this.lastBonus;
        this.state = STATE.FINISHED;
        this.stateTimer = RULES.END_TIME + 1;
        this.emit({ type: 'finished', bonus: this.lastBonus });
      } else {
        this.lastBonus = RULES.CLEAR_BONUS * (this.courseIndex + 1) + secs * RULES.SECOND_BONUS;
        this.score += this.lastBonus;
        this.state = STATE.CLEAR;
        this.stateTimer = RULES.CLEAR_TIME;
        this.emit({ type: 'clear', bonus: this.lastBonus, carry: this.timeLeft });
      }
    }

    /** Saves the score under a name. Returns the place in the table or -1. */
    submitName(name) {
      let place = -1;
      if (this.scores) place = this.scores.add(name, this.score, this.courseIndex + 1);
      this.state = STATE.TITLE;
      return place;
    }

    backToTitle() {
      this.state = STATE.TITLE;
      this.paused = false;
    }
  }

  return { Game, STATE, RULES, STEP };
});
