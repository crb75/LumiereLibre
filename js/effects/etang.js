// Étang : des poissons nagent tranquillement et fuient quand on s'approche.
(function () {
  const FLP = window.FLP;
  const PALETTES = [
    ['#f4f1ea', '#e8590c'],
    ['#f08c00', '#f4f1ea'],
    ['#f4f1ea', '#c92a2a'],
    ['#e8590c', '#212529'],
    ['#ffd43b', '#f4f1ea'],
  ];
  FLP.register({
    id: 'etang',
    name: 'Étang aux poissons',
    desc: 'Approchez-vous : les poissons filent entre vos pieds.',
    icon: '🐟',
    colors: ['#0e8f7e', '#07363d'],
    surfaces: ['sol'],
    create(w, h) {
      const S = Math.min(w, h);
      const n = Math.round(FLP.clamp((w * h) / (S * S) * 8, 8, 16));
      const fish = [], rings = [];
      for (let i = 0; i < n; i++) {
        fish.push({
          x: FLP.rand(w), y: FLP.rand(h), a: FLP.rand(FLP.TAU), sp: 0, ph: FLP.rand(FLP.TAU),
          s: S * FLP.rand(0.045, 0.075), pal: PALETTES[i % PALETTES.length], turn: 0, fear: 0,
        });
      }

      const bg = document.createElement('canvas');
      bg.width = w;
      bg.height = h;
      const b = bg.getContext('2d');
      const gr = b.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.6);
      gr.addColorStop(0, '#15a08d');
      gr.addColorStop(1, '#06303a');
      b.fillStyle = gr;
      b.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        b.fillStyle = `rgba(20,50,45,${FLP.rand(0.15, 0.4)})`;
        b.beginPath();
        b.ellipse(FLP.rand(w), FLP.rand(h), S * FLP.rand(0.01, 0.035), S * FLP.rand(0.008, 0.025), FLP.rand(3), 0, FLP.TAU);
        b.fill();
      }

      const R = 0.11; // rayon de perception (fraction de la plus petite dimension)
      let ringAcc = 0;

      return {
        update(dt, m) {
          ringAcc += dt;
          if (ringAcc > 0.12) {
            ringAcc = 0;
            let k = 0;
            m.forEachHit((nx, ny) => {
              if (rings.length < 40 && Math.random() < 0.06 && k++ < 2) rings.push({ x: nx * w, y: ny * h, t: 0 });
            });
          }
          for (let i = rings.length - 1; i >= 0; i--) {
            rings[i].t += dt;
            if (rings[i].t > 1.2) rings.splice(i, 1);
          }

          for (const f of fish) {
            // menace : somme des directions où un mouvement est perçu autour du poisson
            let tx = 0, ty = 0;
            for (let k = 0; k < 8; k++) {
              const a = (k * FLP.TAU) / 8, cx = Math.cos(a), cy = Math.sin(a);
              const v = m.sample((f.x + cx * S * R) / w, (f.y + cy * S * R) / h) + m.sample((f.x + cx * S * R * 0.45) / w, (f.y + cy * S * R * 0.45) / h);
              tx += cx * v;
              ty += cy * v;
            }
            const here = m.sample(f.x / w, f.y / h);
            if (here > 0.3 || Math.hypot(tx, ty) > 0.3) {
              f.fear = 1;
              if (Math.hypot(tx, ty) > 0.05) {
                const want = Math.atan2(-ty, -tx);
                let d = want - f.a;
                d = Math.atan2(Math.sin(d), Math.cos(d));
                f.a += d * Math.min(1, dt * 10);
              }
            } else {
              f.fear = Math.max(0, f.fear - dt * 0.8);
              f.turn += FLP.rand(-1, 1) * dt * 2;
              f.turn *= Math.exp(-dt * 0.8);
              f.a += f.turn * dt;
            }
            const target = S * (0.06 + 0.5 * f.fear);
            f.sp += (target - f.sp) * Math.min(1, dt * 6);
            f.x += Math.cos(f.a) * f.sp * dt;
            f.y += Math.sin(f.a) * f.sp * dt;
            f.ph += dt * (4 + (f.sp / S) * 40);
            const mg = f.s * 2.5;
            if (f.x < -mg) f.x = w + mg;
            if (f.x > w + mg) f.x = -mg;
            if (f.y < -mg) f.y = h + mg;
            if (f.y > h + mg) f.y = -mg;
          }
        },
        draw(ctx) {
          ctx.drawImage(bg, 0, 0);
          for (const f of fish) {
            const s = f.s, wag = Math.sin(f.ph) * 0.4;
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.rotate(f.a);
            // ombre portée
            ctx.fillStyle = 'rgba(0,20,25,0.25)';
            ctx.beginPath();
            ctx.ellipse(s * 0.1, s * 0.25, s, s * 0.3, 0, 0, FLP.TAU);
            ctx.fill();
            // nageoires
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.beginPath();
            ctx.ellipse(s * 0.25, -s * 0.33, s * 0.3, s * 0.12, -0.7, 0, FLP.TAU);
            ctx.ellipse(s * 0.25, s * 0.33, s * 0.3, s * 0.12, 0.7, 0, FLP.TAU);
            ctx.fill();
            // queue
            ctx.save();
            ctx.translate(-s * 0.85, 0);
            ctx.rotate(wag);
            ctx.fillStyle = f.pal[1];
            ctx.beginPath();
            ctx.moveTo(s * 0.1, 0);
            ctx.quadraticCurveTo(-s * 0.45, -s * 0.4, -s * 0.75, -s * 0.32);
            ctx.lineTo(-s * 0.5, 0);
            ctx.lineTo(-s * 0.75, s * 0.32);
            ctx.quadraticCurveTo(-s * 0.45, s * 0.4, s * 0.1, 0);
            ctx.fill();
            ctx.restore();
            // corps
            ctx.fillStyle = f.pal[0];
            ctx.beginPath();
            ctx.ellipse(0, 0, s, s * 0.3, 0, 0, FLP.TAU);
            ctx.fill();
            ctx.fillStyle = f.pal[1];
            ctx.beginPath();
            ctx.ellipse(s * 0.3, -s * 0.02, s * 0.3, s * 0.2, 0.2, 0, FLP.TAU);
            ctx.ellipse(-s * 0.4, s * 0.04, s * 0.26, s * 0.16, -0.2, 0, FLP.TAU);
            ctx.fill();
            // yeux
            ctx.fillStyle = '#111';
            ctx.beginPath();
            ctx.arc(s * 0.72, -s * 0.14, s * 0.045, 0, FLP.TAU);
            ctx.arc(s * 0.72, s * 0.14, s * 0.045, 0, FLP.TAU);
            ctx.fill();
            ctx.restore();
          }
          ctx.lineWidth = Math.max(1.5, S * 0.003);
          for (const r of rings) {
            ctx.strokeStyle = `rgba(220,255,250,${0.5 * (1 - r.t / 1.2)})`;
            ctx.beginPath();
            ctx.arc(r.x, r.y, S * 0.02 + r.t * S * 0.08, 0, FLP.TAU);
            ctx.stroke();
          }
        },
      };
    },
  });
})();
