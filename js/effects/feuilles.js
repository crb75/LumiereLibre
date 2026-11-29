// Feuilles d'automne : un tapis de feuilles qui s'écartent au passage puis reviennent doucement.
(function () {
  const FLP = window.FLP;
  FLP.register({
    id: 'feuilles',
    name: "Feuilles d'automne",
    desc: 'Balayez le tapis de feuilles en marchant dessus.',
    icon: '🍂',
    colors: ['#d9730d', '#4a2a0a'],
    create(w, h, opts) {
      const wall = !!opts && opts.surface === 'mur'; // au mur, les feuilles bousculées tombent
      const S = Math.min(w, h);
      const n = Math.round(FLP.clamp((w * h) / 2600, 250, 900));
      const cols = ['#d9480f', '#e8590c', '#f08c00', '#c92a2a', '#e67700', '#f59f00', '#8f3b0a', '#b85c1e', '#d4a017'];
      const leaf = new Path2D();
      leaf.moveTo(-1, 0);
      leaf.quadraticCurveTo(0, -0.8, 1, 0);
      leaf.quadraticCurveTo(0, 0.8, -1, 0);
      const vein = new Path2D();
      vein.moveTo(-1.25, 0);
      vein.lineTo(0.85, 0);

      const L = [];
      for (let i = 0; i < n; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        L.push({ x, y, hx: x, hy: y, vx: 0, vy: 0, r: FLP.rand(FLP.TAU), vr: 0, s: S * FLP.rand(0.02, 0.04), c: cols[i % cols.length], t: 0 });
      }

      // sol : pelouse sombre pré-rendue
      const bg = document.createElement('canvas');
      bg.width = w;
      bg.height = h;
      const b = bg.getContext('2d');
      const gr = b.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      gr.addColorStop(0, '#33521f');
      gr.addColorStop(1, '#15260d');
      b.fillStyle = gr;
      b.fillRect(0, 0, w, h);
      b.lineWidth = 1.5;
      for (let i = 0; i < 2500; i++) {
        const x = Math.random() * w, y = Math.random() * h, a = FLP.rand(-2.2, -0.9), l = S * FLP.rand(0.008, 0.02);
        b.strokeStyle = `rgba(${90 + (Math.random() * 60) | 0},${140 + (Math.random() * 70) | 0},60,0.25)`;
        b.beginPath();
        b.moveTo(x, y);
        b.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        b.stroke();
      }

      const g = [0, 0];
      return {
        update(dt, m) {
          const fr = Math.exp(-2.5 * dt);
          for (const l of L) {
            const nx = l.x / w, ny = l.y / h;
            const v = m.sample(nx, ny);
            if (v > 0.35) {
              m.gradient(nx, ny, g);
              let dx = -g[0], dy = -g[1], d = Math.hypot(dx, dy);
              if (d < 0.05) {
                const a = FLP.rand(FLP.TAU);
                dx = Math.cos(a);
                dy = Math.sin(a);
                d = 1;
              }
              const F = S * 9 * dt;
              l.vx += (dx / d) * F;
              l.vy += (dy / d) * F;
              l.vr += FLP.rand(-30, 30) * dt;
              l.t = FLP.rand(3, 6);
            } else if (l.t > 0) {
              l.t -= dt;
              if (wall) {
                l.vy += S * 2.2 * dt;
                if (l.y > h + l.s * 2) {
                  // sortie par le bas : elle revient en planant depuis le haut
                  l.x = l.hx + FLP.rand(-S * 0.1, S * 0.1);
                  l.y = -l.s * 2;
                  l.vx = l.vy = 0;
                  l.t = 0;
                }
              }
            } else {
              l.vx += (l.hx - l.x) * 1.2 * dt;
              l.vy += (l.hy - l.y) * 1.2 * dt;
            }
            l.vx *= fr;
            l.vy *= fr;
            l.vr *= fr;
            l.x += l.vx * dt;
            l.y += l.vy * dt;
            l.r += l.vr * dt;
          }
        },
        draw(ctx) {
          ctx.drawImage(bg, 0, 0);
          ctx.lineWidth = 0.07;
          ctx.strokeStyle = 'rgba(40,15,0,0.45)';
          for (const l of L) {
            const c = Math.cos(l.r) * l.s, s = Math.sin(l.r) * l.s;
            ctx.setTransform(c, s, -s, c, l.x, l.y);
            ctx.fillStyle = l.c;
            ctx.fill(leaf);
            ctx.stroke(vein);
          }
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        },
      };
    },
  });
})();
