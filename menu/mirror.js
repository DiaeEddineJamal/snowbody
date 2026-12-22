// The camera view and the figure in it. They stand in for the game's snow goggles and paper figure.
// __snow.figure draws the body from a set of joints, __snow.mirror makes the view, __snow.tip the small demonstrations.
(() => {
  const CREAM = '#fdfaf3', ORANGE = '#e2692c';
  // What the figure is made of: a pale shell, dark joints, an orange line, the visor and the board.
  const MADE = { shell: [226, 232, 241], joint: [44, 60, 92], accent: [226, 105, 44], visor: [22, 34, 62], board: [34, 50, 84] };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const near = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
  // One tone of a material: towards the light for k > 0, into shade for k < 0.
  const tone = (of, k) => `rgb(${MADE[of].map((c, i) => Math.round(k > 0 ? mix(c, 255, k) : mix(c, [30, 44, 84][i], -k))).join()})`;

  // A limb: two round ends, and the straight sides between them.
  function limb(path, ax, ay, bx, by, ra, rb) {
    const way = Math.atan2(by - ay, bx - ax), far = Math.hypot(bx - ax, by - ay);
    if (far <= Math.abs(ra - rb) + 1e-6) {
      const [x, y, r] = ra > rb ? [ax, ay, ra] : [bx, by, rb];
      path.moveTo(x + r, y);
      path.arc(x, y, r, 0, 7);
      return;
    }
    const open = Math.acos((ra - rb) / far);
    path.moveTo(ax + ra * Math.cos(way + open), ay + ra * Math.sin(way + open));
    path.arc(ax, ay, ra, way + open, way - open + Math.PI * 2);
    path.arc(bx, by, rb, way - open, way + open);
    path.closePath();
  }

  // The same call as the game's own drawing: joints, where the ground is, and the size of one unit.
  function figure(g, joints, x, y, size, { only = null, board = true, boardSpan = 1 } = {}) {
    const X = (p) => x + p.x * size, Y = (p) => y - p.y * size;
    const parts = []; // {z, path, fill, trim}: trim lies on another part and has no outline of its own
    const point = (a, b, k) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
    // Light falls from the upper left: a bright edge, the material, its shadow, and a little light back from the snow.
    const shade = (a, b, r, of, dim) => {
      const dx = X(b) - X(a), dy = Y(b) - Y(a), far = Math.hypot(dx, dy) || 1;
      let nx = -dy / far, ny = dx / far;
      if (nx * -0.6 + ny * -0.8 < 0) { nx = -nx; ny = -ny; }
      const k = Math.abs(nx * 0.6 + ny * 0.8), mx = (X(a) + X(b)) / 2, my = (Y(a) + Y(b)) / 2, reach = r * size;
      const fill = g.createLinearGradient(mx + nx * reach, my + ny * reach, mx - nx * reach, my - ny * reach);
      fill.addColorStop(0, tone(of, 0.6 * k - dim));
      fill.addColorStop(0.35, tone(of, -dim));
      fill.addColorStop(0.82, tone(of, -0.52 * k - dim));
      fill.addColorStop(1, tone(of, -0.36 * k - dim));
      return fill;
    };
    const shape = (z, limbs, of, dim, trim) => {
      const path = new Path2D();
      for (const [a, b, ra, rb] of limbs) limb(path, X(a), Y(a), X(b), Y(b), ra * size, rb * size);
      const [a, , r] = limbs[0], b = limbs.at(-1)[1];
      parts.push({ z, path, trim, fill: only ? null : shade(a, b, Math.max(r, limbs.at(-1)[3]), of, dim) });
    };
    const shell = (z, a, b, ra, rb, dim = 0) => shape(z, [[a, b, ra, rb]], 'shell', dim);
    const ball = (z, at, r, dim = 0) => shape(z, [[at, { ...at, y: at.y - 0.001 }, r, r]], 'joint', dim);
    // A line around a limb, from k1 to k2 of its length.
    const ring = (z, a, b, k1, k2, r1, r2, dim = 0) => {
      const p = point(a, b, k1), q = point(a, b, k2), far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / far, ny = (b.x - a.x) / far, path = new Path2D();
      for (const [c, s, r] of [[p, 1, r1], [q, 1, r2], [q, -1, r2], [p, -1, r1]]) path.lineTo(x + (c.x + nx * r * s) * size, y - (c.y + ny * r * s) * size);
      path.closePath();
      parts.push({ z, path, trim: true, fill: only ? null : shade(p, q, r1, 'accent', dim) });
    };

    const { neck, hipc, head } = joints, middle = (neck.z + hipc.z) / 2;
    if (board) {
      const [l, r] = [0, 1].map((i) => point(joints.an[i], joints.toe[i], 0.5));
      const far = Math.hypot(r.x - l.x, r.y - l.y, r.z - l.z) || 1, over = 0.5 / far * boardSpan;
      const on = (k, lift = 0) => ({ x: mix(l.x, r.x, k), y: mix(l.y, r.y, k) - 0.13 + lift, z: 0 });
      // Both ends curve up out of the snow.
      shape(-9, [[on(-over, 0.08), on(-over * 0.4), 0.03, 0.045], [on(-over * 0.4), on(1 + over * 0.4), 0.045, 0.045], [on(1 + over * 0.4), on(1 + over, 0.08), 0.045, 0.03]], 'board', 0);
      shape(-8.9, [[on(-over * 0.3, 0.012), on(1 + over * 0.3, 0.012), 0.012, 0.012]], 'accent', 0, true);
    }
    const ahead = joints.sh[0].z > joints.sh[1].z ? 0 : 1;
    for (const i of [0, 1]) {
      const front = i === ahead, z = middle + (front ? 0.4 : -0.4), dim = front ? 0 : 0.3;
      const hip = joints.hip[i], knee = joints.kn[i], foot = joints.an[i], toe = joints.toe[i], shoulder = joints.sh[i], elbow = joints.el[i], wrist = joints.wr[i];
      const heel = point(toe, foot, 1.2);
      shell(z - 0.03, { ...heel, y: heel.y - 0.02 }, { ...toe, y: toe.y + 0.01 }, 0.075, 0.055, dim);
      ball(z - 0.02, foot, 0.062, dim);
      ball(z - 0.01, hip, 0.118, dim);
      shell(z, point(hip, knee, 0.07), point(hip, knee, 0.9), 0.142, 0.095, dim);
      ball(z + 0.005, knee, 0.088, dim);
      shape(z + 0.01, [[point(knee, foot, 0.1), point(knee, foot, 0.34), 0.092, 0.104], [point(knee, foot, 0.34), point(knee, foot, 0.92), 0.104, 0.058]], 'shell', dim);
      ball(z + 0.19, shoulder, 0.105, dim);
      shell(z + 0.2, point(shoulder, elbow, 0.06), point(shoulder, elbow, 0.88), 0.118, 0.074, dim);
      ball(z + 0.205, elbow, 0.066, dim);
      shell(z + 0.21, point(elbow, wrist, 0.12), point(elbow, wrist, 0.84), 0.078, 0.052, dim);
      ring(z + 0.215, elbow, wrist, 0.62, 0.7, 0.063, 0.06, dim);
      const far = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) || 1, reach = 0.1 / far;
      shell(z + 0.22, point(elbow, wrist, 0.95), { x: wrist.x + (wrist.x - elbow.x) * reach, y: wrist.y + (wrist.y - elbow.y) * reach, z: wrist.z }, 0.05, 0.04, dim);
    }
    // Chest and hips, with the waist dark between them.
    const top = { x: neck.x, y: neck.y - 0.2, z: middle }, waist = point(top, hipc, 0.62);
    shape(middle - 0.02, [[point(top, hipc, 0.35), point(top, hipc, 0.95), 0.15, 0.14]], 'joint', 0);
    shape(middle - 0.01, [[joints.hip[0], joints.hip[1], 0.125, 0.125], [point(top, hipc, 0.86), hipc, 0.15, 0.135]], 'shell', 0.08);
    const chest = new Path2D();
    limb(chest, X(joints.sh[0]), Y(joints.sh[0]) + 0.03 * size, X(joints.sh[1]), Y(joints.sh[1]) + 0.03 * size, 0.115 * size, 0.115 * size);
    limb(chest, X(top), Y(top), X(waist), Y(waist), 0.215 * size, 0.15 * size);
    parts.push({ z: middle, path: chest, fill: only ? null : shade(top, waist, 0.3, 'shell', 0) });
    ring(middle + 0.01, top, waist, 0.42, 0.52, 0.19, 0.183);

    // The head, in its own frame: up is the line from the neck.
    const ux = head.x - neck.x, uy = head.y - neck.y, tall = Math.hypot(ux, uy) || 1, bx = ux / tall, by = uy / tall, z = middle + 0.3, turn = joints.face.x;
    const big = size * 1.18, frame = new DOMMatrix([by * big, bx * big, -bx * big, by * big, X(head) - bx * size * 0.05, Y(head) + by * size * 0.05]);
    const local = (at, of, k1, k2, build, trim) => {
      const flat = new Path2D(), path = new Path2D();
      build(flat);
      path.addPath(flat, frame);
      let fill = null;
      if (!only) {
        fill = g.createLinearGradient(X(head) - 0.13 * size, Y(head) - 0.2 * size, X(head) + 0.14 * size, Y(head) + 0.16 * size);
        fill.addColorStop(0, tone(of, k1));
        fill.addColorStop(0.45, tone(of, (k1 + k2) / 2));
        fill.addColorStop(1, tone(of, k2));
      }
      parts.push({ z: at, path, fill, trim });
    };
    shape(z - 0.02, [[{ ...neck, y: neck.y - 0.06 }, point(neck, head, 0.7), 0.085, 0.075]], 'joint', 0);
    shell(middle + 0.02, { ...top, y: top.y + 0.1 }, point(neck, head, 0.18), 0.15, 0.082, 0.04);
    // A smooth skull, narrower at the chin, which leans the way you look.
    local(z, 'shell', 0.6, -0.5, (p) => {
      p.moveTo(-0.17, -0.06);
      p.bezierCurveTo(-0.18, -0.3, 0.18, -0.3, 0.17, -0.06);
      p.bezierCurveTo(0.17, 0.08, 0.09 + turn * 0.03, 0.19, turn * 0.05, 0.19);
      p.bezierCurveTo(-0.09 + turn * 0.03, 0.19, -0.17, 0.08, -0.17, -0.06);
      p.closePath();
    });
    if (joints.face.z > 0.1 || Math.abs(turn) > 0.4) {
      const eyes = turn * 0.075, half = 0.145 - Math.abs(turn) * 0.045;
      local(z + 0.02, 'visor', 0.3, 0, (p) => p.roundRect(eyes - half, -0.095, half * 2, 0.115, 0.05), true);
      local(z + 0.021, 'accent', 0.25, 0, (p) => p.roundRect(eyes - half * 0.72, -0.07, half * 0.62, 0.022, 0.011), true);
    }

    parts.sort((a, b) => a.z - b.z);
    if (only) {
      const all = new Path2D();
      for (const part of parts) if (!part.trim) all.addPath(part.path);
      g.fillStyle = only;
      g.fill(all);
      return;
    }
    // A thin dark edge lifts the figure off a busy room.
    g.lineJoin = 'round';
    g.lineWidth = Math.max(1.5, size * 0.03);
    g.strokeStyle = '#0b1529a6';
    for (const part of parts) if (!part.trim) g.stroke(part.path);
    for (const part of parts) {
      g.fillStyle = part.fill;
      g.fill(part.path);
    }
  }

  // Where the body is now, not where the camera last saw it: each point keeps moving the way it was going.
  function follow() {
    const n = 33 * 3, seen = new Float64Array(n), speed = new Float64Array(n), shown = new Float64Array(n);
    let frames = -1, took = 0, fresh = true;
    return (body, dt) => {
      const points = body.pose?.p;
      if (!points || !body.seen) {
        fresh = true;
        return null;
      }
      if (body.frames !== frames) {
        const gap = body.took - took, jump = fresh || !(gap > 0) || gap > 0.25;
        points.forEach((point, i) => {
          for (let k = 0; k < 3; k++) {
            const at = i * 3 + k;
            speed[at] = jump ? 0 : mix(speed[at], (point[k] - seen[at]) / gap, 0.55);
            seen[at] = point[k];
          }
        });
        frames = body.frames;
        took = body.took;
      }
      // The picture itself reaches the screen about a frame late, so the figure aims for that moment.
      const ahead = clamp(performance.now() / 1000 - took - 0.03, 0, 0.12);
      for (let at = 0; at < n; at++) {
        const goal = seen[at] + speed[at] * ahead * (points[(at / 3) | 0][3] > 0.5 ? 0.85 : 0);
        shown[at] = fresh ? goal : near(shown[at], goal, at % 3 === 2 ? 14 : 60, dt);
      }
      fresh = false;
      return points.map((point, i) => [shown[i * 3], shown[i * 3 + 1], shown[i * 3 + 2], point[3]]);
    };
  }

  // The view: the camera picture as in a mirror, with the figure over you. joints() and stand() are the game's own.
  function mirror(joints, stand) {
    const el = document.createElement('canvas'), g = el.getContext('2d'), track = follow();
    el.className = 'lens';
    let wide = 0, last = 0, aspect = 4 / 3, zoom = 0, centre = 0, lean = 0, glow = 0, there = 0, ghost = 0, ring = 0, stop = 0;
    new ResizeObserver(([entry]) => { wide = entry.contentRect.width; }).observe(el);

    function draw(_dt, body, { full, ghost: wait, ring: done = 0 }) {
      const now = performance.now() / 1000, dt = clamp(now - last, 0.001, 0.1), video = body.video, moves = body.moves;
      const jump = now - last > 0.4;
      last = now;
      const shape = video.videoWidth ? video.videoWidth / video.videoHeight : 4 / 3;
      // The whole picture while you find your place; a close, upright one in the corner while you ride.
      aspect = jump ? (full ? shape : 0.86) : near(aspect, full ? shape : 0.86, 12, dt);
      const W = Math.round(clamp((wide || 300) * devicePixelRatio, 160, 1280)), H = Math.round(W / aspect);
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
      const unit = Math.sqrt(W * H) / 100, round = unit * (full ? 3.2 : 6);
      el.style.borderRadius = `${round / W * 100}% / ${round / H * 100}%`;

      const pose = track(body, dt), size = body.reader.dbg.S || 0.2;
      there = near(there, pose ? 1 : 0, 10, dt);
      ghost = near(ghost, wait ? 1 : 0, 6, dt);
      ring = near(ring, done, 10, dt);
      stop = near(stop, moves.stop > 0.4 ? 1 : 0, 10, dt);
      glow = moves.pop > 0.9 ? 1 : near(glow, 0, 5, dt);
      lean = near(lean, clamp(moves.lean, -1, 1), 20, dt);

      // How much of the picture's height is in view, and what is in the middle.
      const height = full ? 1 : pose ? clamp(size * 5, 0.45, 1) : zoom || 1;
      zoom = zoom && !jump ? near(zoom, height, 3, dt) : height;
      const middle = pose && !full ? (1 - (pose[23][0] + pose[24][0]) / 2) * shape : shape / 2;
      centre = centre && !jump ? near(centre, middle, 4, dt) : middle;
      const scale = Math.max(H / zoom, W / shape), across = W / scale / 2, down = H / scale;
      const cx = clamp(centre, across, Math.max(across, shape - across));
      const floor = pose && !full ? clamp((pose[27][1] + pose[28][1]) / 2 + 0.08, down, 1) : (1 + down) / 2;
      const px = (v) => W / 2 + (v - cx) * scale, py = (v) => (v - (floor - down)) * scale;

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = '#18243f';
      g.fillRect(0, 0, W, H);
      if (video.videoWidth) {
        g.save();
        g.translate(px(shape), py(0));
        g.scale(-1, 1);
        g.drawImage(video, 0, 0, shape * scale, scale);
        g.restore();
        // Quieten the room, so that the figure stands out.
        g.fillStyle = '#14233f73';
        g.fillRect(0, 0, W, H);
      }
      const foot = g.createLinearGradient(0, H * 0.6, 0, H);
      foot.addColorStop(0, '#0d183000');
      foot.addColorStop(1, '#0d1830a6');
      g.fillStyle = foot;
      g.fillRect(0, 0, W, H);

      // Where to stand, until you do.
      const place = ghost * (1 - there);
      if (place > 0.01) {
        g.globalAlpha = place * (0.3 + 0.08 * Math.sin(now * 2.4));
        figure(g, stand(0, body.aside > 0.5 ? body.foot : 1), W / 2, H * 0.93, H * 0.235, { only: CREAM, board: false });
        g.globalAlpha = 1;
      }
      if (pose) {
        g.globalAlpha = there;
        figure(g, joints(pose, shape, size), px(0), py(0), size * scale, { boardSpan: 0.6 });
        g.globalAlpha = 1;
      }

      // How far you lean, along the lower edge.
      if (!full) {
        const y = H - unit * 7, half = W / 2 - unit * 13;
        g.lineCap = 'round';
        g.lineWidth = unit * 1.6;
        const line = (from, to, color) => { g.beginPath(); g.moveTo(from, y); g.lineTo(to, y); g.strokeStyle = color; g.stroke(); };
        line(W / 2 - half, W / 2 + half, '#fdfaf347');
        if (Math.abs(lean) > 0.02) line(W / 2, W / 2 + half * lean, ORANGE);
        g.beginPath();
        g.arc(W / 2 + half * lean, y, unit * 2.4, 0, 7);
        g.fillStyle = CREAM;
        g.fill();
      }

      // The edge: a hairline, then progress, a stop or a jump on top of it.
      const thick = unit * (full ? 0.9 : 1.8);
      const edge = (inset, color, width, alpha = 1) => {
        if (alpha < 0.02) return;
        g.globalAlpha = alpha;
        g.beginPath();
        g.roundRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(1, round - inset));
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
        g.globalAlpha = 1;
      };
      edge(0.75 * devicePixelRatio, '#fdfaf359', 1.5 * devicePixelRatio);
      if (ring < 0.01) edge(thick / 2, ORANGE, thick, stop);
      edge(thick / 2, CREAM, thick, glow);
      if (ring > 0.005) {
        // From the middle of the top edge, once around.
        const i = thick / 2, r = round - i, length = 2 * (W + H - thick * 2) - 8 * r + 2 * Math.PI * r;
        g.beginPath();
        g.moveTo(W / 2, i);
        g.arcTo(W - i, i, W - i, H - i, r);
        g.arcTo(W - i, H - i, i, H - i, r);
        g.arcTo(i, H - i, i, i, r);
        g.arcTo(i, i, W - i, i, r);
        g.closePath();
        g.setLineDash([length * Math.min(1, ring), length * 2]);
        g.strokeStyle = ORANGE;
        g.lineWidth = thick;
        g.lineCap = 'round';
        g.stroke();
        g.setLineDash([]);
      }
    }
    return { el, draw };
  }

  // The small demonstrations of a move, 420 by 420.
  function tip(g, joints) {
    g.clearRect(0, 0, 420, 420);
    g.save();
    g.beginPath();
    g.roundRect(24, 24, 372, 372, 56);
    g.clip();
    const sky = g.createLinearGradient(0, 24, 0, 396);
    sky.addColorStop(0, '#1b2d50');
    sky.addColorStop(1, '#3c5682');
    g.fillStyle = sky;
    g.fillRect(0, 0, 420, 420);
    g.fillStyle = '#e8eef7';
    g.beginPath();
    g.moveTo(0, 326);
    g.bezierCurveTo(126, 312, 252, 340, 420, 322);
    g.lineTo(420, 420);
    g.lineTo(0, 420);
    g.fill();
    g.restore();
    figure(g, joints, 210, 346, 84);
    g.beginPath();
    g.roundRect(25.5, 25.5, 369, 369, 54.5);
    g.strokeStyle = '#fdfaf359';
    g.lineWidth = 3;
    g.stroke();
  }

  Object.assign(globalThis.__snow, { figure, mirror, tip });
})();
