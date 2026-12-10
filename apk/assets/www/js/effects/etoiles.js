// Chasse aux étoiles : jeu chronométré, il faut attraper les étoiles avant qu'elles ne s'éteignent.
(function () {
  const FLP = window.FLP;
  const ROUND = 45, PAUSE = 8, LIFE = 4;
  FLP.register({
    id: 'etoiles',
    name: 'Chasse aux étoiles',
    desc: `${ROUND} secondes pour attraper le plus d'étoiles possible.`,
    icon: '⭐',
    colors: ['#f2b705', '#0d1238'],
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    create(w, h) {
      const S = Math.min(w, h);
      const sky = [];
      for (let i = 0; i < 140; i++) sky.push({ x: FLP.rand(w), y: FLP.rand(h), r: FLP.rand(0.5, 1.8), ph: FLP.rand(FLP.TAU) });
      const T = [], P = [];
      let score = 0, best = 0, left = ROUND, pause = 0, time = 0, spawnIn = 0.5;

      function starPath(ctx, x, y, r, rot) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = rot + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
          ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
      }

      function spawn() {
        const r = S * FLP.rand(0.055, 0.08);
        for (let tries = 0; tries < 20; tries++) {
          const x = FLP.rand(r * 1.5, w - r * 1.5), y = FLP.rand(r * 1.5 + S * 0.1, h - r * 1.5);
          if (T.every((t) => Math.hypot(t.x - x, t.y - y) > (t.r + r) * 1.6)) {
            T.push({ x, y, r, age: 0 });
            return;
          }
        }
      }

      return {
        update(dt, m) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.6;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score = 0;
              left = ROUND;
            }
            return;
          }
          left -= dt;
          if (left <= 0) {
            best = Math.max(best, score);
            pause = PAUSE;
            T.length = 0;
            FLP.sound.play(520, 0.5, 'triangle', 0.2, 0.5);
            return;
          }
          spawnIn -= dt;
          if (spawnIn <= 0 && T.length < 5) {
            spawn();
            spawnIn = FLP.rand(0.35, 0.9);
          }
          for (let i = T.length - 1; i >= 0; i--) {
            const t = T[i];
            t.age += dt;
            const k = t.r * 0.5;
            const hit =
              t.age > 0.5 &&
              (m.sample(t.x / w, t.y / h) > 0.4 || m.sample((t.x - k) / w, t.y / h) > 0.4 || m.sample((t.x + k) / w, t.y / h) > 0.4 ||
                m.sample(t.x / w, (t.y - k) / h) > 0.4 || m.sample(t.x / w, (t.y + k) / h) > 0.4);
            if (hit) {
              score++;
              FLP.sound.play(880, 0.18, 'triangle', 0.2, 1.5);
              for (let j = 0; j < 18; j++) {
                const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.45);
                P.push({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
              }
              T.splice(i, 1);
            } else if (t.age > LIFE) {
              T.splice(i, 1);
            }
          }
        },
        draw(ctx) {
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#0a0e2e');
          bg.addColorStop(1, '#1a1147');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          for (const s of sky) {
            ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.3 * Math.sin(time * 1.5 + s.ph)})`;
            ctx.fillRect(s.x, s.y, s.r, s.r);
          }
          for (const t of T) {
            const k = Math.min(1, t.age * 4), rem = 1 - t.age / LIFE;
            const r = t.r * k * (1 + 0.06 * Math.sin(time * 6));
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = Math.max(2, S * 0.005);
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.r * 1.35, -Math.PI / 2, -Math.PI / 2 + FLP.TAU * rem);
            ctx.stroke();
            ctx.shadowColor = '#ffd43b';
            ctx.shadowBlur = S * 0.03;
            ctx.fillStyle = '#ffd43b';
            starPath(ctx, t.x, t.y, r, Math.sin(time * 2 + t.x) * 0.15);
            ctx.fill();
            ctx.shadowBlur = 0;
          }
          for (const p of P) {
            ctx.fillStyle = `rgba(255,224,102,${p.life})`;
            starPath(ctx, p.x, p.y, S * 0.012 * p.life + 1, p.x);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.textBaseline = 'top';
          ctx.font = `700 ${Math.round(S * 0.06)}px system-ui, sans-serif`;
          if (pause > 0) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `800 ${Math.round(S * 0.16)}px system-ui, sans-serif`;
            ctx.fillText(`${score} ⭐`, w / 2, h * 0.45);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillText(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.62);
          } else {
            ctx.textAlign = 'left';
            ctx.fillText(`⭐ ${score}`, S * 0.04, S * 0.03);
            ctx.textAlign = 'right';
            ctx.fillStyle = left < 10 ? '#ff8787' : 'rgba(255,255,255,0.9)';
            ctx.fillText(`${Math.ceil(left)} s`, w - S * 0.04, S * 0.03);
          }
        },
      };
    },
  });
})();
