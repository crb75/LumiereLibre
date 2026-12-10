// La montre : un grand cadran rond sert de tapis de jeu. Ses trois aiguilles, à un tiers de tour
// l'une de l'autre, en font le tour en LAP secondes : il faut les enjamber quand elles passent,
// sinon on perd une vie. Toutes accélèrent ensemble à chaque tour de l'aiguille des heures.
// (Une aiguille peut aussi n'arriver qu'après quelques tours : voir `at` ci-dessous.)
// Seuls les pieds posés comptent (voir motion.limbs et motion._plant) : on peut enjamber une aiguille.
(function () {
  const FLP = window.FLP;
  const LIVES = 3, PAUSE = 8, COUNT = 3, INVULN = 2;
  const LAP = 15; // secondes pour un tour de cadran au départ
  const GHOST = 0.15; // une nouvelle aiguille reste en pointillés, sans danger, pendant cette fraction de tour
  const FASTER = 1.2, KMAX = 2.5; // à chaque tour de l'aiguille des heures, tout va 20 % plus vite, jusqu'à KMAX
  // at : tour de l'aiguille des heures au début duquel elle arrive (0 = dès le départ) ; offset : décalage (en tours) par rapport à l'aiguille des heures ;
  // ratio : vitesse par rapport à elle ; len, wid : longueur et demi-largeur, en rayons du cadran
  const HANDS = [
    { name: 'heures', at: 0, offset: 0, ratio: 1, len: 0.9, wid: 0.045, color: '#1c2b4a' },
    { name: 'minutes', at: 0, offset: 1 / 3, ratio: 1, len: 0.95, wid: 0.03, color: '#1c2b4a' },
    { name: 'secondes', at: 0, offset: 2 / 3, ratio: 1, len: 0.98, wid: 0.014, color: '#e03131' },
  ];

  FLP.register({
    id: 'montre',
    name: 'La montre',
    desc: 'Enjambez les trois aiguilles de la montre géante. Elles tournent de plus en plus vite !',
    icon: '⌚',
    colors: ['#f1e6c8', '#1c2b4a'],
    surfaces: ['sol'],
    limbs: true, // seuls les pieds comptent
    create(w, h) {
      const S = Math.min(w, h);
      const cx = w / 2, cy = h / 2, R = S * 0.47;
      const HIT_MIN = S * 0.02; // demi-largeur de choc minimale : l'aiguille des secondes est très fine
      let phase = 'wait', count = COUNT, t = 0, turn = 0, lives = LIVES, best = 0, last = 0;
      let inv = 0, pause = 0, time = 0, away = 0, tick = 0;
      const pts = []; // cellules "pied posé" de l'image courante : x, y
      let judging = true, faster = 0;

      const K = () => Math.min(KMAX, FASTER ** Math.floor(turn)); // turn : tours faits par l'aiguille des heures
      const angle = (hd) => (turn * hd.ratio + hd.offset) * FLP.TAU; // 0 = midi, sens des aiguilles
      const present = (hd) => turn >= hd.at;
      const solid = (hd) => turn >= hd.at + (hd.at ? GHOST : 0);

      function reset() {
        phase = 'wait';
        count = COUNT;
        t = turn = 0;
        lives = LIVES;
        inv = 0;
      }

      // distance d'un point à une aiguille (segment du centre à la pointe)
      function distTo(hd, x, y) {
        const a = angle(hd), dx = Math.sin(a), dy = -Math.cos(a);
        const px = x - cx, py = y - cy;
        const along = FLP.clamp(px * dx + py * dy, 0, hd.len * R);
        return Math.hypot(px - dx * along, py - dy * along);
      }

      // Relève les pieds posés sur le cadran. Renvoie l'aiguille touchée, ou null.
      function scan(motion) {
        const feet = motion.computeFeet(), g = motion.grid, gw = motion.gw, gh = motion.gh;
        pts.length = 0;
        for (let y = 0; y < gh; y++)
          for (let x = 0; x < gw; x++) {
            const i = y * gw + x;
            if (g[i] < 0.5 || !feet[i]) continue;
            const X = ((x + 0.5) / gw) * w, Y = ((y + 0.5) / gh) * h;
            if (Math.hypot(X - cx, Y - cy) < R) pts.push(X, Y);
          }
        // Sans reconnaissance de pose, on ne voit que ce qui bouge : impossible de savoir si un pied
        // est resté posé sous l'aiguille. On ne retire alors aucune vie (un message le signale).
        judging = !!motion.limbPose;
        if (phase !== 'run' || inv > 0 || !judging) return null;
        for (const hd of HANDS) {
          if (!solid(hd)) continue;
          const half = Math.max(hd.wid * R, HIT_MIN);
          let on = 0;
          for (let k = 0; k < pts.length; k += 2) if (distTo(hd, pts[k], pts[k + 1]) < half) on++;
          if (on >= 2) return hd;
        }
        return null;
      }

      function drawHand(ctx, hd) {
        const ghost = !solid(hd);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle(hd));
        const hw = Math.max(hd.wid * R, S * 0.006), len = hd.len * R;
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-hw * 0.75, -len * 0.82);
        ctx.lineTo(0, -len);
        ctx.lineTo(hw * 0.75, -len * 0.82);
        ctx.lineTo(hw, 0);
        ctx.closePath();
        if (ghost) {
          // pas encore dangereuse : simple contour, qui pulse lentement
          ctx.strokeStyle = hd.color;
          ctx.globalAlpha = 0.45 + 0.3 * Math.sin(time * 4);
          ctx.lineWidth = Math.max(2, S * 0.005);
          ctx.setLineDash([S * 0.02, S * 0.015]);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = inv > 0 && Math.floor(time * 6) % 2 ? '#868e96' : hd.color;
          ctx.fill();
        }
        ctx.restore();
      }

      reset();

      return {
        update(dt, motion) {
          time += dt;
          if (inv > 0) inv -= dt;
          if (phase === 'over') {
            pause -= dt;
            if (pause <= 0) reset();
            return;
          }
          const hit = scan(motion);
          away = pts.length ? 0 : away + dt;

          if (phase === 'wait') {
            if (pts.length >= 2) phase = 'count';
            return;
          }
          if (phase === 'count') {
            const before = Math.ceil(count);
            count -= dt;
            if (Math.ceil(count) < before && count > 0) FLP.sound.play(440, 0.1, 'square', 0.08);
            if (count <= 0) {
              phase = 'run';
              FLP.sound.play(880, 0.2, 'square', 0.1);
            }
            return;
          }
          // plus personne sur le cadran : le temps s'arrête, puis la partie est abandonnée
          if (away > 3) {
            if (away > 15) reset();
            return;
          }
          const lap = Math.floor(turn);
          t += dt;
          turn += (dt * K()) / LAP;
          // nouveau tour de l'aiguille des heures : une aiguille de plus s'il en reste, et tout accélère
          if (Math.floor(turn) > lap) {
            faster = 2;
            FLP.sound.play(520, 0.3, 'triangle', 0.15, 1.5);
          }
          if (faster > 0) faster -= dt;
          if ((tick += dt * K()) >= 1) {
            tick = 0;
            FLP.sound.play(1500, 0.02, 'square', 0.03);
          }
          if (hit) {
            lives--;
            inv = INVULN;
            FLP.sound.play(160, 0.3, 'sawtooth', 0.2, 0.5);
            if (lives <= 0) {
              last = t;
              best = Math.max(best, t);
              phase = 'over';
              pause = PAUSE;
            }
          }
        },
        draw(ctx) {
          ctx.fillStyle = '#0b1026';
          ctx.fillRect(0, 0, w, h);
          // boîtier, couronne et cadran
          ctx.fillStyle = '#adb5bd';
          ctx.fillRect(cx + R * 1.0, cy - R * 0.07, R * 0.1, R * 0.14);
          ctx.beginPath();
          ctx.arc(cx, cy, R * 1.04, 0, FLP.TAU);
          ctx.fill();
          ctx.fillStyle = '#f1e6c8';
          ctx.beginPath();
          ctx.arc(cx, cy, R, 0, FLP.TAU);
          ctx.fill();
          ctx.strokeStyle = '#1c2b4a';
          ctx.lineCap = 'butt';
          for (let i = 0; i < 60; i++) {
            const a = (i / 60) * FLP.TAU, big = i % 5 === 0;
            ctx.lineWidth = big ? R * 0.022 : R * 0.008;
            ctx.beginPath();
            ctx.moveTo(cx + Math.sin(a) * R * 0.97, cy - Math.cos(a) * R * 0.97);
            ctx.lineTo(cx + Math.sin(a) * R * (big ? 0.88 : 0.93), cy - Math.cos(a) * R * (big ? 0.88 : 0.93));
            ctx.stroke();
          }
          ctx.fillStyle = '#1c2b4a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(R * 0.15)}px system-ui, sans-serif`;
          for (const n of [12, 3, 6, 9]) {
            const a = (n / 12) * FLP.TAU;
            ctx.fillText(String(n), cx + Math.sin(a) * R * 0.75, cy - Math.cos(a) * R * 0.75);
          }
          // guichet : temps tenu, et vies
          const gx = cx, gy = cy + R * 0.38, gw2 = R * 0.42, gh2 = R * 0.17;
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = '#1c2b4a';
          ctx.lineWidth = R * 0.012;
          ctx.beginPath();
          ctx.rect(gx - gw2 / 2, gy - gh2 / 2, gw2, gh2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1c2b4a';
          ctx.font = `800 ${Math.round(R * 0.12)}px system-ui, sans-serif`;
          ctx.fillText(`${Math.floor(phase === 'over' ? last : t)} s`, gx, gy);
          ctx.font = `800 ${Math.round(R * 0.13)}px system-ui, sans-serif`;
          for (let i = 0; i < LIVES; i++) {
            ctx.fillStyle = i < lives ? '#e03131' : 'rgba(28,43,74,0.2)';
            ctx.fillText('♥', cx + (i - 1) * R * 0.15, cy - R * 0.4);
          }

          for (const hd of HANDS) if (present(hd)) drawHand(ctx, hd);
          ctx.fillStyle = '#1c2b4a';
          ctx.beginPath();
          ctx.arc(cx, cy, R * 0.06, 0, FLP.TAU);
          ctx.fill();
          ctx.fillStyle = '#e03131';
          ctx.beginPath();
          ctx.arc(cx, cy, R * 0.025, 0, FLP.TAU);
          ctx.fill();

          // messages
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          ctx.fillStyle = '#fff';
          const say = (text, y, size) => {
            ctx.font = `800 ${Math.round(S * size)}px system-ui, sans-serif`;
            ctx.lineWidth = S * size * 0.18;
            ctx.strokeText(text, cx, y);
            ctx.fillText(text, cx, y);
          };
          if (phase === 'over') {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#fff';
            say(`${Math.floor(last)} s`, h * 0.42, 0.16);
            say(`Record : ${Math.floor(best)} s  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, h * 0.6, 0.042);
          } else if (phase === 'wait') say('Montez sur la montre', cy - R * 0.18, 0.06);
          else if (phase === 'count') say(String(Math.max(1, Math.ceil(count))), cy - R * 0.15, 0.2);
          else if (away > 3) say('Revenez sur la montre', cy - R * 0.18, 0.06);
          else {
            const next = HANDS.find((hd) => present(hd) && !solid(hd));
            if (next) say(`Aiguille des ${next.name} !`, cy - R * 0.18, 0.055);
            else if (faster > 0 && K() < KMAX) say('Plus vite !', cy - R * 0.18, 0.055);
            if (!judging) say('Sans reconnaissance de pose, les chocs ne sont pas comptés', h - S * 0.05, 0.032);
          }
        },
      };
    },
  });
})();
