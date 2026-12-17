/*
 * Sugarslope - wires the game to the page: the loop, the panels and the keys.
 */
(function () {
  'use strict';
  const S = window.Sugarslope;
  const { Game, STATE } = S.Game;

  function safeStorage() {
    try {
      const k = '__sugarslope_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (e) {
      return S.Scores.memoryStorage();
    }
  }

  const storage = safeStorage();
  const scores = new S.Scores.ScoreTable(storage);
  const sound = new S.Audio.Sound(storage);
  const canvas = document.getElementById('game');
  const renderer = new S.Render.Renderer(canvas);
  const input = new S.Input.Input(canvas);
  const game = new Game(S.Courses.COURSES, scores);

  // The demo that rolls behind the title screen.
  const demo = new Game(S.Courses.COURSES);
  let pilot = null;
  function startDemo(index) {
    demo.startGame(index % S.Courses.COURSES.length);
    demo.timeLeft = 999;
    demo.drainEvents();
    pilot = new S.Autopilot.Autopilot(demo.course);
    pilot.setHazards(demo.hazards);
    renderer.resetCamera();
  }

  const el = (id) => document.getElementById(id);
  const panels = { title: el('title'), pause: el('pausePanel'), name: el('namePanel'), over: el('overPanel') };
  let mode = 'title'; // title | play | name | over
  let freshPlace = -1;

  function show(which) {
    for (const k in panels) panels[k].classList.toggle('hidden', k !== which);
  }

  function renderScores() {
    const list = el('scoreList');
    list.innerHTML = '';
    scores.list().forEach((e, n) => {
      const li = document.createElement('li');
      li.textContent = e.name + ' ';
      const s = document.createElement('span');
      s.textContent = e.score.toLocaleString();
      li.appendChild(s);
      if (n === freshPlace) li.className = 'fresh';
      list.appendChild(li);
    });
  }

  function goTitle() {
    mode = 'title';
    game.backToTitle();
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    renderScores();
    show('title');
    startDemo(Math.floor(Math.random() * 3));
  }

  function startGame() {
    sound.unlock();
    sound.startMusic();
    input.clear();
    freshPlace = -1;
    mode = 'play';
    show(null);
    renderer.resetCamera();
    game.startGame(0);
  }

  function togglePause() {
    if (mode !== 'play') return;
    const paused = game.togglePause();
    show(paused ? 'pause' : null);
    if (paused && document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    input.clear();
  }

  function updateMuteButton() {
    el('muteBtn').classList.toggle('off', sound.muted);
  }

  function toggleMute() {
    sound.unlock();
    sound.toggleMute();
    updateMuteButton();
  }

  function finish(e) {
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    if (e.qualifies) {
      mode = 'name';
      el('nameScore').textContent = e.score.toLocaleString() + ' points';
      el('nameInput').value = '';
      show('name');
      setTimeout(() => el('nameInput').focus(), 50);
    } else {
      mode = 'over';
      el('overTitle').textContent = game.courseIndex >= game.specs.length - 1 && game.goalReached ? 'You made it!' : 'Game over';
      el('overScore').textContent = e.score.toLocaleString() + ' points';
      show('over');
    }
  }

  const SOUND_FOR = {
    bump: 'bump', thud: 'thud', boing: 'boing', whack: 'whack', star: 'star', fizz: 'fizz',
    crack: 'crack', crunch: 'crunch', fell: 'fell', go: 'go', course: 'ready', clear: 'clear',
    timeup: 'timeup', finished: 'finished',
  };

  // Buttons and keys.
  el('startBtn').addEventListener('click', startGame);
  el('againBtn').addEventListener('click', startGame);
  el('titleBtn').addEventListener('click', goTitle);
  el('resumeBtn').addEventListener('click', togglePause);
  el('quitBtn').addEventListener('click', () => { game.paused = false; goTitle(); });
  el('pauseBtn').addEventListener('click', togglePause);
  el('muteBtn').addEventListener('click', toggleMute);
  el('nameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    freshPlace = game.submitName(el('nameInput').value);
    goTitle();
  });
  canvas.addEventListener('mousedown', () => {
    sound.unlock();
    if (mode === 'play' && !game.paused && canvas.requestPointerLock) {
      try {
        const p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => { /* not allowed here; the mouse still works over the game */ });
      } catch (err) { /* not allowed here */ }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (mode === 'name') return; // typing a name
    if (e.code === 'KeyP' || (e.code === 'Escape' && mode === 'play' && !game.paused)) {
      togglePause();
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (mode === 'title' || mode === 'over') { e.preventDefault(); startGame(); }
      else if (mode === 'play' && game.paused) togglePause();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'play' && !game.paused) togglePause();
  });

  function resize() {
    renderer.resize(window.innerWidth, window.innerHeight, Math.min(2, window.devicePixelRatio || 1));
  }
  window.addEventListener('resize', resize);
  resize();

  // The loop.
  let last = performance.now();
  let lastWhole = null;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mode === 'title') {
      demo.update(dt, demo.state === STATE.PLAYING ? pilot.input(demo.ball) : null);
      for (const e of demo.drainEvents()) if (e.type === 'respawned') pilot.resync(demo.ball);
      if (demo.state === STATE.CLEAR || demo.state === STATE.FINISHED || demo.state === STATE.OVER) {
        startDemo(demo.courseIndex + 1);
      }
      renderer.draw(demo, dt, { noHud: true });
    } else {
      const push = input.read(dt);
      game.update(dt, push);
      const events = game.drainEvents();
      renderer.handleEvents(game, events);
      for (const e of events) {
        if (SOUND_FOR[e.type]) sound.play(SOUND_FOR[e.type], e.strength);
        if (e.type === 'over' && mode === 'play') finish(e);
      }
      if (game.state === STATE.PLAYING || game.state === STATE.RESPAWN) {
        const whole = Math.ceil(game.timeLeft);
        if (whole <= 10 && lastWhole !== null && whole < lastWhole) sound.play('tick');
        lastWhole = whole;
      } else {
        lastWhole = null;
      }
      if (game.ball) sound.roll(game.paused ? 0 : S.Physics.speedOf(game.ball), game.ball.grounded && game.state === STATE.PLAYING);
      renderer.draw(game, game.paused ? 0 : dt, { touch: input.touch });
    }
    requestAnimationFrame(frame);
  }

  updateMuteButton();
  goTitle();
  requestAnimationFrame(frame);

  // For people poking at the game from the browser console.
  window.sugarslope = { game: game, scores: scores, sound: sound };
})();
