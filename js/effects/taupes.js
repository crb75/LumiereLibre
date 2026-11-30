// Tape-taupes : des taupes sortent de leurs trous, il faut les taper avant qu'elles ne replongent.
// La partie accélère : les taupes restent moins longtemps et sortent à plusieurs. Les dorées valent 3 points.
// Parfois, c'est une licorne ou un T-rex qui sort : les taper fait perdre 2 points.
(function () {
  const FLP = window.FLP;
  const ROUND = 45, PAUSE = 8;
  const RISE = 0.2, GRACE = 0.6; // durée de sortie, puis délai avant qu'une taupe puisse être tapée
  const GOLD_CHANCE = 0.12, GOLD_POINTS = 3;
  const INTRUDER_CHANCE = 0.2, PENALTY = 2; // une sortie sur cinq est une licorne ou un T-rex

  FLP.register({
    id: 'taupes',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Tape-taupes',
    desc: `${ROUND} secondes pour taper un maximum de taupes. Mais pas la licorne ni le T-rex : ${PENALTY} points en moins !`,
    icon: '🔨',
    colors: ['#5c940d', '#5a3a1e'],
    create(w, h) {
      const S = Math.min(w, h);
      const top = S * 0.13; // bandeau réservé au score
      const cols = w >= h ? 4 : 3, rows = w >= h ? 3 : 4;
      const cw = w / cols, ch = (h - top) / rows;
      const R = Math.min(cw * 0.3, ch * 0.34);
      const holes = [];
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) holes.push({ x: cw * (i + 0.5), y: top + ch * (j + 0.68), mole: null, rest: 0, cov: false, was: false });
      const tufts = [];
      for (let i = 0; i < 90; i++) tufts.push({ x: FLP.rand(w), y: FLP.rand(h), s: FLP.rand(0.6, 1.3), ph: FLP.rand(FLP.TAU) });
      const P = [], labels = [];
      let score = 0, best = 0, left = ROUND, pause = 0, time = 0, spawnIn = 1;

      function spawn(progress) {
        const free = holes.filter((o) => !o.mole && o.rest <= 0);
        if (!free.length) return;
        const o = free[Math.floor(FLP.rand(free.length))];
        const kind = Math.random() < INTRUDER_CHANCE ? (Math.random() < 0.5 ? 'licorne' : 'trex') : 'taupe';
        const gold = kind === 'taupe' && Math.random() < GOLD_CHANCE;
        const stay = (2.4 - 1.1 * progress) * (gold ? 0.65 : 1);
        o.mole = { age: 0, stay, up: 0, state: 'up', t: 0, gold, kind };
        FLP.sound.play(gold ? 500 : kind === 'trex' ? 150 : kind === 'licorne' ? 620 : 260, 0.08, 'sine', 0.06, 1.6);
      }

      function hide(o) {
        o.mole = null;
        o.rest = 0.5;
      }

      function whack(o) {
        const m = o.mole, bad = m.kind !== 'taupe', pts = bad ? -PENALTY : m.gold ? GOLD_POINTS : 1;
        score = Math.max(0, score + pts); // le score ne descend pas sous zéro
        m.state = 'hit';
        m.t = 0;
        if (bad) FLP.sound.play(140, 0.35, 'sawtooth', 0.18, 0.5);
        else FLP.sound.play(m.gold ? 700 : 220, 0.14, 'square', 0.14, m.gold ? 1.8 : 0.5);
        const hy = o.y - R * 0.5;
        for (let j = 0; j < 14; j++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.4);
          P.push({ x: o.x, y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, gold: m.gold, bad });
        }
        labels.push({ x: o.x, y: hy - R * 0.6, text: bad ? `−${PENALTY}` : `+${pts}`, life: 1, gold: m.gold, bad });
      }

      // yeux : des points, ou des croix quand l'animal vient d'être tapé
      function eyes(ctx, x, ey, gap, e, hit) {
        ctx.strokeStyle = ctx.fillStyle = '#1b1210';
        ctx.lineWidth = Math.max(2, R * 0.07);
        ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          const ex = x + sx * gap;
          ctx.beginPath();
          if (hit) {
            ctx.moveTo(ex - e, ey - e);
            ctx.lineTo(ex + e, ey + e);
            ctx.moveTo(ex + e, ey - e);
            ctx.lineTo(ex - e, ey + e);
            ctx.stroke();
          } else {
            ctx.arc(ex, ey, e, 0, FLP.TAU);
            ctx.fill();
          }
        }
      }

      // Licorne : tête blanche, corne dorée, crinière arc-en-ciel.
      function drawUnicorn(ctx, x, cy, hit) {
        // crinière, derrière la tête
        ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2'].forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.ellipse(x + R * 0.6, cy - R * 0.5 + i * R * 0.3, R * 0.3, R * 0.2, 0.5, 0, FLP.TAU);
          ctx.fill();
        });
        // corne
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.moveTo(x - R * 0.16, cy - R * 0.66);
        ctx.lineTo(x, cy - R * 1.55);
        ctx.lineTo(x + R * 0.16, cy - R * 0.66);
        ctx.fill();
        ctx.strokeStyle = '#e8a700';
        ctx.lineWidth = Math.max(1.5, R * 0.04);
        ctx.beginPath();
        for (let i = 1; i <= 3; i++) {
          const k = i / 4, hw = R * 0.16 * (1 - k), yy = cy - R * 0.66 - k * R * 0.89;
          ctx.moveTo(x - hw, yy);
          ctx.lineTo(x + hw, yy - R * 0.08);
        }
        ctx.stroke();
        // oreilles
        ctx.fillStyle = hit ? '#ffe3e3' : '#f8f9fa';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + sx * R * 0.25, cy - R * 0.6);
          ctx.lineTo(x + sx * R * 0.52, cy - R * 1.05);
          ctx.lineTo(x + sx * R * 0.62, cy - R * 0.45);
          ctx.fill();
        }
        // tête et cou
        ctx.beginPath();
        ctx.ellipse(x, cy, R * 0.68, R * 0.76, 0, Math.PI, FLP.TAU);
        ctx.lineTo(x + R * 0.68, cy + R * 2);
        ctx.lineTo(x - R * 0.68, cy + R * 2);
        ctx.closePath();
        ctx.fill();
        // museau rose et naseaux
        ctx.fillStyle = '#ffc9de';
        ctx.beginPath();
        ctx.ellipse(x, cy + R * 0.3, R * 0.5, R * 0.3, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#c2255c';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(x + sx * R * 0.18, cy + R * 0.28, R * 0.05, R * 0.08, 0, 0, FLP.TAU);
          ctx.fill();
        }
        eyes(ctx, x, cy - R * 0.2, R * 0.32, R * 0.1, hit);
      }

      // T-rex : grosse tête verte, arcades menaçantes, rangée de dents.
      function drawTrex(ctx, x, cy, hit) {
        const green = hit ? '#d8f5a2' : '#5c940d', dark = '#3d6b0a';
        ctx.fillStyle = green;
        ctx.beginPath();
        ctx.ellipse(x, cy - R * 0.1, R * 0.74, R * 0.66, 0, Math.PI, FLP.TAU);
        ctx.lineTo(x + R * 0.74, cy + R * 2);
        ctx.lineTo(x - R * 0.74, cy + R * 2);
        ctx.closePath();
        ctx.fill();
        // bosses au-dessus des yeux
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + sx * R * 0.36, cy - R * 0.5, R * 0.26, 0, FLP.TAU);
          ctx.fill();
        }
        // taches
        ctx.fillStyle = dark;
        for (const [dx, dy, r] of [[-0.5, 0.05, 0.07], [0.52, -0.02, 0.06], [0, -0.62, 0.06], [-0.2, 0.0, 0.04], [0.25, 0.08, 0.05]]) {
          ctx.beginPath();
          ctx.arc(x + dx * R, cy + dy * R, r * R, 0, FLP.TAU);
          ctx.fill();
        }
        // gueule ouverte et dents
        ctx.fillStyle = '#7a1c1c';
        ctx.beginPath();
        ctx.roundRect(x - R * 0.6, cy + R * 0.22, R * 1.2, R * 0.42, R * 0.12);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const tx = x - R * 0.6 + i * R * 0.2;
          ctx.moveTo(tx, cy + R * 0.22);
          ctx.lineTo(tx + R * 0.1, cy + R * 0.42);
          ctx.lineTo(tx + R * 0.2, cy + R * 0.22);
          ctx.moveTo(tx, cy + R * 0.64);
          ctx.lineTo(tx + R * 0.1, cy + R * 0.48);
          ctx.lineTo(tx + R * 0.2, cy + R * 0.64);
        }
        ctx.fill();
        // naseaux
        ctx.fillStyle = dark;
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + sx * R * 0.14, cy + R * 0.08, R * 0.045, 0, FLP.TAU);
          ctx.fill();
        }
        // yeux jaunes, sourcils froncés
        if (!hit) {
          ctx.fillStyle = '#ffe066';
          for (const sx of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(x + sx * R * 0.36, cy - R * 0.45, R * 0.15, 0, FLP.TAU);
            ctx.fill();
          }
        }
        eyes(ctx, x, cy - R * 0.45, R * 0.36, R * 0.07, hit);
        ctx.strokeStyle = dark;
        ctx.lineWidth = R * 0.08;
        ctx.beginPath();
        for (const sx of [-1, 1]) {
          ctx.moveTo(x + sx * R * 0.56, cy - R * 0.72);
          ctx.lineTo(x + sx * R * 0.2, cy - R * 0.56);
        }
        ctx.stroke();
      }

      function drawMole(ctx, o) {
        const m = o.mole, x = o.x, y = o.y;
        const off = (1 - m.up) * R * 1.75;
        const cy = y - R * 0.55 + off;
        const hit = m.state === 'hit';
        ctx.save();
        // la taupe n'est visible qu'au-dessus du trou et à l'intérieur de celui-ci
        ctx.beginPath();
        ctx.rect(x - R * 1.4, y - R * 2.4, R * 2.8, R * 2.4);
        ctx.ellipse(x, y, R, R * 0.45, 0, 0, FLP.TAU);
        ctx.clip();
        if (m.kind !== 'taupe') {
          (m.kind === 'licorne' ? drawUnicorn : drawTrex)(ctx, x, cy, hit);
          ctx.restore();
          return;
        }
        const fur = hit ? '#fff3bf' : m.gold ? '#f5b921' : '#8d5a3b';
        const dark = m.gold ? '#b97a00' : '#5f3a22';
        if (m.gold && !hit) {
          ctx.shadowColor = '#ffe066';
          ctx.shadowBlur = S * 0.03;
        }
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.ellipse(x, cy, R * 0.72, R * 0.76, 0, Math.PI, FLP.TAU);
        ctx.lineTo(x + R * 0.72, cy + R * 2);
        ctx.lineTo(x - R * 0.72, cy + R * 2);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        // museau
        ctx.fillStyle = m.gold ? '#ffe9a8' : '#d9b08c';
        ctx.beginPath();
        ctx.ellipse(x, cy + R * 0.18, R * 0.38, R * 0.3, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#ff8fa3';
        ctx.beginPath();
        ctx.ellipse(x, cy + R * 0.04, R * 0.13, R * 0.1, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - R * 0.1, cy + R * 0.24, R * 0.2, R * 0.16);
        // yeux : en croix quand la taupe vient d'être tapée
        ctx.strokeStyle = ctx.fillStyle = '#1b1210';
        ctx.lineWidth = Math.max(2, R * 0.07);
        ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          const ex = x + sx * R * 0.3, ey = cy - R * 0.22, e = R * 0.1;
          ctx.beginPath();
          if (hit) {
            ctx.moveTo(ex - e, ey - e);
            ctx.lineTo(ex + e, ey + e);
            ctx.moveTo(ex + e, ey - e);
            ctx.lineTo(ex - e, ey + e);
            ctx.stroke();
          } else {
            ctx.arc(ex, ey, e, 0, FLP.TAU);
            ctx.fill();
          }
        }
        // oreilles
        ctx.fillStyle = dark;
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + sx * R * 0.52, cy - R * 0.52, R * 0.13, 0, FLP.TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      return {
        update(dt, motion) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.8;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          for (let i = labels.length - 1; i >= 0; i--) {
            const l = labels[i];
            l.life -= dt * 1.2;
            l.y -= S * 0.12 * dt;
            if (l.life <= 0) labels.splice(i, 1);
          }
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score = 0;
              left = ROUND;
              spawnIn = 1;
            }
            return;
          }
          left -= dt;
          if (left <= 0) {
            best = Math.max(best, score);
            pause = PAUSE;
            for (const o of holes) o.mole = null;
            FLP.sound.play(520, 0.5, 'triangle', 0.2, 0.5);
            return;
          }
          const progress = 1 - left / ROUND;
          let out = 0;
          for (const o of holes) {
            const nx = o.x / w, ny = (o.y - R * 0.45) / h, kx = (R * 0.5) / w, ky = (R * 0.5) / h;
            o.was = o.cov;
            o.cov =
              motion.sample(nx, ny) > 0.4 || motion.sample(nx - kx, ny) > 0.4 || motion.sample(nx + kx, ny) > 0.4 ||
              motion.sample(nx, ny - ky) > 0.4 || motion.sample(nx, ny + ky) > 0.4;
            if (o.rest > 0) o.rest -= dt;
            const m = o.mole;
            if (!m) continue;
            out++;
            m.age += dt;
            if (m.state === 'hit') {
              m.t += dt;
              m.up = Math.max(0, m.up - dt * 4);
              if (m.t > 0.35) hide(o);
              continue;
            }
            if (m.age > m.stay) {
              m.up -= dt / RISE;
              if (m.up <= 0) hide(o);
              continue;
            }
            m.up = Math.min(1, m.up + dt / RISE);
            if (m.age < GRACE) continue;
            // il faut arriver sur la taupe : une main ou un pied resté posé sur le trou ne compte pas
            if (o.cov && !o.was) whack(o);
          }
          spawnIn -= dt;
          if (spawnIn <= 0 && out < 1 + Math.floor(progress * 3)) {
            spawn(progress);
            spawnIn = FLP.rand(0.35, 0.9) * (1.2 - 0.6 * progress);
          }
        },
        draw(ctx) {
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#2f6b12');
          bg.addColorStop(1, '#1d4a0c');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(160,220,90,0.35)';
          ctx.lineWidth = Math.max(1.5, S * 0.004);
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (const t of tufts) {
            const l = S * 0.018 * t.s, sway = Math.sin(time * 1.3 + t.ph) * l * 0.3;
            for (const d of [-0.5, 0, 0.5]) {
              ctx.moveTo(t.x + d * l * 0.5, t.y);
              ctx.lineTo(t.x + d * l + sway, t.y - l);
            }
          }
          ctx.stroke();
          for (const o of holes) {
            ctx.fillStyle = '#7a4f2a';
            ctx.beginPath();
            ctx.ellipse(o.x, o.y, R * 1.25, R * 0.62, 0, 0, FLP.TAU);
            ctx.fill();
            ctx.fillStyle = '#1a0f08';
            ctx.beginPath();
            ctx.ellipse(o.x, o.y, R, R * 0.45, 0, 0, FLP.TAU);
            ctx.fill();
            if (o.mole) drawMole(ctx, o);
            // bord avant du monticule, par-dessus la taupe
            ctx.strokeStyle = '#96643a';
            ctx.lineWidth = R * 0.14;
            ctx.beginPath();
            ctx.ellipse(o.x, o.y, R * 1.08, R * 0.5, 0, 0.1, Math.PI - 0.1);
            ctx.stroke();
          }
          for (const p of P) {
            ctx.fillStyle = p.bad ? `rgba(255,107,107,${p.life})` : p.gold ? `rgba(255,224,102,${p.life})` : `rgba(255,255,255,${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.01 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(S * 0.07)}px system-ui, sans-serif`;
          for (const l of labels) {
            ctx.fillStyle = l.bad ? `rgba(255,107,107,${l.life})` : l.gold ? `rgba(255,212,59,${l.life})` : `rgba(255,255,255,${l.life})`;
            ctx.fillText(l.text, l.x, l.y);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          if (pause > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.font = `800 ${Math.round(S * 0.16)}px system-ui, sans-serif`;
            ctx.fillText(`${score} 🔨`, w / 2, h * 0.45);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.fillText(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.62);
          } else {
            ctx.textBaseline = 'top';
            ctx.font = `700 ${Math.round(S * 0.06)}px system-ui, sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText(`🔨 ${score}`, S * 0.04, S * 0.03);
            ctx.textAlign = 'right';
            ctx.fillStyle = left < 10 ? '#ff8787' : 'rgba(255,255,255,0.9)';
            ctx.fillText(`${Math.ceil(left)} s`, w - S * 0.04, S * 0.03);
          }
        },
      };
    },
  });
})();
