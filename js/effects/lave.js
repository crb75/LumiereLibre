// Le sol est de la lave : il faut rester sur les pierres, poser le pied dans la lave coûte une vie.
// Seuls les pieds comptent (voir motion.limbs) : le haut du corps peut dépasser sur la lave.
// Déroulement : phase calme (le sol refroidit, de nouvelles pierres émergent, compte à rebours)
// puis phase lave. À partir du niveau 2, des pierres s'enfoncent en cours de manche.
(function () {
  const FLP = window.FLP;
  const SAFE_TIME = 6, LAVA_TIME = 12, OVER_TIME = 8, LIVES = 5;
  // Une pierre protège un peu au-delà de son bord dessiné : le point qui situe un pied est en son milieu,
  // le talon ou la pointe peuvent dépasser.
  const EDGE = 1.2;
  const DWELL = 0.15; // durée (s) qu'un pied posé doit passer dans la lave pour brûler

  FLP.register({
    id: 'lave',
    name: 'Le sol est de la lave',
    desc: 'Restez sur les pierres : le moindre pas dans la lave brûle !',
    icon: '🌋',
    colors: ['#e8590c', '#3b0a05'],
    surfaces: ['sol'],
    limbs: true, // seuls les pieds comptent
    create(w, h) {
      const S = Math.min(w, h);
      const SW = 160, SH = Math.max(8, Math.round((160 * h) / w));
      const cv = document.createElement('canvas');
      cv.width = SW;
      cv.height = SH;
      const c = cv.getContext('2d');
      const img = c.createImageData(SW, SH);
      const px = img.data;

      const stones = [], P = [];
      let phase = 'safe', tPhase = SAFE_TIME + 2, level = 1, lives = LIVES, best = 0;
      let heat = 0, invuln = 0, flash = 0, time = 0, sinkIn = 0, quiet = 0, lastTick = 0;
      let pose = false, dwell = 0; // la reconnaissance de pose commande-t-elle le jeu ? temps passé dans la lave

      const scaleOf = (st) => (st.state === 'up' ? Math.min(1, st.t / 0.6) : st.state === 'sink' ? Math.min(1, st.t / 0.4) : 1);
      // Une pierre doit porter les deux pieds d'un joueur. Un enregistrement réel (touche J) montrait des
      // pieds écartés de 15 % de la largeur de l'image, soit 0,27 fois sa hauteur, pour un joueur debout
      // sans bouger : c'était plus que le diamètre protégé des pierres d'alors (rayon 0,15, puis jusqu'à
      // 0,09), sur lesquelles on brûlait donc en se tenant bien dessus. Le rayon ne descend plus sous 0,15.
      const stoneRadius = () => S * Math.max(0.15, 0.2 - 0.006 * level);
      const stoneCount = () => Math.max(3, 4 - Math.floor(level / 4));

      function place(r) {
        let bestPos = null, bestGap = -Infinity;
        for (let k = 0; k < 150; k++) {
          const x = FLP.rand(r * 1.05, w - r * 1.05), y = FLP.rand(r * 1.05 + S * 0.08, h - r * 1.05);
          let gap = Infinity;
          for (const o of stones) if (o.state !== 'sink') gap = Math.min(gap, Math.hypot(o.x - x, o.y - y) - (o.r + r) * 1.12);
          if (gap > 0) return [x, y];
          if (gap > bestGap) {
            bestGap = gap;
            bestPos = [x, y];
          }
        }
        return bestPos;
      }

      function addStone() {
        const r = stoneRadius() * FLP.rand(0.9, 1.1);
        const [x, y] = place(r);
        const shape = [];
        for (let i = 0; i < 12; i++) shape.push(FLP.rand(0.88, 1.05));
        stones.push({ x, y, r, shape, rot: FLP.rand(FLP.TAU), state: 'up', t: 0, tone: FLP.rand(0.85, 1.1) });
      }

      function newLayout() {
        for (const st of stones) {
          st.t = st.state === 'sink' ? Math.min(st.t, 0.4) : 0.4;
          st.state = 'sink';
        }
        const n = stoneCount();
        for (let i = 0; i < n; i++) addStone();
      }

      function reset() {
        level = 1;
        lives = LIVES;
        phase = 'safe';
        tPhase = SAFE_TIME + 2;
        quiet = dwell = 0;
        newLayout();
      }

      function isSafe(x, y) {
        for (const st of stones) {
          const sc = scaleOf(st);
          if (sc > 0.5 && Math.hypot(st.x - x, st.y - y) < st.r * sc * EDGE) return true;
        }
        return false;
      }

      function burn(x, y) {
        lives--;
        invuln = 2;
        flash = 1;
        FLP.sound.play(220, 0.45, 'sawtooth', 0.2, 0.3);
        for (let i = 0; i < 26; i++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.5);
          P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
        }
        if (lives <= 0) {
          best = Math.max(best, level - 1);
          phase = 'over';
          tPhase = OVER_TIME;
        }
      }

      newLayout();

      return {
        update(dt, m) {
          time += dt;
          invuln = Math.max(0, invuln - dt);
          flash = Math.max(0, flash - dt * 1.5);
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.4;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          for (let i = stones.length - 1; i >= 0; i--) {
            const st = stones[i];
            if (st.state === 'up') {
              st.t += dt;
              if (st.t >= 0.6) st.state = 'solid';
            } else if (st.state === 'sink') {
              st.t -= dt;
              if (st.t <= 0) stones.splice(i, 1);
            }
          }
          heat += ((phase === 'safe' ? 0 : 1) - heat) * Math.min(1, dt * 2.5);

          // Un pied brûle si son point exact (le point rouge de visée) est hors de toute pierre, s'il est
          // posé, et s'il y reste un court instant (DWELL). Le disque de cellules allumé autour de chaque
          // pied servait auparavant de test : il déborde de la pierre dès que le joueur n'est pas en son
          // centre, et un seul squelette mal placé par le modèle suffisait à brûler.
          // Sans la reconnaissance de pose, la lave ne brûle pas (un message le signale) : la caméra ne voit
          // alors que ce qui bouge, y compris la lave projetée, les pierres qui émergent ou clignotent, et
          // les jambes entières d'un joueur. Un enregistrement réel montrait une centaine de cellules
          // « pieds » en permanence dans ce mode, alors que trois hors d'une pierre coûtaient une vie.
          pose = !!m.limbPose;
          let hot = false, hx = 0, hy = 0;
          if (pose) {
            for (const t of m.tracked) {
              if (!t.planted || t.x < 0 || t.x >= 1 || t.y < 0 || t.y >= 1) continue; // en l'air, ou hors de l'image
              if (isSafe(t.x * w, t.y * h)) continue;
              hot = true;
              hx = t.x * w;
              hy = t.y * h;
            }
          }
          dwell = hot ? dwell + dt : 0;
          let moving = 0;
          const g = m.grid;
          for (let i = 0; i < g.length; i++) if (g[i] >= 0.5) moving++;
          // personne depuis longtemps : on revient au niveau 1 pour les prochains joueurs
          quiet = moving ? 0 : quiet + dt;
          if (quiet > 40 && phase !== 'over' && (level > 1 || lives < LIVES)) reset();

          tPhase -= dt;
          if (phase === 'safe') {
            const s = Math.ceil(tPhase);
            if (s <= 3 && s >= 1 && s !== lastTick) {
              lastTick = s;
              FLP.sound.play(440, 0.1, 'square', 0.08);
            }
            if (tPhase <= 0) {
              phase = 'lava';
              tPhase = LAVA_TIME;
              lastTick = 0;
              sinkIn = Math.max(2.5, 6 - level * 0.4);
              FLP.sound.play(140, 0.6, 'sawtooth', 0.15, 2.5);
            }
          } else if (phase === 'lava') {
            if (invuln <= 0 && dwell >= DWELL) burn(hx, hy);
            if (phase === 'lava' && level >= 2) {
              sinkIn -= dt;
              const solid = stones.filter((st) => st.state === 'solid');
              if (sinkIn <= 0 && solid.length > 1 && tPhase > 3.5) {
                const st = solid[Math.floor(Math.random() * solid.length)];
                st.state = 'sink';
                st.t = 2.8; // clignote avant de disparaître : le temps de sauter ailleurs
                addStone();
                sinkIn = Math.max(2.5, 6 - level * 0.4);
              }
            }
            if (phase === 'lava' && tPhase <= 0) {
              level++;
              phase = 'safe';
              tPhase = SAFE_TIME;
              FLP.sound.play(660, 0.3, 'triangle', 0.2, 1.5);
              newLayout();
            }
          } else if (tPhase <= 0) {
            reset();
          }
        },

        draw(ctx) {
          // lave : plasma basse résolution, veines brillantes ; refroidie pendant la phase calme
          const t = time, cx = SW / 2, cy = SH / 2;
          for (let y = 0; y < SH; y++) {
            const wy = Math.sin(y * 0.13 - t * 0.8);
            for (let x = 0; x < SW; x++) {
              const v = Math.sin(x * 0.11 + t) + wy + Math.sin((x + y) * 0.07 + t * 0.5) + Math.sin(Math.hypot(x - cx, y - cy) * 0.12 - t * 1.1);
              let k = 1 - Math.abs(Math.sin(v * 1.3)) * 1.6;
              if (k < 0) k = 0;
              const o = (y * SW + x) * 4;
              const cr = 30 + 30 * k, cg = 22 + 8 * k, cb = 22;
              px[o] = cr + (150 + 105 * k - cr) * heat;
              px[o + 1] = cg + (28 + 180 * k * k - cg) * heat;
              px[o + 2] = cb + (6 + 30 * k * k * k - cb) * heat;
              px[o + 3] = 255;
            }
          }
          c.putImageData(img, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(cv, 0, 0, w, h);

          // pierres
          ctx.lineJoin = 'round';
          for (const st of stones) {
            const sc = scaleOf(st);
            if (sc <= 0) continue;
            const warn = st.state === 'sink' && st.t > 0.4;
            const blink = warn ? 0.55 + 0.45 * Math.sin(time * 16) : 1;
            ctx.beginPath();
            const nv = st.shape.length;
            for (let i = 0; i < nv; i++) {
              const a = st.rot + (i / nv) * FLP.TAU, rr = st.r * sc * st.shape[i];
              ctx.lineTo(st.x + Math.cos(a) * rr, st.y + Math.sin(a) * rr);
            }
            ctx.closePath();
            const gr = ctx.createRadialGradient(st.x - st.r * 0.25, st.y - st.r * 0.25, st.r * 0.1, st.x, st.y, st.r * 1.05);
            const l = 62 * st.tone;
            gr.addColorStop(0, warn ? `hsl(12,45%,${l * blink}%)` : `hsl(215,12%,${l}%)`);
            gr.addColorStop(1, warn ? `hsl(8,50%,${l * 0.5 * blink}%)` : `hsl(215,14%,${l * 0.55}%)`);
            ctx.shadowColor = `rgba(255,140,30,${0.9 * heat})`;
            ctx.shadowBlur = S * 0.035;
            ctx.fillStyle = gr;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.lineWidth = Math.max(2, S * 0.006);
            ctx.strokeStyle = 'rgba(20,16,16,0.7)';
            ctx.stroke();
          }

          for (const p of P) {
            ctx.fillStyle = `rgba(255,${(120 + 120 * p.life) | 0},40,${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.012 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          if (flash > 0) {
            ctx.fillStyle = `rgba(255,40,0,${flash * 0.55})`;
            ctx.fillRect(0, 0, w, h);
          }

          // affichage
          const fs = Math.round(S * 0.055);
          ctx.textBaseline = 'top';
          ctx.font = `700 ${fs}px system-ui, sans-serif`;
          ctx.shadowColor = 'rgba(0,0,0,0.8)';
          ctx.shadowBlur = fs * 0.3;
          ctx.textAlign = 'left';
          ctx.fillStyle = '#ff6b6b';
          ctx.fillText('♥'.repeat(Math.max(0, lives)), S * 0.04, S * 0.025);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#fff';
          ctx.fillText(`Niveau ${level}`, w - S * 0.04, S * 0.025);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (phase === 'safe') {
            ctx.font = `800 ${Math.round(S * 0.2)}px system-ui, sans-serif`;
            ctx.fillStyle = tPhase <= 3 ? '#ffa94d' : '#fff';
            ctx.fillText(String(Math.max(1, Math.ceil(tPhase))), w / 2, h * 0.45);
            ctx.font = `700 ${Math.round(S * 0.05)}px system-ui, sans-serif`;
            ctx.fillStyle = '#fff';
            ctx.fillText('La lave arrive : montez sur les pierres !', w / 2, h * 0.68);
          } else if (phase === 'over') {
            ctx.font = `800 ${Math.round(S * 0.15)}px system-ui, sans-serif`;
            ctx.fillStyle = '#fff';
            ctx.fillText('Brûlé !', w / 2, h * 0.42);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillText(`Manches réussies : ${level - 1}  ·  Record : ${best}  ·  Nouvelle partie dans ${Math.max(1, Math.ceil(tPhase))} s`, w / 2, h * 0.6);
          }
          if (!pose && phase !== 'over') {
            ctx.font = `700 ${Math.round(S * 0.032)}px system-ui, sans-serif`;
            ctx.fillStyle = '#fff';
            ctx.fillText('Sans reconnaissance de pose, la lave ne brûle pas', w / 2, h - S * 0.05);
          }
          ctx.shadowBlur = 0;
          if (phase === 'lava') {
            // jauge de temps restant
            const bw = w * 0.3, bh = Math.max(6, S * 0.014), bx = (w - bw) / 2, by = S * 0.04;
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = '#ffe066';
            ctx.fillRect(bx, by, bw * FLP.clamp(tPhase / LAVA_TIME, 0, 1), bh);
          }
        },
      };
    },
  });
})();
