// Le traîneau du Père Noël : le sol est fait de toits de couleur, chacun avec sa cheminée. Le traîneau
// passe en haut de l'image et lâche un cadeau pour un toit, annoncé par sa couleur : il faut s'y trouver
// quand le cadeau arrive. À partir du niveau 2, il lâche parfois un morceau de charbon : il faut alors
// quitter ce toit. Les toits sont grands : il suffit de savoir sur lequel se trouvent les pieds, ce qui
// convient à un suivi lent ou un peu décalé (joueurs coupés par le cadre).
(function () {
  const FLP = window.FLP;
  const LIVES = 5, OVER_TIME = 8, PER_LEVEL = 4;
  // chaque couleur a aussi son signe, pour qui distingue mal les couleurs
  const ROOFS = [
    { name: 'ROUGE', sym: '●', hue: 355, sat: 62 },
    { name: 'VERT', sym: '▲', hue: 135, sat: 55 },
    { name: 'BLEU', sym: '■', hue: 215, sat: 62 },
    { name: 'JAUNE', sym: '★', hue: 50, sat: 70 },
    { name: 'VIOLET', sym: '◆', hue: 282, sat: 50 },
    { name: 'BLANC', sym: '✚', hue: 210, sat: 6 },
  ];

  FLP.register({
    id: 'traineau',
    name: 'Le traîneau du Père Noël',
    desc: 'Soyez sur le toit de la bonne couleur quand le cadeau tombe.',
    icon: '🛷',
    colors: ['#c92a2a', '#101a3a'],
    surfaces: ['sol'],
    limbs: true, // seuls les pieds comptent
    create(w, h) {
      const S = Math.min(w, h), TOP = S * 0.2, GIFT = S * 0.085;
      const FLY = TOP * 0.27; // hauteur de vol du traîneau : la moitié haute du ciel, l'annonce occupe le bas
      // Sans la reconnaissance de pose, la caméra prend pour un mouvement ce qui change sur l'image. On
      // n'écoute donc rien juste après un changement de toits (BLIND), et rien ne bouge alors sur les
      // toits pendant la chute : le cadeau reste dans le ciel, où il rapetisse, et le cercle qui marque la
      // cheminée visée ne se resserre pas (voir draw).
      const BLIND = 0.4 + FLP.settings.persist;
      const roofs = document.createElement('canvas');
      roofs.width = w;
      roofs.height = h;
      const rc = roofs.getContext('2d');
      const stars = [];
      for (let i = 0; i < 50; i++) stars.push({ x: FLP.rand(w), y: FLP.rand(TOP * 0.9), r: FLP.rand(0.8, 2.2), a: FLP.rand(0.3, 0.75) });
      // Images faites une fois pour toutes, puis recopiées : dessiner un émoji comme du texte à chaque
      // image est lent (surtout sous Android), plus encore quand sa taille change sans cesse.
      const picture = (px, paint) => {
        const c = document.createElement('canvas');
        c.width = c.height = Math.max(8, Math.round(px));
        const k = c.getContext('2d');
        k.textAlign = 'center';
        k.textBaseline = 'middle';
        paint(k, c.width);
        return c;
      };
      const emoji = (px, text) => picture(px, (k, n) => {
        k.font = `${Math.round(n * 0.78)}px system-ui, sans-serif`;
        k.fillStyle = '#fff';
        k.fillText(text, n / 2, n * 0.54);
      });
      const sleigh = emoji(TOP * 0.5, '🛷'), deer = emoji(TOP * 0.5, '🦌'), present = emoji(GIFT * 2.2, '🎁');
      const coal = picture(GIFT * 2.2, (k, n) => {
        k.fillStyle = '#111';
        k.strokeStyle = '#9aa0a6';
        k.lineWidth = Math.max(1.5, n * 0.03);
        for (const [ox, oy, r] of [[-0.17, 0.06, 0.27], [0.14, 0.09, 0.25], [0, -0.12, 0.27]]) {
          k.beginPath();
          k.arc(n / 2 + ox * n, n / 2 + oy * n, r * n, 0, FLP.TAU);
          k.fill();
          k.stroke();
        }
      });
      const hud = document.createElement('canvas'); // le ciel et ses textes (voir draw)
      hud.width = w;
      hud.height = Math.ceil(TOP);
      let hudKey = '';

      const Z = [], P = []; // toits, étincelles
      let level = 1, lives = LIVES, score = 0, best = 0, time = 0;
      let phase = 'wait', timer = 0, blind = 0, quiet = 0, pose = false, gift = null, note = null;

      // temps laissé pour rejoindre le toit annoncé : 3 s au premier niveau, puis de moins en moins, jusqu'à 1,5 s
      const fallTime = () => Math.max(1.5, 3 - 0.25 * (level - 1));

      // Découpe le sol en toits (2 × 2, puis 3 × 2 à partir du niveau 3) et tire leurs couleurs au sort.
      function build() {
        const cols = level >= 3 ? 3 : 2, rows = 2, gap = S * 0.012;
        const zw = (w - gap * (cols + 1)) / cols, zh = (h - TOP - gap * (rows + 1)) / rows;
        const order = ROOFS.slice(0, cols * rows).sort(() => Math.random() - 0.5);
        Z.length = 0;
        rc.fillStyle = '#0a0d18';
        rc.fillRect(0, 0, w, h);
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const col = order[r * cols + c], x = gap + c * (zw + gap), y = TOP + gap + r * (zh + gap);
            Z.push({ x, y, w: zw, h: zh, cx: x + zw / 2, cy: y + zh / 2, col, seen: -9 });
            // le toit : tuiles sombres de la couleur, un peu de neige sur le faîte
            rc.fillStyle = `hsl(${col.hue},${col.sat}%,${col.sat < 10 ? 42 : 27}%)`;
            rc.fillRect(x, y, zw, zh);
            rc.save();
            rc.beginPath();
            rc.rect(x, y, zw, zh);
            rc.clip();
            rc.strokeStyle = 'rgba(0,0,0,0.28)';
            rc.lineWidth = Math.max(1.5, S * 0.004);
            const th = S * 0.05, tw = S * 0.075;
            for (let j = 0, yy = y + th; yy < y + zh + th; yy += th, j++) {
              rc.beginPath();
              for (let xx = x - (j % 2 ? tw / 2 : 0); xx < x + zw + tw; xx += tw) {
                rc.moveTo(xx, yy - th);
                rc.quadraticCurveTo(xx + tw / 2, yy + th * 0.25, xx + tw, yy - th);
              }
              rc.stroke();
            }
            rc.fillStyle = 'rgba(235,242,250,0.8)';
            rc.beginPath();
            rc.moveTo(x, y);
            for (let xx = x; xx <= x + zw + 1; xx += zw / 12) rc.quadraticCurveTo(xx + zw / 24, y + S * 0.03, xx + zw / 12, y + S * 0.012);
            rc.lineTo(x + zw, y);
            rc.closePath();
            rc.fill();
            // le signe de la couleur, dans les coins
            rc.fillStyle = `hsla(${col.hue},${col.sat}%,78%,0.6)`;
            rc.font = `${Math.round(S * 0.07)}px system-ui, sans-serif`;
            rc.textAlign = 'center';
            rc.textBaseline = 'middle';
            for (const [ux, uy] of [[0.12, 0.2], [0.88, 0.2], [0.12, 0.84], [0.88, 0.84]]) rc.fillText(col.sym, x + zw * ux, y + zh * uy);
            rc.restore();
            // la cheminée, au milieu : briques et conduit noir
            const cs = S * 0.075, bx = x + zw / 2 - cs, by = y + zh / 2 - cs;
            rc.fillStyle = '#8a4433';
            rc.fillRect(bx, by, cs * 2, cs * 2);
            rc.strokeStyle = 'rgba(40,15,10,0.7)';
            rc.lineWidth = Math.max(1, S * 0.003);
            for (let j = 1; j < 4; j++) {
              rc.beginPath();
              rc.moveTo(bx, by + (cs * 2 * j) / 4);
              rc.lineTo(bx + cs * 2, by + (cs * 2 * j) / 4);
              rc.stroke();
            }
            rc.strokeRect(bx, by, cs * 2, cs * 2);
            rc.fillStyle = '#0c0a0a';
            rc.fillRect(bx + cs * 0.4, by + cs * 0.4, cs * 1.2, cs * 1.2);
          }
        blind = BLIND;
      }

      function reset() {
        level = 1;
        lives = LIVES;
        score = 0;
        phase = 'wait';
        gift = null;
        build();
      }

      // le traîneau va et vient entre les vies, à gauche, et le niveau, à droite
      const sleighX = () => w * (0.5 + 0.24 * Math.sin(time * 0.45));

      function drop() {
        const zone = Z[Math.floor(Math.random() * Z.length)];
        gift = { zone, coal: level >= 2 && Math.random() < 0.22, t: 0, T: fallTime(), x0: sleighX(), y0: FLY };
        phase = 'fall';
        FLP.sound.play(gift.coal ? 200 : 700, 0.25, gift.coal ? 'sawtooth' : 'triangle', 0.14, gift.coal ? 0.6 : 0.5);
      }

      function burst(x, y, hue, n) {
        for (let i = 0; i < n; i++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.08, 0.4);
          P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, hue });
        }
      }

      function land() {
        const z = gift.zone, here = time - z.seen < (pose ? 0.35 : 1);
        if (gift.coal) {
          if (here) {
            lives--;
            note = { text: 'Du charbon !', t: 1.6, bad: true };
            FLP.sound.play(140, 0.4, 'sawtooth', 0.2, 0.5);
            burst(z.cx, z.cy, 0, 14);
          } else {
            note = { text: 'Bien esquivé !', t: 1.2 };
            FLP.sound.play(520, 0.12, 'triangle', 0.1, 1.2);
          }
        } else if (here) {
          score++;
          note = { text: 'Livré !', t: 1.2 };
          FLP.sound.play(784, 0.14, 'triangle', 0.18, 1);
          FLP.sound.play(1175, 0.3, 'triangle', 0.14, 1.2);
          burst(z.cx, z.cy, z.col.hue, 24);
        } else {
          lives--;
          note = { text: 'Raté !', t: 1.6, bad: true };
          FLP.sound.play(180, 0.35, 'square', 0.14, 0.5);
        }
        gift = null;
        if (lives <= 0) {
          best = Math.max(best, score);
          phase = 'over';
          timer = OVER_TIME;
          return;
        }
        phase = 'gap';
        timer = 1.1;
        // tous les quatre cadeaux livrés : niveau suivant, et les toits changent de couleur
        const next = 1 + Math.floor(score / PER_LEVEL);
        if (next > level) {
          level = next;
          build();
          timer = 2.2;
          note = { text: `Niveau ${level}`, t: 2.2 };
          FLP.sound.play(660, 0.3, 'triangle', 0.16, 1.5);
        }
      }

      build();

      return {
        update(dt, m) {
          time += dt;
          pose = !!m.limbPose;
          if (blind > 0) blind -= dt;
          if (note && (note.t -= dt) <= 0) note = null;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.3;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (phase === 'over') {
            timer -= dt;
            if (timer <= 0) reset();
            return;
          }
          // sur quels toits y a-t-il des pieds ? (cellules de détection, à l'écart des bords du toit)
          const g = m.grid, gw = m.gw, gh = m.gh;
          let moving = 0;
          for (const z of Z) z.n = 0;
          for (let y = 0; y < gh; y++)
            for (let x = 0; x < gw; x++) {
              if (g[y * gw + x] < 0.5) continue;
              const X = ((x + 0.5) / gw) * w, Y = ((y + 0.5) / gh) * h;
              if (Y < TOP) continue;
              moving++;
              for (const z of Z) if (X > z.x + z.w * 0.06 && X < z.x + z.w * 0.94 && Y > z.y + z.h * 0.06 && Y < z.y + z.h * 0.94) z.n++;
            }
          if (blind <= 0) for (const z of Z) if (z.n >= 2) z.seen = time;
          // personne : le traîneau attend, puis la partie repart de zéro pour les prochains joueurs
          quiet = moving && blind <= 0 ? 0 : quiet + dt;
          if (quiet > 40 && (score || lives < LIVES)) reset();

          if (phase === 'wait') {
            if (quiet === 0) {
              phase = 'gap';
              timer = 2;
            }
          } else if (phase === 'gap') {
            timer -= dt;
            if (quiet > 8) phase = 'wait';
            else if (timer <= 0 && blind <= 0) drop();
          } else if (phase === 'fall') {
            gift.t += dt;
            if (gift.t >= gift.T) land();
          }
        },

        draw(ctx) {
          ctx.drawImage(roofs, 0, 0);
          // Le ciel, en haut, avec les vies, le score, le niveau et l'annonce : tout cela ne change que de
          // temps en temps. Il est donc dessiné une fois dans une image gardée en mémoire, et recopié
          // ensuite. Écrire ces textes ombrés à chaque image, émojis compris, faisait saccader le jeu.
          const says = phase === 'over' ? '' : gift ? (gift.coal ? 'c' : 'g') + gift.zone.col.name : phase === 'wait' ? 'w' : note ? 'n' + note.text : '';
          const key = `${lives}|${score}|${level}|${says}`;
          if (key !== hudKey) {
            hudKey = key;
            const k = hud.getContext('2d'), fs = Math.round(TOP * 0.26), SAY = TOP * 0.68; // SAY : hauteur des messages
            const sky = k.createLinearGradient(0, 0, 0, TOP);
            sky.addColorStop(0, '#070b22');
            sky.addColorStop(1, '#131c44');
            k.shadowBlur = 0;
            k.fillStyle = sky;
            k.fillRect(0, 0, w, TOP);
            for (const st of stars) {
              k.fillStyle = `rgba(255,255,255,${st.a})`;
              k.fillRect(st.x, st.y, st.r, st.r);
            }
            k.shadowColor = 'rgba(0,0,0,0.85)';
            k.shadowBlur = fs * 0.3;
            k.textBaseline = 'middle';
            k.font = `700 ${fs}px system-ui, sans-serif`;
            k.textAlign = 'left';
            k.fillStyle = '#ff6b6b';
            k.fillText('♥'.repeat(Math.max(0, lives)), S * 0.03, TOP * 0.25);
            k.fillStyle = '#fff';
            k.fillText(`🎁 ${score}`, S * 0.03, SAY);
            k.textAlign = 'right';
            k.fillText(`Niveau ${level}`, w - S * 0.03, TOP * 0.25);
            k.textAlign = 'center';
            k.font = `800 ${Math.round(TOP * 0.3)}px system-ui, sans-serif`;
            if (says && gift) {
              const c = gift.zone.col;
              k.fillStyle = `hsl(${c.hue},${Math.max(c.sat, 10) + 25}%,${c.sat < 10 ? 92 : 72}%)`;
              k.fillText(gift.coal ? `Charbon sur le toit ${c.name} ${c.sym} : écartez-vous !` : `Cadeau pour le toit ${c.name} ${c.sym}`, w / 2, SAY);
            } else if (says === 'w') {
              k.fillStyle = '#fff';
              k.fillText('Montez sur les toits !', w / 2, SAY);
            } else if (says) {
              k.fillStyle = note.bad ? '#ff8787' : '#b2f2bb';
              k.fillText(note.text, w / 2, SAY);
            }
          }
          ctx.drawImage(hud, 0, 0);
          // le traîneau et son renne : des images faites une fois, tournées vers là où ils vont
          const sx = sleighX(), dir = Math.cos(time * 0.45) >= 0 ? 1 : -1, es = TOP * 0.42;
          ctx.drawImage(sleigh, sx - es / 2, FLY - es / 2, es, es);
          ctx.drawImage(deer, sx + dir * TOP * 0.44 - es / 2, FLY * 0.92 - es / 2, es, es);

          if (gift) {
            const z = gift.zone, u = FLP.clamp(gift.t / gift.T, 0, 1);
            // sans la pose, le cadeau ne survole pas les toits (voir BLIND) : il tombe sur place, dans le ciel
            const v = pose ? u : 0;
            const x = gift.x0 + (z.cx - gift.x0) * v, y = gift.y0 + (z.cy - gift.y0) * v;
            // l'endroit où il va tomber : un cercle sur la cheminée, qui se resserre
            ctx.strokeStyle = gift.coal ? 'rgba(255,255,255,0.75)' : `hsla(${z.col.hue},90%,75%,0.9)`;
            ctx.lineWidth = Math.max(2, S * 0.006);
            ctx.beginPath();
            ctx.arc(z.cx, z.cy, GIFT * (1.55 - 0.75 * v), 0, FLP.TAU);
            ctx.stroke();
            // le cadeau tombe du ciel : il rapetisse en s'éloignant de nous
            const size = GIFT * (pose ? 1.1 - 0.4 * u : 0.9 - 0.6 * u) * 1.7;
            ctx.drawImage(gift.coal ? coal : present, x - size / 2, y - size / 2, size, size);
            // temps qu'il reste avant l'arrivée
            const bw = w * 0.26, bh = Math.max(5, TOP * 0.05), bx = (w - bw) / 2, by = TOP * 0.89;
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = gift.coal ? '#ced4da' : '#ffe066';
            ctx.fillRect(bx, by, bw * (1 - u), bh);
          }
          for (const p of P) {
            ctx.fillStyle = `hsla(${p.hue},100%,72%,${p.life})`;
            const r = S * 0.01 * p.life + 1;
            ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
          }
          if (phase === 'over') {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#fff';
            ctx.font = `800 ${Math.round(S * 0.13)}px system-ui, sans-serif`;
            ctx.fillText(String(score), w / 2 - S * 0.07, h * 0.42);
            ctx.drawImage(present, w / 2 + S * 0.01, h * 0.42 - S * 0.075, S * 0.15, S * 0.15);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillText(`Cadeaux livrés : ${score}  ·  Record : ${best}  ·  Nouvelle partie dans ${Math.max(1, Math.ceil(timer))} s`, w / 2, h * 0.6);
          }
        },
      };
    },
  });
})();
