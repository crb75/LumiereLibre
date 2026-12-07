// Tape-taupes : des taupes sortent de leurs trous, il faut les taper avant qu'elles ne replongent.
// La partie accélère : les taupes restent moins longtemps et sortent à plusieurs. Les dorées valent 3 points.
// Parfois, c'est une licorne ou un T-rex qui sort : les taper fait perdre 2 points.
(function () {
  const FLP = window.FLP;
  const ROUND = 45, PAUSE = 8;
  const RISE = 0.2, GRACE = 0.6; // durée de sortie, puis délai avant qu'une taupe puisse être tapée
  const DAZED = 0.45; // une taupe tapée reste un instant sonnée avant de replonger
  const GOLD_CHANCE = 0.12, GOLD_POINTS = 3;
  const INTRUDER_CHANCE = 0.2, PENALTY = 2; // une sortie sur cinq est une licorne ou un T-rex
  // Images de la taupe (qui sort, puis sonnée, des étoiles autour de la tête), de la licorne et du T-rex
  // (fond détouré). cx : colonne de l'image placée au centre du trou ;
  // ground : ligne de l'image posée au niveau du trou (ce qui est dessous reste dans le trou) ;
  // unit : nombre de pixels de l'image pour un rayon de trou.
  const SPRITES = {
    taupe: { src: 'img/taupe.png', cx: 171, ground: 271, unit: 203 },
    tapee: { src: 'img/taupe-tapee.png', cx: 160, ground: 242, unit: 203 },
    licorne: { src: 'img/licorne.webp', cx: 200, ground: 335, unit: 176 },
    trex: { src: 'img/t-rex.webp', cx: 280, ground: 290, unit: 149 },
  };
  if (typeof Image !== 'undefined') {
    for (const k in SPRITES) {
      SPRITES[k].img = new Image();
      SPRITES[k].img.src = SPRITES[k].src;
    }
  }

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

      // Dessins de secours de la licorne et du T-rex, utilisés seulement si les images de img/ ne se
      // chargent pas. Outils de dessin communs à la licorne et au T-rex. Les coordonnées sont en rayons de trou,
      // à partir du centre de la tête (x, cy) ; les deux animaux sont vus de trois quarts face,
      // tournés vers la droite : on voit les deux yeux et les deux naseaux, ceux du fond plus petits.
      function pen(ctx, x, cy) {
        // la tête est remontée de 0,12 rayon pour que le museau dépasse bien du trou
        const X = (k) => x + k * R, Y = (k) => cy + (k - 0.12) * R;
        return {
          X, Y,
          // contour fermé passant par les points donnés, arrondi entre eux
          blob(pts) {
            const n = pts.length / 2;
            ctx.beginPath();
            ctx.moveTo(X((pts[0] + pts[2 * n - 2]) / 2), Y((pts[1] + pts[2 * n - 1]) / 2));
            for (let i = 0; i < n; i++) {
              const a = i * 2, b = ((i + 1) % n) * 2;
              ctx.quadraticCurveTo(X(pts[a]), Y(pts[a + 1]), X((pts[a] + pts[b]) / 2), Y((pts[a + 1] + pts[b + 1]) / 2));
            }
            ctx.closePath();
          },
          poly(pts) {
            ctx.beginPath();
            ctx.moveTo(X(pts[0]), Y(pts[1]));
            for (let i = 2; i < pts.length; i += 2) ctx.lineTo(X(pts[i]), Y(pts[i + 1]));
            ctx.closePath();
          },
          oval(kx, ky, rx, ry, rot = 0) {
            ctx.beginPath();
            ctx.ellipse(X(kx), Y(ky), R * rx, R * ry, rot, 0, FLP.TAU);
          },
          cross(kx, ky, e) {
            ctx.strokeStyle = '#1b1210';
            ctx.lineWidth = Math.max(2, R * 0.07);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(X(kx - e), Y(ky - e));
            ctx.lineTo(X(kx + e), Y(ky + e));
            ctx.moveTo(X(kx + e), Y(ky - e));
            ctx.lineTo(X(kx - e), Y(ky + e));
            ctx.stroke();
          },
        };
      }

      // Licorne : tête de cheval blanche, chanfrein clair, corne torsadée ivoire, longue crinière arc-en-ciel.
      function drawUnicorn(ctx, x, cy, hit) {
        const p = pen(ctx, x, cy), X = p.X, Y = p.Y;
        const coat = ctx.createLinearGradient(X(-0.7), Y(-0.8), X(0.8), Y(0.7));
        coat.addColorStop(0, hit ? '#ffe3e3' : '#ffffff');
        coat.addColorStop(1, hit ? '#f0b5b5' : '#c9ced7');
        const shade = 'rgba(90,98,115,0.4)';
        ctx.lineJoin = ctx.lineCap = 'round';

        // encolure
        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.moveTo(X(-0.9), Y(2));
        ctx.quadraticCurveTo(X(-1.0), Y(0.2), X(-0.5), Y(-0.5));
        ctx.lineTo(X(0.3), Y(0.4));
        ctx.quadraticCurveTo(X(0.45), Y(1.2), X(0.45), Y(2));
        ctx.closePath();
        ctx.fill();

        // oreille du fond, plus petite
        ctx.fillStyle = hit ? '#f0b5b5' : '#d5d9e0';
        p.blob([0.26, -0.66, 0.5, -1.1, 0.46, -0.6]);
        ctx.fill();
        // corne, plantée au milieu du front
        const horn = ctx.createLinearGradient(X(0.05), Y(-0.7), X(0.28), Y(-1.65));
        horn.addColorStop(0, '#d2ac4e');
        horn.addColorStop(1, '#fff6d6');
        ctx.fillStyle = horn;
        p.poly([-0.08, -0.7, 0.28, -1.66, 0.2, -0.68]);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,112,30,0.7)';
        ctx.lineWidth = Math.max(1, R * 0.025);
        ctx.beginPath();
        for (let i = 1; i <= 5; i++) {
          const k = i / 6.2, hw = 0.14 * (1 - k), mx = 0.06 + 0.22 * k, my = -0.69 - 0.97 * k;
          ctx.moveTo(X(mx - hw), Y(my + 0.02));
          ctx.lineTo(X(mx + hw), Y(my - 0.07));
        }
        ctx.stroke();
        // oreille du premier plan
        ctx.fillStyle = coat;
        p.blob([-0.56, -0.5, -0.56, -1.22, -0.2, -0.7]);
        ctx.fill();
        ctx.fillStyle = 'rgba(214,160,170,0.7)';
        p.blob([-0.48, -0.66, -0.5, -1.05, -0.3, -0.74]);
        ctx.fill();

        // tête : front large, puis le museau qui s'avance vers la droite et vers le bas
        ctx.fillStyle = coat;
        p.blob([-0.62, -0.5, -0.2, -0.9, 0.36, -0.78, 0.56, -0.3, 0.86, 0.02, 1.0, 0.36, 0.72, 0.68, 0.36, 0.6, 0.02, 0.5, -0.5, 0.42, -0.72, 0.0]);
        ctx.fill();
        // chanfrein : bande plus claire du front au bout du nez
        ctx.fillStyle = hit ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.9)';
        p.blob([-0.02, -0.72, 0.24, -0.66, 0.74, 0.06, 0.6, 0.2, 0.2, -0.2]);
        ctx.fill();
        // bout du nez rosé, vu presque de face
        ctx.fillStyle = 'rgba(205,160,170,0.6)';
        p.oval(0.7, 0.36, 0.27, 0.24, 0.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(60,45,55,0.85)';
        p.oval(0.58, 0.3, 0.06, 0.045, 0.9); // naseau du premier plan
        ctx.fill();
        p.oval(0.86, 0.26, 0.04, 0.035, -0.6); // naseau du fond
        ctx.fill();
        // bouche, creux de la ganache, ombre sous la joue
        ctx.strokeStyle = shade;
        ctx.lineWidth = Math.max(1.5, R * 0.035);
        ctx.beginPath();
        ctx.moveTo(X(0.5), Y(0.52));
        ctx.quadraticCurveTo(X(0.72), Y(0.6), X(0.88), Y(0.48));
        ctx.moveTo(X(-0.46), Y(-0.1));
        ctx.quadraticCurveTo(X(-0.2), Y(0.1), X(-0.1), Y(0.46));
        ctx.moveTo(X(0.46), Y(-0.28));
        ctx.quadraticCurveTo(X(0.6), Y(-0.05), X(0.8), Y(0.06));
        ctx.stroke();

        // yeux : celui du premier plan grand et en amande, celui du fond plus étroit
        if (hit) {
          p.cross(-0.2, -0.28, 0.09);
          p.cross(0.38, -0.36, 0.06);
        } else {
          for (const [ex, ey, rx, ry, rot] of [[-0.2, -0.28, 0.12, 0.08, 0.25], [0.38, -0.36, 0.06, 0.07, 0.5]]) {
            ctx.fillStyle = '#2a1d1a';
            p.oval(ex, ey, rx, ry, rot);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            p.oval(ex + rx * 0.3, ey - ry * 0.3, 0.025, 0.025);
            ctx.fill();
          }
          ctx.strokeStyle = '#2a1d1a';
          ctx.lineWidth = Math.max(1, R * 0.025);
          ctx.beginPath();
          ctx.moveTo(X(-0.31), Y(-0.33));
          ctx.lineTo(X(-0.4), Y(-0.4));
          ctx.moveTo(X(-0.25), Y(-0.36));
          ctx.lineTo(X(-0.31), Y(-0.45));
          ctx.stroke();
        }

        // crinière arc-en-ciel : longues mèches ondulées sur l'encolure, toupet à gauche de la corne
        const rainbow = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#748ffc', '#da77f2'];
        ctx.lineWidth = R * 0.1;
        for (let i = 0; i < 9; i++) {
          const y0 = -0.5 + i * 0.2, x0 = -0.58 - Math.sin((i + 1) * 0.5) * 0.16;
          ctx.strokeStyle = rainbow[i % rainbow.length];
          ctx.beginPath();
          ctx.moveTo(X(x0), Y(y0));
          ctx.bezierCurveTo(X(x0 + 0.34), Y(y0 + 0.2), X(x0 - 0.1), Y(y0 + 0.62), X(x0 + 0.3), Y(y0 + 1.0));
          ctx.stroke();
        }
        [['#da77f2', 0.1, 0], ['#4dabf7', 0.08, 0.08], ['#ffd43b', 0.06, -0.08]].forEach(([c, lw, dx]) => {
          ctx.strokeStyle = c;
          ctx.lineWidth = R * lw;
          ctx.beginPath();
          ctx.moveTo(X(-0.24 + dx), Y(-0.86));
          ctx.bezierCurveTo(X(-0.1 + dx), Y(-0.74), X(-0.42 + dx), Y(-0.66), X(-0.4 + dx), Y(-0.46)); // s'arrête avant l'œil
          ctx.stroke();
        });
      }

      // T-rex : crâne massif aux deux arcades saillantes, museau qui s'avance, gueule entrouverte
      // sur des dents inégales, peau olive plus claire sur le dessus du museau et sous la gorge.
      function drawTrex(ctx, x, cy, hit) {
        const p = pen(ctx, x, cy), X = p.X, Y = p.Y;
        const skin = ctx.createLinearGradient(0, Y(-0.95), 0, Y(0.8));
        skin.addColorStop(0, hit ? '#a8b072' : '#4d5a2b');
        skin.addColorStop(0.55, hit ? '#c3c98f' : '#6f7d3c');
        skin.addColorStop(1, hit ? '#e6e2bd' : '#aaa56f');
        const dark = 'rgba(38,46,20,0.55)';
        ctx.lineJoin = ctx.lineCap = 'round';

        // cou
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.moveTo(X(-0.9), Y(2));
        ctx.quadraticCurveTo(X(-1.02), Y(0.4), X(-0.66), Y(-0.3));
        ctx.lineTo(X(0.2), Y(0.5));
        ctx.quadraticCurveTo(X(0.42), Y(1.2), X(0.45), Y(2));
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = dark;
        ctx.lineWidth = R * 0.09;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          ctx.moveTo(X(-0.9 + i * 0.02), Y(0.4 + i * 0.3));
          ctx.lineTo(X(-0.58 + i * 0.03), Y(0.56 + i * 0.3));
        }
        ctx.stroke();

        // intérieur de la gueule et langue
        ctx.fillStyle = '#5a1717';
        p.poly([-0.42, 0.08, 0.5, 0.34, 0.92, 0.26, 0.9, 0.5, 0.5, 0.56, -0.48, 0.3]);
        ctx.fill();
        ctx.fillStyle = '#b8505a';
        p.oval(0.3, 0.38, 0.4, 0.07, 0.2);
        ctx.fill();

        // mâchoire inférieure : long côté au premier plan, menton arrondi vers l'avant
        ctx.fillStyle = skin;
        p.blob([-0.66, 0.16, -0.2, 0.3, 0.5, 0.5, 0.92, 0.44, 0.94, 0.66, 0.5, 0.8, -0.2, 0.7, -0.66, 0.5]);
        ctx.fill();

        // dents du bas, puis crâne, puis dents du haut par-dessus
        const teeth = (ax, ay, bx, by, lens, dir) => {
          ctx.fillStyle = '#f1e9cc';
          ctx.beginPath();
          lens.forEach((len, i) => {
            const k0 = i / lens.length, k1 = (i + 0.8) / lens.length, km = (i + 0.4) / lens.length;
            ctx.moveTo(X(ax + (bx - ax) * k0), Y(ay + (by - ay) * k0));
            ctx.lineTo(X(ax + (bx - ax) * km), Y(ay + (by - ay) * km + dir * len));
            ctx.lineTo(X(ax + (bx - ax) * k1), Y(ay + (by - ay) * k1));
          });
          ctx.fill();
        };
        teeth(-0.3, 0.3, 0.5, 0.52, [0.1, 0.12, 0.09, 0.12, 0.1, 0.11, 0.09], -1);
        teeth(0.5, 0.52, 0.9, 0.46, [0.09, 0.08, 0.07], -1);

        ctx.fillStyle = skin;
        p.blob([-0.74, -0.2, -0.56, -0.74, -0.22, -0.98, 0.08, -0.7, 0.4, -0.9, 0.66, -0.5, 0.94, -0.12, 1.08, 0.1, 0.94, 0.3, 0.52, 0.38, -0.4, 0.1, -0.74, 0.12]);
        ctx.fill();
        teeth(-0.3, 0.1, 0.5, 0.33, [0.17, 0.13, 0.2, 0.12, 0.18, 0.14, 0.19, 0.12], 1);
        teeth(0.5, 0.33, 0.92, 0.27, [0.15, 0.12, 0.13, 0.09], 1);

        // dessus du museau, plus clair : c'est lui qui donne le trois quarts
        ctx.fillStyle = hit ? 'rgba(255,255,255,0.28)' : 'rgba(190,196,130,0.38)';
        p.blob([0.02, -0.6, 0.3, -0.62, 0.9, -0.08, 0.98, 0.1, 0.7, 0.14, 0.2, -0.2]);
        ctx.fill();
        // flanc de la tête, plus sombre, sous la ligne de la joue
        ctx.fillStyle = 'rgba(38,46,20,0.22)';
        p.blob([-0.68, -0.1, -0.2, -0.2, 0.5, 0.2, 0.48, 0.34, -0.4, 0.08]);
        ctx.fill();

        // creux derrière l'œil, naseaux, commissure, lèvre
        ctx.fillStyle = dark;
        p.oval(-0.54, -0.3, 0.1, 0.15, 0.3);
        ctx.fill();
        p.oval(0.74, -0.02, 0.055, 0.035, 0.6);
        ctx.fill();
        p.oval(0.95, 0.04, 0.035, 0.03, -0.4);
        ctx.fill();
        ctx.strokeStyle = dark;
        ctx.lineWidth = R * 0.04;
        ctx.beginPath();
        ctx.moveTo(X(-0.4), Y(0.1));
        ctx.quadraticCurveTo(X(-0.58), Y(0.1), X(-0.64), Y(0.22));
        ctx.stroke();
        // écailles
        ctx.beginPath();
        for (const [dx, dy] of [[0.36, -0.36], [0.54, -0.2], [0.7, -0.26], [0.84, -0.14], [0.1, -0.34], [-0.02, -0.12], [0.26, -0.06], [-0.4, -0.72], [0.36, -0.72], [-0.1, 0.52], [0.24, 0.62], [0.62, 0.64]]) {
          ctx.moveTo(X(dx) + R * 0.03, Y(dy));
          ctx.arc(X(dx), Y(dy), R * 0.03, 0, FLP.TAU);
        }
        ctx.fill();

        // yeux ambrés à pupille fendue, enfoncés sous les arcades ; celui du fond est plus petit
        if (hit) {
          p.cross(-0.24, -0.56, 0.09);
          p.cross(0.36, -0.56, 0.06);
        } else {
          for (const [ex, ey, k] of [[-0.24, -0.56, 1], [0.36, -0.56, 0.7]]) {
            ctx.fillStyle = '#e8a41c';
            p.oval(ex, ey, 0.1 * k, 0.08 * k);
            ctx.fill();
            ctx.fillStyle = '#120b06';
            p.oval(ex + 0.01, ey, 0.025 * k, 0.075 * k);
            ctx.fill();
          }
        }
        ctx.strokeStyle = hit ? '#8d9560' : '#333d1c';
        ctx.lineWidth = R * 0.08;
        ctx.beginPath();
        ctx.moveTo(X(-0.46), Y(-0.64));
        ctx.quadraticCurveTo(X(-0.24), Y(-0.76), X(-0.06), Y(-0.58));
        ctx.moveTo(X(0.22), Y(-0.6));
        ctx.quadraticCurveTo(X(0.38), Y(-0.72), X(0.5), Y(-0.6));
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
          const sp = SPRITES[m.kind], img = sp.img;
          if (img && img.complete && img.naturalWidth) {
            // l'image monte du trou : seule la partie au-dessus de sa ligne `ground` en dépasse
            const k = R / sp.unit, rise = (1 - m.up) * sp.ground * k;
            if (hit) {
              if ('filter' in ctx) ctx.filter = 'grayscale(1) brightness(1.25)';
              else ctx.globalAlpha = 0.6;
            }
            ctx.drawImage(img, x - sp.cx * k, y - sp.ground * k + rise, img.naturalWidth * k, img.naturalHeight * k);
          } else (m.kind === 'licorne' ? drawUnicorn : drawTrex)(ctx, x, cy, hit); // image absente : dessin de secours
          ctx.restore();
          return;
        }
        const sp = SPRITES[hit ? 'tapee' : 'taupe'];
        if (sp.img && sp.img.complete && sp.img.naturalWidth) {
          const k = R / sp.unit, rise = (1 - m.up) * sp.ground * k;
          if (m.gold) {
            // taupe dorée : halo, et pelage viré à l'or là où le navigateur sait filtrer
            ctx.shadowColor = '#ffe066';
            ctx.shadowBlur = S * 0.03;
            if ('filter' in ctx) ctx.filter = 'sepia(1) saturate(3.5) brightness(1.3)';
          }
          ctx.drawImage(sp.img, x - sp.cx * k, y - sp.ground * k + rise, sp.img.naturalWidth * k, sp.img.naturalHeight * k);
          ctx.restore();
          return;
        }
        // image absente : dessin de secours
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
              if (m.t > DAZED) m.up = Math.max(0, m.up - dt * 4);
              if (m.t > DAZED + 0.3) hide(o);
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
