// The start menu, the pause menu and the settings. prepare.js connects __snow to the game.
(() => {
  const KEY = 'snowbody.settings';
  const settings = { steer: 'body', volume: 100, quality: 'auto', fullScreen: false, loading: 28 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY))); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} };

  const CAMERA_TROUBLE = {
    none: 'No camera found. Plug one in and try again, or choose Keys.',
    busy: 'Another app is using the camera. Close it and try again.',
    denied: 'The camera is blocked. In Windows Settings, open Privacy & security > Camera and let desktop apps use it.',
    model: 'Body steering won\u2019t run on this computer. Choose Keys.',
    cannot: 'The camera won\u2019t open. Try again, or choose Keys.',
  };
  const STEERING = [['body', 'Body'], ['keys', 'Keys']];

  let play = null, ui = null, body = null, audio = null, game = null;
  let root = null, view = null, back = null, message = '', busy = false, queued = false, loaded = false, lastMode = null, waiting = false;

  const riding = () => !!play?.mode;
  const refreshSound = () => audio?.refresh();

  // ---- What the game calls (mirror.js adds the camera view and the figure) ----
  const snow = globalThis.__snow = {
    paused: false,
    get loudness() { return snow.paused ? 0 : settings.volume / 100 * (waiting ? 0.25 : 1); },
    begin(...parts) {
      [play, ui, body, audio] = parts;
    },
    arrive(parts) {
      game = parts;
      applyQuality();
    },
    tick(mode, camera, flow, step, look) {
      if (mode.mode !== lastMode) {
        if (lastMode === 'body' && mode.mode === 'keys' && !snow.paused) {
          ui.say('<span class="cap">B</span><span>steer with your body again</span>', 7);
        }
        lastMode = mode.mode;
        if (lastMode && lastMode !== settings.steer) {
          settings.steer = lastMode;
          save();
        }
      }
      if (snow.paused) return;
      // Back to body steering in the middle of a ride: hold everything until the camera has found the rider.
      const wait = mode.mode === 'body' && camera.ready && camera.state !== 'on' && (flow.state === 'ride' || flow.state === 'lift');
      if (wait !== waiting) {
        waiting = wait;
        refreshSound();
      }
      if (wait) look();
      else step();
    },
  };

  // ---- Actions ----
  function applyQuality() {
    const quality = game?.quality;
    if (!quality) return;
    quality.pinned = settings.quality !== 'auto';
    if (quality.pinned) quality.ask = +settings.quality;
  }

  function say(text) {
    message = text;
    const note = root?.querySelector('.message');
    if (note) note.textContent = text;
  }

  // Riding while the mountain still loads makes the ride stutter and the loading take twice as long, so the ride
  // waits for it. Whoever can't wait presses again.
  function load() {
    const seconds = performance.now() / 1000;
    if (!loaded && (performance.getEntriesByName('everything').length || seconds > 90)) {
      loaded = true;
      settings.loading = Math.round(seconds);
      save();
    }
    root.style.setProperty('--done', queued ? Math.min(0.97, seconds / settings.loading) : 0);
    if (!queued) return;
    if (loaded && play) go();
    else say(play ? 'Loading the mountain. Press again to ride now' : 'Loading the mountain');
  }

  // Start, or carry on, with the steering that is switched on.
  async function go() {
    if (busy) return;
    if (!play || view === 'start' && !loaded && !queued) {
      queued = true;
      load();
      return;
    }
    queued = false;
    root.style.setProperty('--done', 0);
    audio.start();
    if (play.mode !== settings.steer || settings.steer === 'body' && !body.ready) {
      if (settings.steer === 'keys') play.keys();
      else {
        busy = true;
        say('Starting the camera\u2026');
        await play.camera();
        busy = false;
        if (play.mode !== 'body' || !body.ready) {
          say(CAMERA_TROUBLE[body.why] ?? CAMERA_TROUBLE.cannot);
          return;
        }
      }
    }
    message = '';
    snow.paused = false;
    refreshSound();
    show(null);
  }

  function pause() {
    if (snow.paused || !riding()) return;
    snow.paused = true;
    message = '';
    refreshSound();
    show('pause');
  }

  function restart() {
    if (busy) return;
    game?.flow.home();
    go();
  }

  function leave() {
    if (busy) return;
    game?.flow.home();
    play.again(false);
    snow.paused = false;
    refreshSound();
    show('start');
  }

  // ---- The menu itself ----
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  // The mark beside the line you are on: a turn carved in snow, like the tail of the logo.
  const CARVE = '<svg class="carve" viewBox="0 0 40 24" aria-hidden="true"><path d="M2 4c13-3 24-1 24 4S9 13 10 17s14 4 28 1"/></svg>';
  const item = (text, onclick) => {
    const node = el('button', { type: 'button', className: 'item stop', innerHTML: CARVE, onclick });
    node.append(el('span', { textContent: text }));
    node.dataset.id = text;
    return node;
  };
  // A row of options. The row takes the keyboard: left and right move through its options.
  const options = (label, all, now, pick) => {
    const set = el('div', { className: 'switch' });
    set.setAttribute('role', 'radiogroup');
    set.setAttribute('aria-label', label);
    set.style.setProperty('--n', all.length);
    const choose = (at) => {
      set.at = at;
      set.style.setProperty('--at', at);
      [...set.children].forEach((node, i) => node.setAttribute('aria-checked', String(i === at)));
    };
    all.forEach(([value, text], at) => {
      const node = el('button', { type: 'button', tabIndex: -1, textContent: text });
      node.setAttribute('role', 'radio');
      node.dataset.id = `${label}:${value}`;
      node.onclick = () => { choose(at); pick(value); };
      set.append(node);
    });
    choose(Math.max(0, all.findIndex(([value]) => value === now)));
    set.step = (by) => set.children[Math.max(0, Math.min(all.length - 1, set.at + by))].click();
    return set;
  };
  const row = (label, control, step, note) => {
    const text = el('div', { className: 'label' }, el('span', { textContent: label }));
    if (note) text.append(el('small', { textContent: note }));
    const node = el('div', { className: 'row stop', tabIndex: 0 }, text, control);
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', label);
    node.dataset.id = label;
    node.step = step;
    return node;
  };
  const choice = (label, all, now, pick, note) => {
    const set = options(label, all, now, pick);
    return row(label, set, set.step, note);
  };

  // "Ride with [Body | Keys]": one button, and the switch beside it.
  const ride = (text) => {
    const set = options('Steering', STEERING, settings.steer, (how) => {
      settings.steer = how;
      save();
      if (!busy && !queued) say('');
    });
    const button = el('button', { type: 'button', className: 'go stop', onclick: go }, el('span', { textContent: text }));
    button.dataset.id = 'go';
    button.step = set.step;
    return el('div', { className: 'ride' }, button, set);
  };
  const open = (name) => () => { back = view; show(name); };
  const note = () => {
    const node = el('p', { className: 'message', textContent: message });
    node.setAttribute('role', 'status');
    return node;
  };
  const keys = (names) => el('span', { className: 'keys' }, ...names.map((name) => el('kbd', { textContent: name })));
  const hints = (...pairs) => el('div', { className: 'hints' }, ...pairs.map(([names, what]) => el('span', {}, keys(names), what)));
  const MOVE = [['\u2191', '\u2193'], 'Move'], SELECT = [['Enter'], 'Select'];
  const SIDES = ['\u2190', '\u2192'];

  const VIEWS = {
    start: () => [
      ride('Ride with'),
      note(),
      el('nav', {},
        item('Settings', open('settings')),
        item('Controls', open('controls')),
        item('Credits', () => document.querySelector('.who')?.click()),
        item('Quit', () => desktop.quit())),
      hints(MOVE, [SIDES, 'Body or keys'], SELECT),
    ],
    pause: () => [
      el('h1', { textContent: 'Paused' }),
      ride('Resume with'),
      note(),
      el('nav', {},
        item('Restart from the top', restart),
        item('Settings', open('settings')),
        item('Controls', open('controls')),
        item('Main menu', leave),
        item('Quit', () => desktop.quit())),
      hints(MOVE, [SIDES, 'Body or keys'], SELECT, [['Esc'], 'Resume']),
    ],
    settings: () => {
      const value = el('output');
      const slider = el('input', { type: 'range', min: 0, max: 100, step: 5, tabIndex: -1 });
      slider.setAttribute('aria-label', 'Volume');
      slider.dataset.id = 'volume';
      const set = (volume) => {
        settings.volume = Math.max(0, Math.min(100, volume));
        slider.value = settings.volume;
        slider.style.setProperty('--full', `${settings.volume}%`);
        value.textContent = settings.volume;
        refreshSound();
      };
      set(settings.volume);
      slider.oninput = () => { set(+slider.value); save(); };
      return [
        el('h1', { textContent: 'Settings' }),
        el('div', { className: 'rows' },
          choice('Sound', [[0, 'All'], [1, 'No music'], [2, 'Off']], audio?.stage ?? 0, (stage) => audio?.choose(stage)),
          row('Volume', el('div', { className: 'volume' }, slider, value), (by) => { set(settings.volume + by * 5); save(); }),
          choice('Graphics', [['auto', 'Auto'], ['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']], settings.quality, (quality) => {
            settings.quality = quality;
            save();
            applyQuality();
          }, 'Auto keeps the ride smooth'),
          choice('Full screen', [[false, 'Off'], [true, 'On']], settings.fullScreen, (on) => desktop.setFullScreen(on))),
        el('nav', {}, item('Back', goBack)),
        hints(MOVE, [SIDES, 'Change'], [['Esc'], 'Back']),
      ];
    },
    controls: () => {
      const list = (title, ...lines) => el('section', {}, el('h2', { textContent: title }),
        ...lines.map(([how, what]) => el('div', { className: 'line' }, el('span', { textContent: what }),
          typeof how === 'string' ? el('span', { className: 'how', textContent: how }) : keys(how))));
      return [
        el('h1', { textContent: 'Controls' }),
        el('div', { className: 'lists' },
          list('Body', ['Lean', 'Turn'], ['Bend your knees', 'Go faster'], ['Hands up', 'Stop'], ['Jump', 'Jump'], ['Turn as you jump', 'Spin'], ['Reach for the board', 'Grab']),
          list('Keys', [SIDES, 'Turn'], [['\u2191'], 'Go faster'], [['\u2193'], 'Stop'], [['Space'], 'Hold, let go to jump'], [['R'], 'Back to the top'], [['B'], 'Steer with your body'], [['M'], 'Music and sound'], [['F11'], 'Full screen'])),
        el('nav', {}, item('Back', goBack)),
        hints([['Esc'], 'Back']),
      ];
    },
  };

  const stops = () => [...root.querySelectorAll('.stop')];
  const stopOf = (node) => node?.closest?.('.stop') ?? node?.closest?.('.ride')?.querySelector('.stop');

  function show(name) {
    const from = view;
    view = name;
    if (!root) return;
    root.hidden = !view;
    root.className = view ?? '';
    document.body.classList.toggle('in-menu', !!view && view !== 'start');
    // A new panel each time, so that it comes in afresh.
    root.replaceChildren(el('div', { className: 'panel' }, ...(view ? VIEWS[view]() : [])));
    if (!name) {
      document.getElementById('view').focus({ focusVisible: false });
      return;
    }
    place();
    // Coming back from settings or controls, stand where the reader left.
    const left = name === back && { settings: 'Settings', controls: 'Controls' }[from];
    (left && root.querySelector(`[data-id="${left}"]`) || root.querySelector('.stop')).focus({ focusVisible: false });
  }

  function goBack() {
    show(back);
    back = null;
  }

  // The start menu hangs from the logo: same left edge, same right edge.
  function place() {
    const mark = view === 'start' && document.querySelector('.hf .mark')?.getBoundingClientRect();
    if (!mark?.width) return;
    root.style.setProperty('--left', `${Math.round(mark.left)}px`);
    root.style.setProperty('--top', `${Math.round(mark.bottom)}px`);
    root.style.setProperty('--wide', `${Math.round(mark.width)}px`);
  }

  const credits = () => !!document.querySelector('.cr[open]');

  addEventListener('keydown', (event) => {
    if (credits() || document.getElementById('sorry')) return;
    if (!view) {
      if (event.key === 'Escape' && riding()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) pause();
      }
      return;
    }
    // Nothing typed in the menu reaches the game.
    event.stopImmediatePropagation();
    const all = stops(), now = stopOf(document.activeElement) ?? all[0];
    const down = { ArrowDown: 1, ArrowUp: -1 }[event.key], side = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (event.key === 'Escape') {
      if (event.repeat) return;
      if (view === 'pause') {
        // Resuming with Esc keeps the steering you had.
        settings.steer = play.mode;
        save();
        go();
      } else if (back) goBack();
      else if (queued) {
        queued = false;
        say('');
      }
    } else if (down) all[(all.indexOf(now) + down + all.length) % all.length].focus({ focusVisible: true });
    else if (side) now.step?.(side);
    else if (event.key === 'Enter' && now.matches('.row')) now.step(1);
    else return;
    event.preventDefault();
  }, true);

  // The mouse and the keyboard share one highlighted line, and a click beside the menu does nothing.
  addEventListener('pointermove', (event) => {
    const stop = view && !credits() && root.contains(event.target) && stopOf(event.target);
    if (stop && stop !== document.activeElement) stop.focus({ focusVisible: false });
  }, true);
  addEventListener('mousedown', (event) => {
    if (view && !credits() && !event.target.closest?.('input')) event.preventDefault();
  }, true);
  for (const type of ['click', 'pointerdown']) {
    addEventListener(type, (event) => {
      if (view && !root.contains(event.target) && !event.target.closest?.('.who, .cr, #sorry')) event.stopImmediatePropagation();
    }, true);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game && game.flow.state !== 'title') pause();
  });

  globalThis.desktop?.onFullScreen((on) => {
    settings.fullScreen = on;
    save();
    const set = view === 'settings' && root.querySelector('[data-id="Full screen"] .switch');
    if (set && set.at !== +on) set.children[+on].click();
  });

  document.addEventListener('DOMContentLoaded', () => {
    root = el('div', { id: 'menu' });
    // The title page starts the ride on any click it hears.
    root.addEventListener('click', (event) => event.stopPropagation());
    const button = el('button', { id: 'pause', type: 'button', title: 'Pause (Esc)', onclick: (event) => { event.stopPropagation(); pause(); } });
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11"/></svg>';
    button.setAttribute('aria-label', 'Pause');
    button.addEventListener('mousedown', (event) => event.preventDefault());
    document.body.append(root, button);
    if (settings.fullScreen) desktop.setFullScreen(true);
    show('start');
    addEventListener('resize', place);
    setInterval(() => {
      place();
      load();
      button.hidden = !!view || !riding();
      // The game goes back to its title by itself when nobody has played for a long while.
      if (!view && play && !play.mode && !busy) show('start');
      // The camera can start by itself after a reload.
      if (view === 'start' && riding() && !busy) show(null);
    }, 200);
  });
})();
