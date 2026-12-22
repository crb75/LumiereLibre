// La guirlande en panne : il faut rallumer toutes les ampoules en même temps. Une ampoule s'allume quand
// on pose le pied (au sol) ou la main (au mur) dessus, reste allumée tant qu'on y reste, puis s'éteint
// quelques secondes après. Jeu coopératif : seul, on y arrive aux premiers niveaux ; ensuite il faut se
// répartir. Il suffit de savoir qu'un pied ou une main est là : le jeu marche aussi sans la pose.
(function () {
  const FLP = window.FLP;
  const WIN_TIME = 4.5;
  const HUES = [355, 135, 48, 205, 285, 25];

  FLP.register({
    id: 'guirlande',
    name: 'La guirlande en panne',
    desc: 'Rallumez toutes les ampoules en même temps, à plusieurs.',
    icon: '💡',
    colors: ['#e03131', '#0b2a1c'],
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    create(w, h) {
      const S = Math.min(w, h), R = S * 0.062;
      // Une ampoule qui s'allume ou s'éteint change de luminosité : sans la reconnaissance de pose, la
      // caméra y voit un mouvement, et l'ampoule se rallumerait toute seule. On ignore donc ce qui se
      // passe sur une ampoule juste après son changement d'état (le temps que la détection retombe).
      const GRACE = 0.3 + FLP.settings.persist;

      // décor : des branches de sapin sombres
      const bg = document.createElement('canvas');
      bg.width = w;
      bg.height = h;
      const b = bg.getContext('2d');
      const gr = b.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      gr.addColorStop(0, '#12382a');
      gr.addColorStop(1, '#06140f');
      b.fillStyle = gr;
      b.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        // une petite branche : un axe et des aiguilles de part et d'autre
        const x = Math.random() * w, y = Math.random() * h, a = FLP.rand(FLP.TAU), l = S * FLP.rand(0.05, 0.12);
        const c = `rgba(${20 + (Math.random() * 30) | 0},${80 + (Math.random() * 60) | 0},${50 + (Math.random() * 30) | 0},${FLP.rand(0.25, 0.5)})`;
        b.strokeStyle = c;
        b.lineWidth = Math.max(1, S * 0.002);
        b.beginPath();
        b.moveTo(x, y);
        b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        for (let k = 0.1; k < 1; k += 0.12) {
          const px = x + Math.cos(a) * l * k, py = y + Math.sin(a) * l * k, n = l * 0.28 * (1 - k * 0.5);
          b.moveTo(px, py);
          b.lineTo(px + Math.cos(a + 0.9) * n, py + Math.sin(a + 0.9) * n);
          b.moveTo(px, py);
          b.lineTo(px + Math.cos(a - 0.9) * n, py + Math.sin(a - 0.9) * n);
        }
        b.stroke();
      }

      const bulbs = [], wire = [], P = [], tune = [];
      let level = 1, done = 0, phase = 'play', tWin = 0, time = 0, quiet = 0, lit = 0, idle = 0;

      const count = () => Math.min(10, 4 + level);
      // durée pendant laquelle une ampoule reste allumée après qu'on l'a quittée
      const hold = () => Math.max(5, 8 - 0.5 * (level - 1));

      // Trace le fil (une courbe qui ondule d'un bord à l'autre) et y accroche les ampoules.
      function layout() {
        const n = count(), mx = R * 1.6, top = S * 0.14 + R, bot = h - R * 2.2;
        for (let tries = 0; tries < 30; tries++) {
          const f = FLP.rand(0.8, 1.35), p1 = FLP.rand(FLP.TAU), p2 = FLP.rand(FLP.TAU);
          const at = (t) => [mx + t * (w - 2 * mx), FLP.clamp(h * 0.52 + h * 0.27 * Math.sin(FLP.TAU * f * t + p1) + h * 0.07 * Math.sin(FLP.TAU * 2.3 * f * t + p2), top, bot)];
          wire.length = bulbs.length = 0;
          for (let i = 0; i <= 90; i++) wire.push(at(i / 90));
          let ok = true;
          for (let i = 0; i < n; i++) {
            const [x, y] = at((i + 0.5 + FLP.rand(-0.15, 0.15)) / n);
            // l'ampoule pend sous le fil
            const q = { x, y: y + R * 1.05, wy: y, hue: HUES[i % HUES.length], lit: 0, mute: 0, on: false, ph: FLP.rand(FLP.TAU) };
            if (bulbs.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < R * 2.5)) ok = false;
            bulbs.push(q);
          }
          if (ok) return;
        }
      }

      function reset() {
        level = 1;
        done = 0;
        phase = 'play';
        layout();
      }

      layout();

      return {
        update(dt, m) {
          time += dt;
          for (let i = tune.length - 1; i >= 0; i--) {
            if ((tune[i][0] -= dt) > 0) continue;
            FLP.sound.play(tune[i][1], 0.25, 'triangle', 0.16, 1);
            tune.splice(i, 1);
          }
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 0.9;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += S * 0.25 * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          let moving = 0;
          const g = m.grid;
          for (let i = 0; i < g.length; i++) if (g[i] >= 0.5) moving++;
          // personne depuis longtemps : on revient à la première guirlande pour les prochains joueurs
          quiet = moving ? 0 : quiet + dt;
          if (quiet > 40 && (level > 1 || done)) reset();

          if (phase === 'win') {
            tWin -= dt;
            if (Math.random() < dt * 14) {
              const q = bulbs[Math.floor(Math.random() * bulbs.length)], a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.4);
              P.push({ x: q.x, y: q.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - S * 0.15, life: 1, hue: q.hue });
            }
            if (tWin <= 0) {
              level++;
              phase = 'play';
              layout();
            }
            return;
          }

          const H = hold(), k = R * 0.55;
          lit = 0;
          bulbs.forEach((q, i) => {
            if (q.mute > 0) q.mute -= dt;
            const here = q.mute <= 0 &&
              (m.sample(q.x / w, q.y / h) > 0.4 || m.sample((q.x - k) / w, q.y / h) > 0.4 || m.sample((q.x + k) / w, q.y / h) > 0.4 ||
                m.sample(q.x / w, (q.y - k) / h) > 0.4 || m.sample(q.x / w, (q.y + k) / h) > 0.4);
            if (here) q.lit = H;
            else if (q.lit > 0) q.lit -= dt;
            const on = q.lit > 0;
            if (on !== q.on) {
              q.on = on;
              q.mute = GRACE;
              // une note par ampoule : la guirlande joue une gamme quand on la parcourt
              if (on) FLP.sound.play(392 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][i % 12] / 12), 0.2, 'triangle', 0.15, 1);
              else FLP.sound.play(180, 0.12, 'sine', 0.06, 0.7);
            }
            if (on) lit++;
          });
          idle = lit ? 0 : idle + dt;
          if (lit === bulbs.length) {
            phase = 'win';
            tWin = WIN_TIME;
            done++;
            [523, 659, 784, 1047, 784, 1047, 1319].forEach((fq, i) => tune.push([i * 0.16, fq]));
          }
        },

        draw(ctx) {
          ctx.drawImage(bg, 0, 0);
          // le fil
          ctx.lineJoin = ctx.lineCap = 'round';
          ctx.strokeStyle = '#0a0f0c';
          ctx.lineWidth = Math.max(3, S * 0.009);
          ctx.beginPath();
          for (const [x, y] of wire) ctx.lineTo(x, y);
          ctx.stroke();
          const win = phase === 'win', H = hold();
          bulbs.forEach((q, i) => {
            // en fête, les ampoules scintillent à tour de rôle ; sinon elles pâlissent doucement avant de
            // s'éteindre (un clignotement serait pris pour un mouvement par la caméra)
            const glow = win ? 0.55 + 0.45 * Math.sin(time * 9 + i * 1.3) : q.on ? 0.45 + 0.55 * Math.min(1, q.lit / 1.5) : 0;
            // culot
            ctx.fillStyle = '#3b3f3c';
            ctx.fillRect(q.x - R * 0.28, q.wy - R * 0.1, R * 0.56, R * 0.42);
            // verre
            ctx.beginPath();
            ctx.ellipse(q.x, q.y, R * 0.82, R, 0, 0, FLP.TAU);
            if (glow > 0) {
              const gr2 = ctx.createRadialGradient(q.x - R * 0.2, q.y - R * 0.25, R * 0.05, q.x, q.y, R);
              gr2.addColorStop(0, `hsl(${q.hue},100%,${70 + 22 * glow}%)`);
              gr2.addColorStop(1, `hsl(${q.hue},95%,${28 + 26 * glow}%)`);
              ctx.shadowColor = `hsla(${q.hue},100%,60%,${glow})`;
              ctx.shadowBlur = R * 1.3 * glow;
              ctx.fillStyle = gr2;
              ctx.fill();
              ctx.shadowBlur = 0;
            } else {
              ctx.fillStyle = `hsl(${q.hue},45%,13%)`;
              ctx.fill();
              ctx.lineWidth = Math.max(1.5, S * 0.004);
              ctx.strokeStyle = `hsla(${q.hue},60%,60%,0.45)`;
              ctx.stroke();
            }
            // le temps qu'il reste à l'ampoule, en arc autour d'elle
            if (!win && q.on && q.lit < H) {
              ctx.strokeStyle = 'rgba(255,255,255,0.55)';
              ctx.lineWidth = Math.max(2, S * 0.005);
              ctx.beginPath();
              ctx.arc(q.x, q.y, R * 1.32, -Math.PI / 2, -Math.PI / 2 + FLP.TAU * FLP.clamp(q.lit / H, 0, 1));
              ctx.stroke();
            }
          });
          for (const p of P) {
            ctx.fillStyle = `hsla(${p.hue},100%,70%,${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.009 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          // affichage
          const fs = Math.round(S * 0.052);
          ctx.textBaseline = 'top';
          ctx.font = `700 ${fs}px system-ui, sans-serif`;
          ctx.shadowColor = 'rgba(0,0,0,0.8)';
          ctx.shadowBlur = fs * 0.3;
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'left';
          ctx.fillText(`Guirlande n° ${level}`, S * 0.04, S * 0.03);
          ctx.textAlign = 'right';
          ctx.fillStyle = lit === bulbs.length ? '#ffe066' : '#fff';
          ctx.fillText(`💡 ${win ? bulbs.length : lit} / ${bulbs.length}`, w - S * 0.04, S * 0.03);
          ctx.textAlign = 'center';
          if (win) {
            ctx.textBaseline = 'middle';
            ctx.font = `800 ${Math.round(S * 0.14)}px system-ui, sans-serif`;
            ctx.fillStyle = '#ffe066';
            ctx.fillText('Réparée !', w / 2, h * 0.5);
          } else if (idle > 4) {
            ctx.font = `600 ${Math.round(S * 0.038)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.fillText('Allumez toutes les ampoules en même temps !', w / 2, S * 0.035);
          }
          ctx.shadowBlur = 0;
        },
      };
    },
  });
})();
