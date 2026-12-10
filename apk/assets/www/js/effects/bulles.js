// Bulles : des bulles flottent, on les éclate en les touchant.
(function () {
  const FLP = window.FLP;
  FLP.register({
    id: 'bulles',
    name: 'Bulles',
    desc: 'Éclatez un maximum de bulles !',
    icon: '🫧',
    colors: ['#7c4ddb', '#1b1147'],
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    create(w, h, opts) {
      const wall = !!opts && opts.surface === 'mur'; // au mur, les bulles montent comme dans l'air
      const S = Math.min(w, h);
      const count = Math.round(FLP.clamp((w * h) / (S * S) * 9, 8, 18));
      const B = [], P = [];
      let score = 0, time = 0;

      function spawn(b, first) {
        b.r = S * FLP.rand(0.05, 0.1);
        b.x = FLP.rand(b.r, w - b.r);
        b.y = FLP.rand(b.r, h - b.r);
        const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.03, 0.08);
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
        if (wall) {
          b.vx *= 0.4;
          b.vy = -S * FLP.rand(0.06, 0.14);
          if (!first) b.y = h + b.r;
        }
        b.hue = FLP.rand(360);
        b.age = 0;
        b.wait = 0;
        b.ph = FLP.rand(FLP.TAU);
        return b;
      }
      for (let i = 0; i < count; i++) B.push(spawn({}, true));

      function touched(m, b) {
        const k = b.r * 0.55;
        return (
          m.sample(b.x / w, b.y / h) > 0.4 ||
          m.sample((b.x - k) / w, b.y / h) > 0.4 ||
          m.sample((b.x + k) / w, b.y / h) > 0.4 ||
          m.sample(b.x / w, (b.y - k) / h) > 0.4 ||
          m.sample(b.x / w, (b.y + k) / h) > 0.4
        );
      }

      return {
        update(dt, m) {
          time += dt;
          for (const b of B) {
            if (b.wait > 0) {
              b.wait -= dt;
              if (b.wait <= 0) spawn(b);
              continue;
            }
            b.age += dt;
            b.x += (b.vx + Math.sin(time * 1.3 + b.ph) * S * 0.015) * dt;
            b.y += (b.vy + Math.cos(time * 1.1 + b.ph) * S * 0.015) * dt;
            if (b.x < b.r && b.vx < 0) b.vx = -b.vx;
            if (b.x > w - b.r && b.vx > 0) b.vx = -b.vx;
            if (wall) {
              if (b.y < -b.r) spawn(b);
            } else {
              if (b.y < b.r && b.vy < 0) b.vy = -b.vy;
              if (b.y > h - b.r && b.vy > 0) b.vy = -b.vy;
            }
            if (b.age > 0.7 && b.y < h && touched(m, b)) {
              score++;
              b.wait = FLP.rand(0.6, 1.8);
              FLP.sound.play(FLP.rand(500, 900), 0.12, 'sine', 0.18, 2.2);
              for (let i = 0; i < 14; i++) {
                const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.4);
                P.push({ x: b.x + Math.cos(a) * b.r * 0.8, y: b.y + Math.sin(a) * b.r * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, hue: b.hue });
              }
            }
          }
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 2;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
        },
        draw(ctx) {
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#231557');
          bg.addColorStop(1, '#0c0a2a');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          for (const b of B) {
            if (b.wait > 0) continue;
            const r = b.r * Math.min(1, b.age * 2.5);
            const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.35, r * 0.05, b.x, b.y, r);
            g.addColorStop(0, `hsla(${b.hue},90%,92%,0.85)`);
            g.addColorStop(0.25, `hsla(${b.hue},85%,70%,0.35)`);
            g.addColorStop(0.85, `hsla(${b.hue + 40},85%,60%,0.3)`);
            g.addColorStop(1, `hsla(${b.hue + 80},95%,80%,0.9)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, r, 0, FLP.TAU);
            ctx.fill();
          }
          for (const p of P) {
            ctx.fillStyle = `hsla(${p.hue},95%,80%,${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.008 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = `700 ${Math.round(S * 0.07)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(String(score), w / 2, S * 0.03);
        },
      };
    },
  });
})();
