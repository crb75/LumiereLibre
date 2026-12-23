// Les rennes égarés : la veille de Noël, les rennes se sont échappés dans la neige. Ils fuient les pieds :
// on ne les touche pas, on les pousse devant soi, jusqu'à la barrière de l'étable, avant minuit. Jeu
// coopératif. Il suffit de savoir à peu près où sont les pieds, posés ou non : le jeu convient à un suivi
// lent ou un peu décalé (joueurs coupés par le cadre).
(function () {
  const FLP = window.FLP;
  const OVER_TIME = 8, WIN_TIME = 3.5, BONUS = 4;

  FLP.register({
    id: 'rennes',
    name: 'Les rennes égarés',
    desc: "Rabattez les rennes vers l'étable avant minuit : ils fuient vos pieds.",
    icon: '🦌',
    colors: ['#8a5a2b', '#14233a'],
    surfaces: ['sol'],
    limbs: true, // seuls les pieds comptent
    create(w, h) {
      const S = Math.min(w, h), TOP = S * 0.13, R = S * 0.05;
      const FX = w - Math.max(S * 0.22, w * 0.14); // la clôture : à sa droite, l'étable
      const FH = h - TOP; // hauteur du pré
      const FLEE = S * 0.21, RUN = S * 0.3, WALK = S * 0.05, WM = S * 0.11;
      // Sans la reconnaissance de pose, la caméra prend pour un mouvement ce qui change sur l'image : on
      // n'écoute rien juste après un changement de décor (BLIND), et ce qui est vu sur un renne ou là
      // où il vient de passer est ignoré (voir FLP.trace), sans quoi il se ferait peur tout seul. Le joueur
      // qui le suit marche justement là : les rennes le sentent alors de plus loin.
      const BLIND = 0.4 + FLP.settings.persist;
      const SPAN = 0.15 + FLP.settings.persist;

      const bg = document.createElement('canvas');
      bg.width = w;
      bg.height = h;
      const hud = document.createElement('canvas');
      hud.width = w;
      hud.height = Math.ceil(TOP);
      let hudKey = '';
      // le lutin : une image faite une fois, puis recopiée (dessiner un émoji à chaque image est lent)
      const elfPic = document.createElement('canvas');
      elfPic.width = elfPic.height = Math.round(R * 3);
      {
        const k = elfPic.getContext('2d');
        k.textAlign = 'center';
        k.textBaseline = 'middle';
        k.font = `${Math.round(R * 2.3)}px system-ui, sans-serif`;
        k.fillText('🧝', R * 1.5, R * 1.6);
      }

      const D = [], T = [], P = [], F = [], tune = []; // rennes, sapins, flocons soulevés, pieds vus, notes à jouer
      let level = 1, score = 0, best = 0, time = 0, left = 0, total = 0, home = 0;
      let phase = 'wait', timer = 0, blind = 0, quiet = 0, pose = false, note = null, elf = null, elfIn = 0;
      let gy0 = 0, gy1 = 0; // la barrière : ouverture de la clôture

      const herd = () => Math.min(8, 2 + level);
      const pace = () => Math.min(1.4, 1 + 0.06 * (level - 1)); // les rennes sont de plus en plus vifs
      const slot = (i) => [FX + (w - FX) * 0.56, TOP + (FH * (i + 0.5)) / herd()];

      function paint() {
        const b = bg.getContext('2d');
        // la neige, d'un bleu assez sombre : une image trop claire gêne la caméra
        const gr = b.createLinearGradient(0, TOP, 0, h);
        gr.addColorStop(0, '#1b2f4c');
        gr.addColorStop(1, '#15263f');
        b.fillStyle = gr;
        b.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) {
          b.fillStyle = `rgba(210,228,255,${FLP.rand(0.05, 0.22)})`;
          const r = FLP.rand(1, S * 0.006);
          b.fillRect(FLP.rand(FX), TOP + FLP.rand(FH), r, r);
        }
        for (let i = 0; i < 26; i++) {
          // des creux et des congères, à peine marqués
          b.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '5,12,30'},0.05)`;
          b.beginPath();
          b.ellipse(FLP.rand(FX), TOP + FLP.rand(FH), S * FLP.rand(0.06, 0.16), S * FLP.rand(0.02, 0.05), 0, 0, FLP.TAU);
          b.fill();
        }
        // la lumière de l'étable se répand sur la neige par la barrière
        const gm = (gy0 + gy1) / 2, glow = b.createRadialGradient(FX, gm, 0, FX, gm, (gy1 - gy0) * 0.9);
        glow.addColorStop(0, 'rgba(255,214,120,0.34)');
        glow.addColorStop(1, 'rgba(255,214,120,0)');
        b.fillStyle = glow;
        b.fillRect(FX - (gy1 - gy0), TOP, gy1 - gy0, FH);
        // l'étable : un plancher, de la paille, un box par renne
        b.fillStyle = '#35220f';
        b.fillRect(FX, TOP, w - FX, FH);
        b.strokeStyle = 'rgba(0,0,0,0.3)';
        b.lineWidth = Math.max(1, S * 0.003);
        for (let x = FX + S * 0.045; x < w; x += S * 0.045) {
          b.beginPath();
          b.moveTo(x, TOP);
          b.lineTo(x, h);
          b.stroke();
        }
        for (let i = 0; i < herd(); i++) {
          const [sx, sy] = slot(i), bw = (w - FX) * 0.7, bh = Math.min(R * 2.3, (FH / herd()) * 0.86);
          b.fillStyle = 'rgba(226,186,96,0.16)';
          b.fillRect(sx - bw / 2, sy - bh / 2, bw, bh);
          b.strokeStyle = 'rgba(226,186,96,0.45)';
          b.strokeRect(sx - bw / 2, sy - bh / 2, bw, bh);
        }
        // la clôture, de part et d'autre de la barrière ouverte
        const pw = S * 0.022;
        b.fillStyle = '#6b4423';
        b.fillRect(FX - pw * 0.3, TOP, pw * 0.6, gy0 - TOP);
        b.fillRect(FX - pw * 0.3, gy1, pw * 0.6, h - gy1);
        for (let y = TOP + S * 0.03; y < h; y += S * 0.075) {
          if (y > gy0 - S * 0.03 && y < gy1 + S * 0.03) continue;
          b.fillStyle = '#8a5a2b';
          b.fillRect(FX - pw / 2, y - pw / 2, pw, pw);
          b.fillStyle = 'rgba(235,242,250,0.85)';
          b.fillRect(FX - pw / 2, y - pw / 2, pw, pw * 0.3);
        }
        for (const y of [gy0, gy1]) {
          // les deux poteaux de la barrière, chacun avec sa lanterne
          b.fillStyle = '#a06a35';
          b.fillRect(FX - pw, y - pw, pw * 2, pw * 2);
          b.fillStyle = '#ffd866';
          b.beginPath();
          b.arc(FX, y, pw * 0.6, 0, FLP.TAU);
          b.fill();
        }
        // les sapins
        for (const t of T) {
          b.fillStyle = 'rgba(0,0,0,0.25)';
          b.beginPath();
          b.ellipse(t.x, t.y + t.r * 0.5, t.r * 1.1, t.r * 0.5, 0, 0, FLP.TAU);
          b.fill();
          for (let k = 0; k < 3; k++) {
            const tw = t.r * (1.15 - k * 0.28), ty = t.y + t.r * (0.55 - k * 0.6);
            b.fillStyle = ['#1c5a36', '#22693f', '#2a7a4a'][k];
            b.beginPath();
            b.moveTo(t.x - tw, ty);
            b.lineTo(t.x, ty - t.r * 0.95);
            b.lineTo(t.x + tw, ty);
            b.closePath();
            b.fill();
            b.fillStyle = 'rgba(235,242,250,0.8)';
            b.beginPath();
            b.moveTo(t.x - tw * 0.35, ty - t.r * 0.62);
            b.lineTo(t.x, ty - t.r * 0.95);
            b.lineTo(t.x + tw * 0.35, ty - t.r * 0.62);
            b.closePath();
            b.fill();
          }
        }
        blind = BLIND;
      }

      // Prépare un niveau : la barrière (de plus en plus étroite), les sapins (à partir du niveau 3) et
      // les rennes, éparpillés dans le pré.
      function build() {
        const n = herd(), gate = FH * Math.max(0.26, 0.44 - 0.03 * (level - 1));
        gy0 = TOP + (FH - gate) / 2;
        gy1 = gy0 + gate;
        T.length = D.length = P.length = 0;
        const trees = level < 3 ? 0 : Math.min(4, level - 1);
        for (let i = 0, tries = 0; i < trees && tries < 200; tries++) {
          const t = { x: FLP.rand(S * 0.2, FX - S * 0.32), y: TOP + FLP.rand(S * 0.16, FH - S * 0.14), r: S * 0.065 };
          if (T.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < S * 0.3)) continue;
          T.push(t);
          i++;
        }
        for (let i = 0, tries = 0; i < n; tries++) {
          const x = FLP.rand(R * 2, FX - S * 0.3), y = TOP + FLP.rand(R * 2, FH - R * 2);
          if (tries < 300 && (D.some((o) => Math.hypot(o.x - x, o.y - y) < R * 4) || T.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + R * 2))) continue;
          D.push({
            x, y, vx: 0, vy: 0, face: Math.random() < 0.5 ? 1 : -1, red: i === 0, // le premier a le nez rouge : plus craintif
            home: false, slot: -1, walking: false, timer: FLP.rand(1, 4), dir: 0, stuck: 0, bolt: 0,
            step: FLP.rand(FLP.TAU), gait: 0, head: 1, trace: FLP.trace(SPAN),
          });
          i++;
        }
        total = 20 + 8 * n;
        left = total;
        home = 0;
        elf = null;
        elfIn = FLP.rand(10, 16);
        paint();
      }

      function reset() {
        level = 1;
        score = 0;
        phase = 'wait';
        note = null;
        build();
      }

      function puff(x, y, n) {
        for (let i = 0; i < n; i++) P.push({ x: x + FLP.rand(-R, R) * 0.5, y: y + R * 0.9, vx: FLP.rand(-1, 1) * S * 0.05, vy: -FLP.rand(S * 0.02, S * 0.08), life: 1 });
      }

      // Un renne rentré : il va à son box, l'horloge recule un peu.
      function enter(d) {
        d.home = true;
        d.slot = home++;
        d.bolt = 0;
        score++;
        left = Math.min(total, left + BONUS);
        FLP.sound.play(1319, 0.22, 'triangle', 0.15, 1);
        tune.push([0.11, 1568]);
        if (home === D.length) {
          phase = 'win';
          timer = WIN_TIME;
          elf = null;
          note = null;
          [523, 659, 784, 1047, 784, 1047, 1319].forEach((fq, i) => tune.push([0.3 + i * 0.15, fq]));
        }
      }

      function moveDeer(d, dt) {
        if (d.home) {
          // dans l'étable : il rejoint son box et n'en bouge plus
          const [sx, sy] = slot(d.slot), dx = sx - d.x, dy = sy - d.y, dist = Math.hypot(dx, dy), sp = Math.min(WALK * 2.5, dist * 4);
          d.vx = dist > 1 ? (dx / dist) * sp : 0;
          d.vy = dist > 1 ? (dy / dist) * sp : 0;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (dist < R * 0.3) d.face = -1;
          return dist > R * 0.3 ? 0 : 1;
        }
        const reach = FLEE * (d.red ? 1.4 : 1) * (pose ? 1 : 1.4), top = (d.red ? 1.3 : 1) * RUN * pace();
        let fx = 0, fy = 0, fear = 0, tvx = 0, tvy = 0, speed = 0;
        for (let i = 0; i < F.length; i += 2) {
          const dx = d.x - F[i], dy = d.y - F[i + 1], dist = Math.hypot(dx, dy);
          if (dist >= reach) continue;
          const k = 1 - dist / reach;
          fx += (dx / (dist + 1)) * k;
          fy += (dy / (dist + 1)) * k;
          if (k > fear) fear = k;
        }
        if (d.bolt > 0) {
          // acculé, il a filé entre les jambes : il n'écoute plus rien un instant
          d.bolt -= dt;
          speed = top * 1.6;
          tvx = Math.cos(d.dir) * speed;
          tvy = Math.sin(d.dir) * speed;
        } else if (fear > 0) {
          const n = Math.hypot(fx, fy) || 1;
          fx = (fx / n) * fear;
          fy = (fy / n) * fear;
          const pushed = fx > 0;
          // les bords du pré et la clôture le repoussent : il longe plutôt que de s'y coincer
          if (d.x < WM) fx += 0.8 * (1 - d.x / WM);
          if (d.y - TOP < WM) fy += 0.8 * (1 - (d.y - TOP) / WM);
          if (h - d.y < WM) fy -= 0.8 * (1 - (h - d.y) / WM);
          const gated = d.y > gy0 - S * 0.07 && d.y < gy1 + S * 0.07;
          if (!gated && FX - d.x < WM) fx -= 0.5 * (1 - (FX - d.x) / WM);
          // poussé vers la barrière, il la trouve tout seul
          if (gated && pushed && d.x > FX - S * 0.3) {
            const tx = FX + R - d.x, ty = FLP.clamp(d.y, gy0 + R, gy1 - R) - d.y, tn = Math.hypot(tx, ty) || 1;
            fx += (tx / tn) * 0.7;
            fy += (ty / tn) * 0.7;
          }
          // les rennes proches restent ensemble : on peut mener un petit troupeau
          let cx = 0, cy = 0;
          for (const o of D) {
            if (o === d || o.home) continue;
            const dx = o.x - d.x, dy = o.y - d.y, dist = Math.hypot(dx, dy);
            if (dist > R * 2.5 && dist < S * 0.3) {
              cx += dx / dist;
              cy += dy / dist;
            }
          }
          const cn = Math.hypot(cx, cy);
          if (cn > 0.01) {
            fx += (cx / cn) * 0.22;
            fy += (cy / cn) * 0.22;
          }
          const mag = Math.hypot(fx, fy) || 1;
          speed = top * (0.35 + 0.65 * fear) * Math.min(1, mag * 2.5);
          tvx = (fx / mag) * speed;
          tvy = (fy / mag) * speed;
          d.walking = false;
          d.timer = FLP.rand(0.8, 2); // la peur passée, il s'arrête un moment
        } else {
          // tranquille : il broute, puis repart vagabonder
          if ((d.timer -= dt) <= 0) {
            d.walking = !d.walking;
            d.timer = d.walking ? FLP.rand(1.2, 3) : FLP.rand(2, 5) / pace();
            // il s'éloigne plutôt de l'étable
            d.dir = Math.random() < 0.3 ? Math.PI + FLP.rand(-0.8, 0.8) : FLP.rand(FLP.TAU);
          }
          if (d.walking) {
            speed = WALK * pace() * (d.red ? 1.3 : 1);
            tvx = Math.cos(d.dir) * speed;
            tvy = Math.sin(d.dir) * speed;
          }
        }
        // deux rennes ne se marchent pas dessus
        for (const o of D) {
          if (o === d || o.home) continue;
          const dx = d.x - o.x, dy = d.y - o.y, dist = Math.hypot(dx, dy);
          if (dist < R * 2.2 && dist > 0.01) {
            tvx += (dx / dist) * WALK * 2 * (1 - dist / (R * 2.2));
            tvy += (dy / dist) * WALK * 2 * (1 - dist / (R * 2.2));
          }
        }
        const k = Math.min(1, dt * 6), ox = d.x, oy = d.y;
        d.vx += (tvx - d.vx) * k;
        d.vy += (tvy - d.vy) * k;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        // les bords, les sapins, la clôture (ouverte à la barrière)
        for (const t of T) {
          const dx = d.x - t.x, dy = d.y - t.y, dist = Math.hypot(dx, dy) || 1, min = t.r + R * 0.7;
          if (dist < min) {
            d.x = t.x + (dx / dist) * min;
            d.y = t.y + (dy / dist) * min;
          }
        }
        const hit = d.x < R || d.y < TOP + R || d.y > h - R;
        d.x = Math.max(R, d.x);
        d.y = FLP.clamp(d.y, TOP + R, h - R);
        if (d.x > FX - R) {
          if (oy > gy0 + R * 0.5 && oy < gy1 - R * 0.5 && d.bolt <= 0) d.y = FLP.clamp(d.y, gy0 + R * 0.6, gy1 - R * 0.6);
          else d.x = FX - R;
        }
        if (d.x > FX + R * 0.4) return enter(d), 0;
        if (hit && !fear && d.bolt <= 0) d.dir += Math.PI; // il fait demi-tour au bord du pré
        // acculé (un pied tout près, et il n'avance plus) : il file vers le milieu du pré
        const moved = Math.hypot(d.x - ox, d.y - oy);
        if (d.bolt <= 0 && fear > 0.55 && moved < top * 0.25 * dt) d.stuck += dt;
        else d.stuck = Math.max(0, d.stuck - dt * 2);
        if (d.stuck > 0.6) {
          d.stuck = 0;
          d.bolt = 0.75;
          d.dir = Math.atan2(TOP + FH / 2 - d.y, FX * 0.45 - d.x) + FLP.rand(-0.5, 0.5);
          FLP.sound.play(420, 0.12, 'triangle', 0.1, 1.6);
        }
        if (Math.random() < (moved / dt / RUN) * dt * 22) puff(d.x, d.y, 1);
        return fear || d.bolt > 0 || d.walking ? 0 : 1;
      }

      // Le lutin farceur (à partir du niveau 5) vient rouvrir la barrière : s'il l'atteint, un renne
      // ressort. Il suffit de s'approcher de lui pour le chasser.
      function moveElf(dt) {
        if (!elf) {
          if (level < 5 || !home || (elfIn -= dt) > 0) return;
          elf = { x: FLP.rand(FX * 0.35, FX * 0.6), y: Math.random() < 0.5 ? TOP - R : h + R, away: false, trace: FLP.trace(SPAN) };
          elf.y0 = elf.y;
          FLP.sound.play(880, 0.1, 'square', 0.07, 1.3);
          return;
        }
        const e = elf, gm = (gy0 + gy1) / 2;
        const tx = e.away ? e.x : FX - R, ty = e.away ? e.y0 : gm, dx = tx - e.x, dy = ty - e.y, dist = Math.hypot(dx, dy) || 1;
        const sp = e.away ? S * 0.5 : S * 0.085;
        e.x += (dx / dist) * sp * dt;
        e.y += (dy / dist) * sp * dt;
        if (e.away) {
          if (dist < R) {
            elf = null;
            elfIn = FLP.rand(12, 20);
          }
          return;
        }
        for (let i = 0; i < F.length; i += 2)
          if (Math.hypot(F[i] - e.x, F[i + 1] - e.y) < S * 0.15) {
            e.away = true;
            note = { text: 'Lutin chassé !', t: 1.4 };
            FLP.sound.play(700, 0.2, 'triangle', 0.14, 0.5);
            return;
          }
        if (dist < R) {
          // la barrière est rouverte : le dernier renne rentré ressort au galop
          const d = D.find((o) => o.home && o.slot === home - 1);
          if (d) {
            home--;
            score--;
            Object.assign(d, { home: false, slot: -1, x: FX - R * 1.3, y: gm, bolt: 0.9, dir: Math.PI + FLP.rand(-0.6, 0.6), stuck: 0 });
            note = { text: 'Le lutin a rouvert la barrière !', t: 2.2, bad: true };
            FLP.sound.play(240, 0.35, 'sawtooth', 0.14, 0.6);
          }
          e.away = true;
        }
      }

      function drawDeer(ctx, d) {
        const sc = d.home ? 0.85 : 1, r = R;
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.95 * sc, r * 0.9 * sc, r * 0.2 * sc, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.scale(d.face * sc, sc);
        ctx.lineCap = 'round';
        // les pattes
        ctx.strokeStyle = '#6e4624';
        ctx.lineWidth = r * 0.15;
        ctx.beginPath();
        for (const [lx, ph] of [[-0.55, 0], [-0.36, Math.PI], [0.36, Math.PI], [0.55, 0]]) {
          ctx.moveTo(lx * r, r * 0.2);
          ctx.lineTo((lx + Math.sin(d.step + ph) * 0.24 * d.gait) * r, r * 0.95);
        }
        ctx.stroke();
        // le corps, la queue
        ctx.fillStyle = '#b07a45';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.8, r * 0.42, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#ead9bd';
        ctx.beginPath();
        ctx.arc(-r * 0.8, -r * 0.12, r * 0.14, 0, FLP.TAU);
        ctx.fill();
        // le cou et la tête, baissée quand il broute
        const hx = r * (0.98 + 0.1 * d.head), hy = r * (-0.72 + 1.2 * d.head);
        ctx.strokeStyle = '#b07a45';
        ctx.lineWidth = r * 0.3;
        ctx.beginPath();
        ctx.moveTo(r * 0.58, -r * 0.08);
        ctx.lineTo(hx - r * 0.08, hy + r * 0.05);
        ctx.stroke();
        // les bois
        ctx.strokeStyle = '#ead9bd';
        ctx.lineWidth = r * 0.085;
        ctx.beginPath();
        for (const ax of [-0.16, 0.02]) {
          ctx.moveTo(hx + ax * r, hy - r * 0.14);
          ctx.lineTo(hx + (ax - 0.14) * r, hy - r * 0.72);
          ctx.moveTo(hx + (ax - 0.06) * r, hy - r * 0.4);
          ctx.lineTo(hx + (ax + 0.14) * r, hy - r * 0.6);
        }
        ctx.stroke();
        ctx.fillStyle = '#b98550';
        ctx.beginPath();
        ctx.ellipse(hx + r * 0.08, hy, r * 0.32, r * 0.2, 0.15, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#1a1009';
        ctx.beginPath();
        ctx.arc(hx + r * 0.06, hy - r * 0.05, r * 0.045, 0, FLP.TAU);
        ctx.fill();
        // le nez : rouge et lumineux pour le plus craintif
        if (d.red) {
          ctx.fillStyle = 'rgba(255,60,60,0.35)';
          ctx.beginPath();
          ctx.arc(hx + r * 0.38, hy + r * 0.04, r * 0.3, 0, FLP.TAU);
          ctx.fill();
        }
        ctx.fillStyle = d.red ? '#ff3b3b' : '#1a1009';
        ctx.beginPath();
        ctx.arc(hx + r * 0.38, hy + r * 0.04, r * (d.red ? 0.13 : 0.08), 0, FLP.TAU);
        ctx.fill();
        ctx.restore();
      }

      reset();

      return {
        update(dt, m) {
          time += dt;
          pose = !!m.limbPose;
          if (blind > 0) blind -= dt;
          if (note && (note.t -= dt) <= 0) note = null;
          for (let i = tune.length - 1; i >= 0; i--) {
            if ((tune[i][0] -= dt) > 0) continue;
            FLP.sound.play(tune[i][1], 0.25, 'triangle', 0.15, 1);
            tune.splice(i, 1);
          }
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 2.2;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (phase === 'over') {
            if ((timer -= dt) <= 0) reset();
            return;
          }
          // où sont les pieds ? (cellules de détection du pré ; sans la pose, pas celles des rennes projetés)
          F.length = 0;
          if (blind <= 0) {
            const g = m.grid, gw = m.gw, gh = m.gh, rr = R * 1.4;
            for (let y = 0; y < gh; y++)
              cells: for (let x = 0; x < gw; x++) {
                if (g[y * gw + x] < 0.5) continue;
                const X = ((x + 0.5) / gw) * w, Y = ((y + 0.5) / gh) * h;
                if (Y < TOP || X > FX) continue;
                if (!pose) {
                  for (const d of D) if (!d.home && (Math.hypot(d.x - X, d.y - Y) < rr || d.trace.covers(X, Y, rr, rr))) continue cells;
                  if (elf && (Math.hypot(elf.x - X, elf.y - Y) < rr || elf.trace.covers(X, Y, rr, rr))) continue cells;
                }
                F.push(X, Y);
              }
          }
          // personne : l'horloge s'arrête, puis la partie repart de zéro pour les prochains joueurs
          quiet = F.length ? 0 : quiet + dt;
          if (quiet > 40 && (score || level > 1 || left < total)) reset();

          if (phase === 'wait') {
            if (F.length) phase = 'play';
          } else if (phase === 'win') {
            if ((timer -= dt) <= 0) {
              level++;
              phase = 'play';
              note = { text: `Niveau ${level}`, t: 2 };
              build();
            }
          } else if (quiet < 2) {
            left -= dt;
            if (left <= 0) {
              left = 0;
              best = Math.max(best, score);
              phase = 'over';
              timer = OVER_TIME;
              FLP.sound.play(196, 0.9, 'sine', 0.2, 1);
              tune.push([0.9, 196], [1.8, 196]);
              return;
            }
          }
          for (const d of D) {
            const ox = d.x, oy = d.y, graze = moveDeer(d, dt), v = Math.hypot(d.x - ox, d.y - oy) / Math.max(dt, 1e-3);
            if (Math.abs(d.vx) > WALK * 0.4 && !(d.home && v < 2)) d.face = d.vx > 0 ? 1 : -1;
            d.step += (v / R) * dt * 2.4;
            d.gait += (Math.min(1, v / WALK) - d.gait) * Math.min(1, dt * 8);
            d.head += ((d.home ? 0 : graze) - d.head) * Math.min(1, dt * 4);
            if (!d.home) d.trace.add(d.x, d.y, time);
          }
          if (phase === 'play') moveElf(dt);
          if (elf) elf.trace.add(elf.x, elf.y, time);
        },

        draw(ctx) {
          ctx.drawImage(bg, 0, 0);
          // les box occupés s'éclairent
          for (const d of D)
            if (d.home) {
              const [sx, sy] = slot(d.slot), bw = (w - FX) * 0.7, bh = Math.min(R * 2.3, (FH / D.length) * 0.86);
              ctx.fillStyle = 'rgba(255,214,120,0.3)';
              ctx.fillRect(sx - bw / 2, sy - bh / 2, bw, bh);
            }
          for (const p of P) {
            ctx.fillStyle = `rgba(225,238,255,${p.life * 0.7})`;
            const r = S * 0.006 * p.life + 1;
            ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
          }
          D.sort((a, b) => a.y - b.y);
          for (const d of D) drawDeer(ctx, d);
          if (elf) ctx.drawImage(elfPic, elf.x - R * 1.5, elf.y - R * 1.5);

          // Le bandeau du haut (rennes rentrés, horloge, niveau, messages) ne change qu'une fois par
          // seconde au plus : il est dessiné dans une image gardée en mémoire, puis recopié.
          const secs = Math.ceil(left), says = phase === 'wait' ? 'w' : phase === 'win' ? 'v' : note ? note.text : '';
          const key = `${home}|${D.length}|${level}|${secs}|${says}`;
          if (key !== hudKey) {
            hudKey = key;
            const k = hud.getContext('2d'), fs = Math.round(TOP * 0.34), my = TOP * 0.46;
            const sky = k.createLinearGradient(0, 0, 0, TOP);
            sky.addColorStop(0, '#070b22');
            sky.addColorStop(1, '#131c44');
            k.fillStyle = sky;
            k.fillRect(0, 0, w, TOP);
            k.textBaseline = 'middle';
            k.font = `700 ${fs}px system-ui, sans-serif`;
            k.textAlign = 'left';
            k.fillStyle = '#fff';
            k.fillText(`🦌 ${home} / ${D.length}`, S * 0.03, my);
            k.textAlign = 'right';
            k.fillText(`Niveau ${level}`, w - S * 0.03, my);
            k.textAlign = 'center';
            if (says === 'w') k.fillText("Rabattez les rennes vers l'étable !", w / 2, my);
            else if (says === 'v') {
              k.fillStyle = '#ffe066';
              k.fillText('Tous à l’étable !', w / 2, my);
            } else if (says) {
              k.fillStyle = note.bad ? '#ff8787' : '#b2f2bb';
              k.fillText(says, w / 2, my);
            } else {
              k.fillStyle = secs <= 10 ? '#ff8787' : '#fff';
              k.fillText(`🕛 Minuit dans ${secs} s`, w / 2, my);
            }
          }
          ctx.drawImage(hud, 0, 0);
          // le temps qu'il reste avant minuit
          const bw = w * 0.3, bh = Math.max(4, TOP * 0.07), bx = (w - bw) / 2, by = TOP * 0.82;
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = left <= 10 ? '#ff8787' : '#ffe066';
          ctx.fillRect(bx, by, bw * FLP.clamp(left / total, 0, 1), bh);

          if (phase === 'over') {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffe066';
            ctx.font = `800 ${Math.round(S * 0.13)}px system-ui, sans-serif`;
            ctx.fillText('Minuit !', w / 2, h * 0.4);
            ctx.fillStyle = '#fff';
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillText(`Rennes rentrés : ${score}  ·  Record : ${best}  ·  Nouvelle partie dans ${Math.max(1, Math.ceil(timer))} s`, w / 2, h * 0.58);
          }
        },
      };
    },
  });
})();
