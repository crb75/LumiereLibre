// Traces dans la neige : le sol est couvert de neige fraîche, où chaque passage laisse une trace que la
// neige qui tombe recouvre peu à peu. Des cadeaux y sont enfouis : on les déterre en piétinant dessus.
// Effet d'ambiance : il réagit à tout le corps, sans reconnaissance de pose.
(function () {
  const FLP = window.FLP;
  const FILL = 0.25; // la neige se redépose par petites couches, tous les quarts de seconde
  const DIG = 0.7; // temps de piétinement (s) pour déterrer un cadeau
  const BURIED = ['🎁', '🎁', '🎁', '🍬', '🔔', '⭐', '🧸', '🍪'];

  FLP.register({
    id: 'neige',
    name: 'Traces dans la neige',
    desc: 'Marchez dans la neige fraîche : des cadeaux y sont enfouis.',
    icon: '❄️',
    colors: ['#9db8d9', '#1c2b45'],
    surfaces: ['sol'],
    create(w, h) {
      const S = Math.min(w, h);
      const make = (cw, ch) => {
        const c = document.createElement('canvas');
        c.width = Math.max(2, Math.round(cw));
        c.height = Math.max(2, Math.round(ch));
        return c;
      };

      // le sol gelé, sous la neige
      const ground = make(w, h), g = ground.getContext('2d');
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      gr.addColorStop(0, '#26364f');
      gr.addColorStop(1, '#121a2b');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const x = Math.random() * w, y = Math.random() * h, l = S * FLP.rand(0.004, 0.014), a = FLP.rand(FLP.TAU);
        g.strokeStyle = `rgba(${150 + (Math.random() * 60) | 0},${170 + (Math.random() * 50) | 0},210,${FLP.rand(0.05, 0.16)})`;
        g.lineWidth = FLP.rand(1, 2.5);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }

      // La couche de neige, à demi-résolution : opaque là où la neige est intacte, percée là où l'on a
      // marché. `fresh` est la neige neuve, qui sert à la redéposer. Elle est d'un blanc bleuté assez
      // doux : une image trop claire gêne la caméra.
      const K = 0.5, sw = Math.round(w * K), sh = Math.round(h * K);
      const fresh = make(sw, sh), f = fresh.getContext('2d');
      f.fillStyle = '#b4c6da';
      f.fillRect(0, 0, sw, sh);
      for (let i = 0; i < 2600; i++) {
        const x = Math.random() * sw, y = Math.random() * sh, r = FLP.rand(1, 5) * (sw / 960);
        f.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${FLP.rand(0.05, 0.22)})` : `rgba(110,135,170,${FLP.rand(0.04, 0.14)})`;
        f.beginPath();
        f.arc(x, y, r, 0, FLP.TAU);
        f.fill();
      }
      const snow = make(sw, sh), s = snow.getContext('2d');
      s.drawImage(fresh, 0, 0);

      // l'empreinte : un disque flou qui retire la neige
      const R = Math.max(6, Math.round(S * K * 0.03));
      const dent = make(R * 2, R * 2), d = dent.getContext('2d');
      const dg = d.createRadialGradient(R, R, 0, R, R, R);
      dg.addColorStop(0, 'rgba(0,0,0,0.85)');
      dg.addColorStop(0.55, 'rgba(0,0,0,0.5)');
      dg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = dg;
      d.fillRect(0, 0, R * 2, R * 2);

      const flakes = [];
      for (let i = 0; i < 70; i++) flakes.push({ x: FLP.rand(w), y: FLP.rand(h), r: S * FLP.rand(0.0015, 0.004), v: FLP.rand(0.5, 1.2), ph: FLP.rand(FLP.TAU) });

      const T = [], P = []; // cadeaux enfouis, étincelles
      let time = 0, fillIn = FILL, spawnIn = 4, count = 0, quiet = 0;

      function bury() {
        const m = S * 0.12;
        for (let tries = 0; tries < 20; tries++) {
          const x = FLP.rand(m, w - m), y = FLP.rand(m, h - m);
          if (!T.every((t) => Math.hypot(t.x - x, t.y - y) > S * 0.3)) continue;
          T.push({ x, y, what: BURIED[Math.floor(Math.random() * BURIED.length)], dug: 0, out: 0, wink: FLP.rand(2, 5) });
          // la neige est remise au-dessus : le cadeau est enfoui même si l'on vient de marcher là
          s.save();
          s.beginPath();
          s.arc(x * K, y * K, S * K * 0.075, 0, FLP.TAU);
          s.clip();
          s.drawImage(fresh, 0, 0);
          s.restore();
          return;
        }
      }

      return {
        update(dt, m) {
          time += dt;
          // les traces : chaque cellule où quelque chose bouge retire de la neige
          let moving = 0;
          s.globalCompositeOperation = 'destination-out';
          m.forEachHit((nx, ny) => {
            moving++;
            s.drawImage(dent, nx * sw - R + FLP.rand(-R, R) * 0.3, ny * sh - R + FLP.rand(-R, R) * 0.3);
          });
          s.globalCompositeOperation = 'source-over';
          // la neige retombe : une fine couche à intervalles réguliers (une couche par image serait trop
          // mince pour s'additionner)
          fillIn -= dt;
          if (fillIn <= 0) {
            fillIn = FILL;
            s.globalAlpha = 0.03;
            s.drawImage(fresh, 0, 0);
            s.globalAlpha = 1;
          }
          for (const fl of flakes) {
            fl.y += S * 0.02 * fl.v * dt;
            fl.x += S * 0.012 * Math.sin(time * 0.7 + fl.ph) * dt;
            if (fl.y > h) (fl.y = 0), (fl.x = FLP.rand(w));
          }
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.3;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          // personne depuis longtemps : le compteur repart de zéro pour les prochains promeneurs
          quiet = moving ? 0 : quiet + dt;
          if (quiet > 60) count = 0;

          spawnIn -= dt;
          if (spawnIn <= 0) {
            if (T.filter((t) => !t.out).length < 3) bury();
            spawnIn = FLP.rand(6, 12);
          }
          for (let i = T.length - 1; i >= 0; i--) {
            const t = T[i];
            if (t.out) {
              t.out += dt;
              if (t.out > 1.6) T.splice(i, 1);
              continue;
            }
            t.wink -= dt;
            if (t.wink < -0.6) t.wink = FLP.rand(3, 7);
            const k = S * 0.03, nx = t.x / w, ny = t.y / h;
            if (m.sample(nx, ny) > 0.35 || m.sample((t.x - k) / w, ny) > 0.35 || m.sample((t.x + k) / w, ny) > 0.35 || m.sample(nx, (t.y - k) / h) > 0.35 || m.sample(nx, (t.y + k) / h) > 0.35) t.dug += dt;
            if (t.dug >= DIG) {
              t.out = 0.001;
              count++;
              FLP.sound.play(660, 0.15, 'triangle', 0.18, 1.5);
              FLP.sound.play(990, 0.3, 'triangle', 0.12, 1.3);
              for (let j = 0; j < 20; j++) {
                const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.08, 0.35);
                P.push({ x: t.x, y: t.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
              }
            }
          }
        },

        draw(ctx) {
          ctx.drawImage(ground, 0, 0);
          // les cadeaux enfouis sont posés sur le sol : on ne les voit qu'à travers les traces
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          ctx.font = `${Math.round(S * 0.075)}px system-ui, sans-serif`;
          for (const t of T) if (!t.out) ctx.fillText(t.what, t.x, t.y);
          // la neige, qui porte une ombre dans les traces pour leur donner du creux
          ctx.shadowColor = 'rgba(0,5,25,0.55)';
          ctx.shadowBlur = S * 0.008;
          ctx.shadowOffsetY = S * 0.004;
          ctx.drawImage(snow, 0, 0, w, h);
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          for (const t of T) {
            if (t.out) {
              // le cadeau déterré sort de la neige et s'efface
              const u = Math.min(1, t.out / 1.6);
              ctx.globalAlpha = 1 - u * u;
              ctx.font = `${Math.round(S * 0.075 * (1 + u * 0.9))}px system-ui, sans-serif`;
              ctx.fillStyle = '#fff';
              ctx.fillText(t.what, t.x, t.y - S * 0.05 * u);
              ctx.globalAlpha = 1;
            } else if (t.wink < 0) {
              // un bref scintillement trahit de temps en temps l'endroit
              const u = Math.sin((-t.wink / 0.6) * Math.PI), r = S * 0.022 * u;
              ctx.strokeStyle = `rgba(255,255,255,${0.9 * u})`;
              ctx.lineWidth = Math.max(1.5, S * 0.003);
              ctx.beginPath();
              ctx.moveTo(t.x - r, t.y);
              ctx.lineTo(t.x + r, t.y);
              ctx.moveTo(t.x, t.y - r);
              ctx.lineTo(t.x, t.y + r);
              ctx.stroke();
            }
          }
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          for (const fl of flakes) {
            ctx.beginPath();
            ctx.arc(fl.x, fl.y, fl.r, 0, FLP.TAU);
            ctx.fill();
          }
          for (const p of P) {
            ctx.fillStyle = `rgba(255,236,150,${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.009 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          if (count) {
            ctx.textAlign = 'left';
            ctx.font = `700 ${Math.round(S * 0.05)}px system-ui, sans-serif`;
            ctx.shadowColor = 'rgba(0,0,0,0.6)';
            ctx.shadowBlur = S * 0.012;
            ctx.fillStyle = '#fff';
            ctx.fillText(`🎁 ${count}`, S * 0.04, S * 0.055);
            ctx.shadowBlur = 0;
          }
        },
      };
    },
  });
})();
