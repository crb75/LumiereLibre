// Briques de lumière : des briques tombent dans un puits, une ligne complète disparaît.
// Le puits lui-même n'est pas sensible : on joue en bougeant sur quatre grandes dalles
// (gauche, droite, tourner, lâcher) placées autour, ce qui permet de jouer à plusieurs.
(function () {
  const FLP = window.FLP;
  const COLS = 8, ROWS = 14, PAUSE = 8;
  const PER_LEVEL = 5; // lignes à compléter pour passer au niveau suivant
  const POINTS = [0, 100, 300, 500, 800];
  const CLEAR_T = 0.4; // durée de l'éclat d'une ligne complétée
  const ON = 0.5, OFF = 0.25; // seuils d'activité pour appuyer / relâcher une dalle
  // n : côté de la boîte dans laquelle la brique tourne ; c : cases occupées
  const SHAPES = [
    { n: 4, rgb: '102,217,232', c: [[0, 1], [1, 1], [2, 1], [3, 1]] },
    { n: 2, rgb: '255,224,102', c: [[0, 0], [1, 0], [0, 1], [1, 1]] },
    { n: 3, rgb: '218,119,242', c: [[1, 0], [0, 1], [1, 1], [2, 1]] },
    { n: 3, rgb: '140,233,154', c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
    { n: 3, rgb: '255,135,135', c: [[0, 0], [1, 0], [1, 1], [2, 1]] },
    { n: 3, rgb: '116,143,252', c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
    { n: 3, rgb: '255,169,77', c: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  ];
  // first : délai avant la première répétition, repeat : intervalle ensuite (0 = pas de répétition)
  const ACTIONS = {
    left: { icon: '←', label: 'Gauche', first: 0.55, repeat: 0.35 },
    right: { icon: '→', label: 'Droite', first: 0.55, repeat: 0.35 },
    turn: { icon: '↻', label: 'Tourner', first: 0.9, repeat: 0.8 },
    drop: { icon: '↓', label: 'Lâcher', first: 0, repeat: 0 },
  };

  FLP.register({
    id: 'briques',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Briques de lumière',
    desc: 'Guidez les briques qui tombent depuis les dalles et complétez des lignes.',
    icon: '🧱',
    colors: ['#7950f2', '#0b1026'],
    create(w, h) {
      const S = Math.min(w, h);
      const pad = S * 0.03;
      const horiz = w >= h;
      // Paysage : puits au centre, deux dalles de chaque côté. Portrait : puits en haut, dalles en bas.
      const cell = Math.floor(horiz ? Math.min((h * 0.94) / ROWS, (w * 0.4) / COLS) : Math.min((w * 0.6) / COLS, (h * 0.7) / ROWS));
      const ww = cell * COLS, wh = cell * ROWS;
      const ox = Math.round((w - ww) / 2), oy = Math.round(horiz ? (h - wh) / 2 : pad);
      const side = ox - 2 * pad; // largeur utile à côté du puits
      let infoL, infoR;
      const buttons = [];
      const addBtn = (id, x, y, bw, bh) => buttons.push({ id, x, y, w: bw, h: bh, on: false, held: 0, next: 0, glow: 0, kick: 0 });
      if (horiz) {
        const ih = h * 0.2, by = pad + ih + pad, bh = (h - by - 2 * pad) / 2;
        infoL = { x: pad, y: pad, w: side, h: ih };
        infoR = { x: w - pad - side, y: pad, w: side, h: ih };
        addBtn('turn', pad, by, side, bh);
        addBtn('left', pad, by + bh + pad, side, bh);
        addBtn('drop', w - pad - side, by, side, bh);
        addBtn('right', w - pad - side, by + bh + pad, side, bh);
      } else {
        const by = oy + wh + pad, bh = h - by - pad, bw = (w - 5 * pad) / 4;
        infoL = { x: pad, y: oy, w: side, h: wh * 0.3 };
        infoR = { x: w - pad - side, y: oy, w: side, h: wh * 0.3 };
        ['left', 'turn', 'drop', 'right'].forEach((id, i) => addBtn(id, pad + i * (bw + pad), by, bw, bh));
      }

      const grid = []; // grid[y][x] : indice de forme + 1, ou 0
      const P = [];
      let bag = [], cur = null, nextShape = 0, clearing = null;
      let score = 0, lines = 0, level = 1, best = 0, pause = 0, time = 0, fallT = 0, spawnT = 0;

      function draw7() {
        if (!bag.length) {
          bag = SHAPES.map((_, i) => i);
          for (let i = bag.length - 1; i > 0; i--) {
            const j = Math.floor(FLP.rand(i + 1));
            [bag[i], bag[j]] = [bag[j], bag[i]];
          }
        }
        return bag.pop();
      }

      function reset() {
        grid.length = 0;
        for (let y = 0; y < ROWS; y++) grid.push(new Array(COLS).fill(0));
        score = lines = 0;
        level = 1;
        bag = [];
        clearing = null;
        nextShape = draw7();
        spawn();
      }

      const fits = (cells, x, y) =>
        cells.every(([cx, cy]) => {
          const gx = x + cx, gy = y + cy;
          return gx >= 0 && gx < COLS && gy < ROWS && (gy < 0 || !grid[gy][gx]);
        });

      function spawn() {
        const s = SHAPES[nextShape];
        cur = { shape: nextShape, n: s.n, cells: s.c, x: Math.floor((COLS - s.n) / 2), y: s.n === 4 ? -1 : 0 };
        nextShape = draw7();
        fallT = 0;
        spawnT = 0.5; // « lâcher » est ignoré un instant : un seul appui ne lâche pas deux briques
        if (!fits(cur.cells, cur.x, cur.y)) gameOver();
      }

      function gameOver() {
        cur = null;
        best = Math.max(best, score);
        pause = PAUSE;
        FLP.sound.play(300, 0.6, 'triangle', 0.2, 0.3);
      }

      function move(dx) {
        if (!fits(cur.cells, cur.x + dx, cur.y)) return;
        cur.x += dx;
        FLP.sound.play(420, 0.04, 'square', 0.05);
      }

      function turn() {
        const n = cur.n, cells = cur.cells.map(([x, y]) => [n - 1 - y, x]);
        // si la rotation bute contre un bord ou une brique, on essaie en décalant d'une ou deux cases
        for (const dx of [0, -1, 1, -2, 2]) {
          if (fits(cells, cur.x + dx, cur.y)) {
            cur.cells = cells;
            cur.x += dx;
            FLP.sound.play(620, 0.05, 'square', 0.05, 1.3);
            return;
          }
        }
      }

      const landing = () => {
        let y = cur.y;
        while (fits(cur.cells, cur.x, y + 1)) y++;
        return y;
      };

      function lock() {
        const rgb = SHAPES[cur.shape].rgb;
        let above = false;
        for (const [cx, cy] of cur.cells) {
          const gx = cur.x + cx, gy = cur.y + cy;
          if (gy < 0) above = true;
          else grid[gy][gx] = cur.shape + 1;
        }
        cur = null;
        FLP.sound.play(160, 0.1, 'sine', 0.15, 0.6);
        if (above) return gameOver();
        const full = [];
        for (let y = 0; y < ROWS; y++) if (grid[y].every(Boolean)) full.push(y);
        if (!full.length) return spawn();
        clearing = { rows: full, t: CLEAR_T };
        score += POINTS[full.length] * level;
        lines += full.length;
        level = 1 + Math.floor(lines / PER_LEVEL);
        FLP.sound.play(520, 0.3, 'triangle', 0.18, 1 + full.length * 0.35);
        for (const y of full)
          for (let x = 0; x < COLS; x++)
            for (let j = 0; j < 3; j++) {
              const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.05, 0.3);
              P.push({ x: ox + (x + 0.5) * cell, y: oy + (y + 0.5) * cell, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rgb });
            }
      }

      function act(id) {
        if (!cur) return;
        if (id === 'left') move(-1);
        else if (id === 'right') move(1);
        else if (id === 'turn') turn();
        else if (spawnT <= 0) {
          cur.y = landing();
          lock();
        }
      }

      // Activité maximale sur une grille de 3 × 3 points à l'intérieur de la dalle.
      function activity(b, motion) {
        let m = 0;
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++)
            m = Math.max(m, motion.sample((b.x + b.w * (0.2 + 0.3 * i)) / w, (b.y + b.h * (0.2 + 0.3 * j)) / h));
        return m;
      }

      function readButtons(dt, motion) {
        for (const b of buttons) {
          const a = activity(b, motion), def = ACTIONS[b.id];
          let fire = false;
          if (!b.on && a > ON) {
            b.on = fire = true;
            b.held = 0;
            b.next = def.first;
          } else if (b.on && a < OFF) b.on = false;
          else if (b.on && def.repeat) {
            b.held += dt;
            if (b.held >= b.next) {
              b.next += def.repeat;
              fire = true;
            }
          }
          // l'éclairage de la dalle varie lentement : un changement brusque serait vu par la caméra
          b.glow += ((b.on ? 1 : 0) - b.glow) * Math.min(1, dt * 3);
          b.kick = Math.max(0, b.kick - dt * 3);
          if (fire && pause <= 0) {
            b.kick = 1;
            act(b.id);
          }
        }
      }

      function drawCell(ctx, x, y, size, rgb, alpha) {
        const g = size * 0.06;
        ctx.fillStyle = `rgba(${rgb},${alpha})`;
        ctx.fillRect(x + g, y + g, size - 2 * g, size - 2 * g);
        ctx.fillStyle = `rgba(255,255,255,${0.28 * alpha})`;
        ctx.fillRect(x + g, y + g, size - 2 * g, size * 0.16);
        ctx.fillStyle = `rgba(0,0,0,${0.22 * alpha})`;
        ctx.fillRect(x + g, y + size - g - size * 0.14, size - 2 * g, size * 0.14);
      }

      reset();

      return {
        update(dt, motion) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.7;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          readButtons(dt, motion);
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) reset();
            return;
          }
          if (clearing) {
            clearing.t -= dt;
            if (clearing.t <= 0) {
              for (const y of clearing.rows) {
                grid.splice(y, 1);
                grid.unshift(new Array(COLS).fill(0));
              }
              clearing = null;
              spawn();
            }
            return;
          }
          if (!cur) return;
          spawnT -= dt;
          fallT += dt;
          const step = Math.max(0.3, 1.2 - 0.1 * (level - 1));
          if (fallT >= step) {
            fallT = 0;
            if (fits(cur.cells, cur.x, cur.y + 1)) cur.y++;
            else lock();
          }
        },
        draw(ctx) {
          ctx.fillStyle = '#070b1f';
          ctx.fillRect(0, 0, w, h);

          // puits
          ctx.fillStyle = '#0d1436';
          ctx.fillRect(ox, oy, ww, wh);
          ctx.strokeStyle = 'rgba(255,255,255,0.05)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = 1; x < COLS; x++) {
            ctx.moveTo(ox + x * cell, oy);
            ctx.lineTo(ox + x * cell, oy + wh);
          }
          for (let y = 1; y < ROWS; y++) {
            ctx.moveTo(ox, oy + y * cell);
            ctx.lineTo(ox + ww, oy + y * cell);
          }
          ctx.stroke();

          const dim = pause > 0 ? 0.45 : 1;
          for (let y = 0; y < ROWS; y++)
            for (let x = 0; x < COLS; x++)
              if (grid[y][x]) drawCell(ctx, ox + x * cell, oy + y * cell, cell, SHAPES[grid[y][x] - 1].rgb, dim);
          if (clearing) {
            const k = clearing.t / CLEAR_T;
            ctx.fillStyle = `rgba(255,255,255,${0.85 * k})`;
            for (const y of clearing.rows) ctx.fillRect(ox, oy + y * cell, ww, cell);
          }
          if (cur) {
            const rgb = SHAPES[cur.shape].rgb, ly = landing();
            ctx.save();
            ctx.beginPath();
            ctx.rect(ox, oy, ww, wh);
            ctx.clip();
            // repère : là où la brique se posera
            ctx.strokeStyle = `rgba(${rgb},0.55)`;
            ctx.lineWidth = Math.max(2, cell * 0.06);
            for (const [cx, cy] of cur.cells)
              ctx.strokeRect(ox + (cur.x + cx) * cell + cell * 0.12, oy + (ly + cy) * cell + cell * 0.12, cell * 0.76, cell * 0.76);
            for (const [cx, cy] of cur.cells) drawCell(ctx, ox + (cur.x + cx) * cell, oy + (cur.y + cy) * cell, cell, rgb, 1);
            ctx.restore();
          }
          ctx.strokeStyle = 'rgba(132,94,247,0.8)';
          ctx.lineWidth = Math.max(2, S * 0.006);
          ctx.shadowColor = '#7950f2';
          ctx.shadowBlur = S * 0.02;
          ctx.strokeRect(ox, oy, ww, wh);
          ctx.shadowBlur = 0;

          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.008 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }

          // dalles de commande
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const b of buttons) {
            const def = ACTIONS[b.id], u = Math.min(b.w, b.h);
            ctx.fillStyle = `rgba(132,94,247,${0.16 + 0.22 * b.glow})`;
            ctx.strokeStyle = `rgba(177,151,252,${0.6 + 0.4 * b.glow})`;
            ctx.lineWidth = Math.max(2, S * 0.006);
            ctx.beginPath();
            ctx.roundRect(b.x, b.y, b.w, b.h, u * 0.12);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.font = `800 ${Math.round(u * (0.42 + 0.05 * b.kick))}px system-ui, sans-serif`;
            ctx.fillText(def.icon, b.x + b.w / 2, b.y + b.h * 0.44);
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.font = `600 ${Math.round(Math.min(u * 0.13, b.w * 0.16))}px system-ui, sans-serif`;
            ctx.fillText(def.label, b.x + b.w / 2, b.y + b.h * 0.82);
          }

          // score et niveau
          const fs = Math.min(infoL.h * 0.3, infoL.w * 0.2);
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
          ctx.fillText(String(score), infoL.x + infoL.w / 2, infoL.y + infoL.h * 0.32);
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.font = `600 ${Math.round(fs * 0.5)}px system-ui, sans-serif`;
          ctx.fillText(`Niveau ${level} · ${lines} ligne${lines > 1 ? 's' : ''}`, infoL.x + infoL.w / 2, infoL.y + infoL.h * 0.72);

          // brique suivante
          ctx.fillText('Suivante', infoR.x + infoR.w / 2, infoR.y + infoR.h * 0.14);
          const ns = SHAPES[nextShape];
          const mini = Math.min((infoR.h * 0.6) / 2, (infoR.w * 0.8) / 4, cell);
          let x0 = 9, x1 = 0, y0 = 9, y1 = 0;
          for (const [cx, cy] of ns.c) {
            x0 = Math.min(x0, cx);
            x1 = Math.max(x1, cx);
            y0 = Math.min(y0, cy);
            y1 = Math.max(y1, cy);
          }
          const nx = infoR.x + infoR.w / 2 - ((x0 + x1 + 1) / 2) * mini, ny = infoR.y + infoR.h * 0.62 - ((y0 + y1 + 1) / 2) * mini;
          for (const [cx, cy] of ns.c) drawCell(ctx, nx + cx * mini, ny + cy * mini, mini, ns.rgb, 1);

          if (pause > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(ox, oy, ww, wh);
            const cx = ox + ww / 2, f = ww * 0.11;
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.font = `800 ${Math.round(f)}px system-ui, sans-serif`;
            ctx.fillText('Partie terminée', cx, oy + wh * 0.34);
            ctx.font = `800 ${Math.round(f * 1.7)}px system-ui, sans-serif`;
            ctx.fillStyle = '#b197fc';
            ctx.fillText(String(score), cx, oy + wh * 0.47);
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.font = `600 ${Math.round(f * 0.55)}px system-ui, sans-serif`;
            ctx.fillText(`Record : ${best}`, cx, oy + wh * 0.58);
            ctx.fillText(`Nouvelle partie dans ${Math.ceil(pause)} s`, cx, oy + wh * 0.65);
          }
        },
      };
    },
  });
})();
