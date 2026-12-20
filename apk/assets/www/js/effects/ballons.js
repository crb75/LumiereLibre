// Le gnome et les ballons : des ballons volent en haut de l'image, un gnome de jardin, vu de dos, les perce à l'arc.
// On vise avec la main gauche (la flèche part du gnome vers cette main) et on tire en remuant la main droite.
// Un ballon noir doit être percé deux fois (il devient gris) et rapporte 3 points, un ballon arc-en-ciel
// fait perdre un point.
(function () {
  const FLP = window.FLP;
  const ROUND = 60, PAUSE = 8;
  const MAX = 8; // ballons en vol
  const RELOAD = 0.45; // délai entre deux flèches
  const SHAKE = 0.5; // vitesse de la main droite (hauteurs d'image par seconde) qui déclenche le tir
  const LIM = 0.2; // la visée reste au-dessus de l'horizon, à 0,2 radian près
  const COLORS = {
    rouge: ['#ff6b6b', '#c92a2a'],
    bleu: ['#4dabf7', '#1864ab'],
    vert: ['#69db7c', '#2b8a3e'],
    jaune: ['#ffe066', '#f08c00'],
    noir: ['#3a3d44', '#0b0b0d'],
    gris: ['#ced4da', '#6c757d'],
  };
  const PLAIN = ['rouge', 'bleu', 'vert', 'jaune'];
  const RAINBOW = ['#ff5252', '#ff9f1a', '#ffe14d', '#51cf66', '#339af0', '#b061ff'];

  // Les ballons viennent de la planche img/ballons.png (fond transparent) : sept ballons côte à côte, avec leur
  // ruban. Pour chacun : première colonne et largeur dans la planche. Le corps du ballon occupe les lignes
  // BODY_Y à BODY_Y + 2 * BODY_R. Si l'image ne se charge pas, le jeu dessine ses propres ballons.
  const SHEET = { rouge: [22, 244], bleu: [272, 245], vert: [521, 242], jaune: [766, 243], noir: [1013, 243], gris: [1260, 244], arc: [1510, 244] };
  const SHEET_Y = 225, SHEET_H = 516, BODY_Y = 229, BODY_R = 145;
  const sheet = new Image();
  sheet.src = 'img/ballons.png';

  // Les gnomes, vus de dos comme les joueurs : img/gnomejoueur1.png (bonnet rouge : le gnome du jeu à un
  // joueur, et celui de gauche en duo) et img/gnomejoueur2.png (bonnet bleu : celui de droite en duo).
  // Chaque planche (fond transparent) a trois rangées de sept poses, selon la direction du tir : vers le haut
  // à gauche, droit vers le haut, vers le haut à droite. Dans une rangée, 0 : au repos, l'arc le long du
  // corps ; 1 à 4 : il lève l'arc et bande la corde ; 5 et 6 : il lâche la corde.
  // Pour chaque pose : [colonne, ligne, largeur, hauteur, colonne du milieu des bottes] ; les bottes reposent
  // sur le bas de la pose. H : hauteur du gnome au repos, du bonnet aux bottes. hand : pour chaque rangée, la
  // main qui tient l'arc levé, par rapport aux bottes, en hauteurs de gnome : les flèches partent de là.
  // Si une image ne se charge pas, le jeu dessine ses propres gnomes, de face.
  const SHEETS = [
    {
      src: 'img/gnomejoueur1.png', H: 186, hand: [[-0.26, -0.92], [-0.215, -0.86], [0.28, -0.97]],
      rows: [
        [[449, 24, 106, 188, 508.5], [644, 37, 109, 175, 704.5], [833, 20, 113, 192, 899], [1019, 12, 116, 200, 1085.5], [1207, 15, 120, 197, 1274.5], [1395, 11, 151, 201, 1471.5], [1598, 11, 152, 201, 1671]],
        [[449, 265, 107, 186, 509], [646, 274, 108, 177, 706.5], [841, 250, 110, 201, 901], [1033, 237, 107, 214, 1091], [1226, 229, 106, 222, 1278.5], [1417, 229, 116, 222, 1473], [1611, 229, 135, 222, 1670.5]],
        [[448, 500, 109, 191, 509], [655, 503, 111, 188, 704.5], [846, 498, 114, 193, 896.5], [1032, 484, 124, 207, 1086.5], [1217, 483, 128, 208, 1275], [1404, 486, 140, 205, 1470], [1593, 481, 165, 210, 1672.5]],
      ],
    },
    {
      src: 'img/gnomejoueur2.png', H: 200, hand: [[-0.3, -0.89], [-0.225, -0.82], [0.27, -0.9]],
      rows: [
        [[341, 21, 121, 199, 408.5], [571, 36, 123, 183, 639.5], [789, 19, 129, 199, 866], [1004, 12, 135, 206, 1083], [1219, 14, 140, 204, 1300.5], [1435, 10, 171, 208, 1521.5], [1669, 10, 171, 208, 1751.5]],
        [[343, 264, 120, 200, 410.5], [575, 276, 122, 188, 643.5], [797, 253, 126, 211, 869], [1020, 244, 119, 220, 1086], [1242, 237, 122, 227, 1303], [1466, 237, 131, 227, 1526.5], [1690, 237, 151, 227, 1756]],
        [[342, 504, 121, 203, 410], [584, 510, 129, 197, 641], [805, 510, 130, 197, 862], [1022, 497, 141, 210, 1082], [1231, 500, 139, 207, 1295.5], [1440, 500, 155, 207, 1514.5], [1660, 496, 185, 211, 1752.5]],
      ],
    },
  ];
  for (const sh of SHEETS) {
    sh.img = new Image();
    sh.img.src = sh.src;
  }
  const TURN_IN = 0.35, TURN_OUT = 0.2; // écart à la verticale (radians) pour se tourner de côté, puis pour revenir
  // Les poses s'enchaînent par un fondu très bref, pour adoucir le passage d'un dessin au suivant.
  const RAISE = 0.3, LOWER = 0.5; // durée (s) pour lever l'arc, puis pour le reposer
  const TURN = 0.2; // durée (s) du fondu quand le gnome se tourne
  const FADE = 0.3; // part de chaque passage d'une pose à la suivante où les deux dessins se mêlent
  // Le tir, en secondes depuis le lâcher : la corde part (poses 4 à 5, puis 5 à 6), le gnome garde la pose,
  // puis reprend une flèche (pose 6 à 4). Le tout dure RELOAD.
  const SHOT = [0.08, 0.2, 0.27];
  const smooth = (t) => t * t * (3 - 2 * t);
  // La flèche (img/fleche.png, fond transparent), pointe en haut : colonne, ligne, largeur, hauteur.
  const ARROW = [243, 55, 237, 2041];
  const arrowImg = new Image();
  arrowImg.src = 'img/fleche.png';
  // Le décor (img/paysage.jpg), un pré sous un grand ciel bleu, un peu assombri (DIM, de 0 à 1) pour que la
  // caméra distingue mieux les joueurs. Sans l'image, le jeu garde son ciel de nuit.
  const DIM = 0.25;
  const bgImg = new Image();
  bgImg.src = 'img/paysage.jpg';
  const ok = (img) => img.complete && img.naturalWidth > 0;

  // Le même jeu en deux versions : un gnome, ou deux gnomes (duo) qui font équipe, chacun au milieu de sa
  // moitié d'image. Les deux tirent sur toute l'image et marquent pour le même score.
  const game = (duo) => ({
    id: duo ? 'ballons2' : 'ballons',
    name: duo ? 'Les gnomes et les ballons (duo)' : 'Le gnome et les ballons',
    desc: duo
      ? `À deux, chacun son gnome : ${ROUND} secondes pour percer ensemble les ballons. La main gauche vise, la main droite tire.`
      : `${ROUND} secondes pour percer les ballons : la main gauche vise, la main droite tire. Les noirs en deux flèches, pour 3 points ; pas les arc-en-ciel !`,
    icon: duo ? '🏹' : '🎈',
    colors: duo ? ['#1c7ed6', '#1b2a55'] : ['#e03131', '#1b2a55'],
    surfaces: ['mur'], // on vise et on tire avec les mains
    limbs: true,
    create(w, h) {
      const S = Math.min(w, h);
      const R = S * 0.055; // rayon d'un ballon
      // Les gnomes. gx : position ; (px, py) : point d'où partent ses flèches ; x0, x1 : la part de l'image
      // (0..1) où se tient son joueur ; aim : angle de visée ; aimId : la main gauche qu'il suit ;
      // raise : 0, arc au repos, à 1, arc levé ; dir : 0, 1, 2, il tire à gauche, droit, à droite (from : d'où il
      // se tourne, turn : avancement de 0 à 1) ; pad : sa dalle de tir, sans reconnaissance de pose.
      const padS = S * 0.23;
      const gnomes = (duo ? [0.25, 0.75] : [0.5]).map((f, i) => ({
        gx: w * f, px: 0, py: 0, x0: duo ? i * 0.5 : 0, x1: duo ? (i + 1) * 0.5 : 1,
        aim: -Math.PI / 2, aimId: 0, aimed: false, reload: 0, raise: 0, padLit: 0, dir: 1, from: 1, turn: 1, sheet: SHEETS[i],
        pad: { x: duo && i === 0 ? S * 0.04 : w - S * 0.04 - padS, y: h - S * 0.04 - padS, s: padS },
      }));
      // Le gnome en image est plus grand que le gnome dessiné, et tient son arc à bout de bras :
      // ground : ligne du sol ; G : hauteur d'un gnome.
      let ground, G, img;
      function layout() {
        img = gnomes.every((g) => ok(g.sheet.img));
        ground = h - S * (img ? 0.035 : 0.07);
        G = S * (img ? 0.3 : 0.24);
        for (const g of gnomes) {
          // le gnome se tourne du côté où il vise, et revient de face un peu plus tard, pour ne pas hésiter
          const d = g.aim + Math.PI / 2;
          const dir = Math.abs(d) > TURN_IN ? (d < 0 ? 0 : 2) : Math.abs(d) < TURN_OUT ? 1 : g.dir;
          if (dir !== g.dir && g.turn >= 1) {
            g.from = g.dir;
            g.dir = dir;
            g.turn = 0;
          }
          // la main qui tient l'arc glisse d'une pose à l'autre : le départ des flèches ne saute pas
          const a = g.sheet.hand[g.from], b = g.sheet.hand[g.dir], e = smooth(g.turn);
          g.px = img ? g.gx + (a[0] + (b[0] - a[0]) * e) * G : g.gx;
          g.py = img ? ground + (a[1] + (b[1] - a[1]) * e) * G : ground - G * 0.48;
        }
      }
      layout();
      const yMin = S * 0.1 + R, yMax = Math.min(h * 0.56, h - S * 0.43 - R); // couloir des ballons, au-dessus de l'arc
      const max = duo ? 11 : MAX;
      const stars = [], tufts = [];
      for (let i = 0; i < 70; i++) stars.push({ x: FLP.rand(w), y: FLP.rand(h * 0.75), r: FLP.rand(0.6, 1.8), ph: FLP.rand(FLP.TAU) });
      for (let i = 0; i < 60; i++) tufts.push({ x: FLP.rand(w), y: FLP.rand(h - S * 0.07, h), s: FLP.rand(0.6, 1.2) });
      const B = [], A = [], P = [], labels = [];
      let score = 0, best = 0, left = ROUND, pause = 0, time = 0, spawnIn = 0;
      let padOn = false;
      let backdrop = null; // le décor, préparé une fois à la taille de l'image

      function spawn() {
        const k = Math.random();
        const kind = k < 0.14 ? 'arc' : k < 0.34 ? 'noir' : PLAIN[Math.floor(FLP.rand(PLAIN.length))];
        B.push({
          x: FLP.rand(R * 2, w - R * 2), y: -R * 2.5, kind, a: Math.PI / 2 + FLP.rand(-0.6, 0.6), turn: 0,
          v: S * FLP.rand(0.1, 0.2), life: FLP.rand(9, 15), ph: FLP.rand(FLP.TAU), flash: 0,
        });
      }

      function burst(x, y, colors, n) {
        for (let j = 0; j < n; j++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.5);
          P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: colors[j % colors.length], rot: FLP.rand(FLP.TAU) });
        }
      }

      // une flèche touche le ballon b : renvoie true si le ballon éclate
      function pierce(b) {
        if (b.kind === 'noir') {
          b.kind = 'gris'; // percé une fois : il devient gris, et il faudra une seconde flèche
          b.flash = 1;
          burst(b.x, b.y, ['#495057', '#868e96'], 8);
          FLP.sound.play(210, 0.14, 'sine', 0.16, 0.6);
          return false;
        }
        // un ballon noir, éclaté à la seconde flèche (il est alors gris), rapporte 3 points
        const bad = b.kind === 'arc', pts = bad ? -1 : b.kind === 'gris' ? 3 : 1;
        score = Math.max(0, score + pts); // le score ne descend pas sous zéro
        burst(b.x, b.y, bad ? RAINBOW : [COLORS[b.kind][0], COLORS[b.kind][1], '#ffffff'], 18);
        labels.push({ x: b.x, y: b.y - R, text: bad ? '−1' : `+${pts}`, life: 1, bad });
        if (bad) FLP.sound.play(150, 0.35, 'sawtooth', 0.16, 0.5);
        else FLP.sound.play(950, 0.09, 'square', 0.14, 0.3);
        return true;
      }

      function fire(g) {
        if (g.reload > 0) return;
        g.reload = RELOAD;
        g.raise = 1;
        // la flèche naît à l'arc (ox, oy), pointe la première : on ne la voit qu'à mesure qu'elle le quitte
        const c = Math.cos(g.aim), s = Math.sin(g.aim), v = S * 1.7, d = img ? 0 : G * 0.6;
        const ox = g.px + c * d, oy = g.py + s * d;
        A.push({ x: ox, y: oy, ox, oy, vx: c * v, vy: s * v });
        FLP.sound.play(320, 0.12, 'triangle', 0.1, 2.4);
      }

      // Visée et tir du gnome g. Avec la reconnaissance de pose : main gauche et main droite de la personne.
      // Sans elle (ou au doigt, ou à la souris activée par la touche O) : on vise là où ça bouge, et on tire en bougeant sur la dalle « TIR ».
      // En duo, chaque gnome obéit aux mains vues dans sa moitié d'image ; il garde la main gauche qu'il
      // suit déjà, même si elle passe un instant de l'autre côté.
      function controls(dt, m, g) {
        let tx = 0, ty = 0, has = false;
        const mine = (x) => x >= g.x0 && x < g.x1;
        if (m.limbPose) {
          let hand = null, shake = 0;
          for (const t of m.tracked) {
            if (t.side === 0) {
              if (t.id === g.aimId) hand = t;
              else if (!hand && mine(t.x) && !gnomes.some((o) => o !== g && o.aimId === t.id)) hand = t;
            } else if (mine(t.x)) shake = Math.max(shake, Math.hypot(t.vx * w, t.vy * h) / S);
          }
          if (hand) {
            g.aimId = hand.id;
            tx = hand.x * w;
            ty = hand.y * h;
            has = true;
          }
          if (shake > SHAKE) fire(g);
        } else {
          const pad = g.pad;
          let n = 0, onPad = false;
          m.forEachHit((nx, ny) => {
            if (!mine(nx)) return;
            const x = nx * w, y = ny * h;
            if (x > pad.x && x < pad.x + pad.s && y > pad.y) onPad = true;
            else if (x < pad.x - R || x > pad.x + pad.s + R || y < pad.y - R) {
              tx += x;
              ty += y;
              n++;
            }
          });
          if (n) {
            tx /= n;
            ty /= n;
            has = true;
          }
          if (onPad) {
            g.padLit = 0.25;
            fire(g);
          }
        }
        g.aimed = has;
        if (!has) return;
        const dx = tx - g.px, dy = ty - g.py;
        if (Math.hypot(dx, dy) < S * 0.06) return; // main sur l'épaule du gnome : direction trop incertaine
        let a = Math.atan2(dy, dx);
        if (dy > 0) a = dx < 0 ? -Math.PI + LIM : -LIM;
        a = FLP.clamp(a, -Math.PI + LIM, -LIM);
        g.aim += (a - g.aim) * (1 - Math.exp(-dt * 14));
      }

      function drawBalloon(ctx, b) {
        if (sheet.complete && sheet.naturalWidth) {
          const [sx, sw] = SHEET[b.kind], k = R / BODY_R;
          if (b.kind === 'noir' && !ok(bgImg)) {
            // projeté sur un ciel sombre, le noir ne se voit pas : un halo clair l'en détache
            ctx.shadowColor = 'rgba(255,255,255,0.9)';
            ctx.shadowBlur = R * 0.35;
          }
          ctx.drawImage(sheet, sx, SHEET_Y, sw, SHEET_H, b.x - (sw * k) / 2, b.y - R - (BODY_Y - SHEET_Y) * k, sw * k, SHEET_H * k);
          ctx.shadowBlur = 0;
          if (b.flash > 0) {
            ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.8})`;
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, R * 0.84, R, 0, 0, FLP.TAU);
            ctx.fill();
          }
          return;
        }
        const rx = R * 0.84, ry = R, sway = Math.sin(time * 3 + b.ph) * R * 0.3;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = Math.max(1, S * 0.003);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + ry * 1.12);
        ctx.quadraticCurveTo(b.x + sway, b.y + ry * 1.6, b.x - sway * 0.5, b.y + ry * 2.2);
        ctx.stroke();
        let fill, dark;
        if (b.kind === 'arc') {
          fill = ctx.createLinearGradient(b.x - rx, b.y - ry, b.x + rx, b.y + ry);
          RAINBOW.forEach((c, i) => {
            fill.addColorStop(i / 6, c);
            fill.addColorStop((i + 1) / 6, c);
          });
          dark = RAINBOW[5];
        } else {
          fill = ctx.createRadialGradient(b.x - rx * 0.35, b.y - ry * 0.4, R * 0.1, b.x, b.y, R * 1.1);
          fill.addColorStop(0, COLORS[b.kind][0]);
          fill.addColorStop(1, COLORS[b.kind][1]);
          dark = COLORS[b.kind][1];
        }
        ctx.fillStyle = dark; // le nœud
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + ry * 0.95);
        ctx.lineTo(b.x - R * 0.14, b.y + ry * 1.16);
        ctx.lineTo(b.x + R * 0.14, b.y + ry * 1.16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, rx, ry, 0, 0, FLP.TAU);
        ctx.fill();
        if (b.kind === 'noir') {
          // projeté, le noir ne se voit pas : un liseré clair le détache du ciel
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = Math.max(2, S * 0.005);
          ctx.stroke();
        }
        if (b.flash > 0) {
          ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.8})`;
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.ellipse(b.x - rx * 0.38, b.y - ry * 0.42, rx * 0.2, ry * 0.3, -0.5, 0, FLP.TAU);
        ctx.fill();
      }

      // flèche dont la pointe est en (x, y), dirigée selon l'angle a
      function drawArrow(ctx, x, y, a) {
        ctx.save();
        ctx.translate(x, y);
        if (ok(arrowImg)) {
          const L = S * 0.13, aw = (L * ARROW[2]) / ARROW[3];
          ctx.rotate(a + Math.PI / 2); // l'image a la pointe en haut
          ctx.drawImage(arrowImg, ARROW[0], ARROW[1], ARROW[2], ARROW[3], -aw / 2, 0, aw, L);
          ctx.restore();
          return;
        }
        const L = S * 0.075;
        ctx.rotate(a);
        ctx.strokeStyle = '#e8c58a';
        ctx.lineWidth = Math.max(2, S * 0.006);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-L, 0);
        ctx.lineTo(-L * 0.12, 0);
        ctx.stroke();
        ctx.fillStyle = '#f1f3f5';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-L * 0.22, -L * 0.09);
        ctx.lineTo(-L * 0.22, L * 0.09);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ff6b6b'; // empennage
        ctx.beginPath();
        ctx.moveTo(-L, 0);
        ctx.lineTo(-L * 1.1, -L * 0.11);
        ctx.lineTo(-L * 0.82, 0);
        ctx.lineTo(-L * 1.1, L * 0.11);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Pose du gnome g : deux dessins de sa planche et le dosage du second (0 à 1), rangés dans out.
      const mixed = [0, 0, 0];
      function pose(g, out) {
        const t = RELOAD - g.reload;
        if (g.reload <= 0) {
          const v = g.raise * 4, a = Math.min(3, Math.floor(v));
          out[0] = a;
          out[1] = a + 1;
          out[2] = v - a;
        } else if (t < SHOT[0]) {
          out[0] = 4;
          out[1] = 5;
          out[2] = t / SHOT[0];
        } else if (t < SHOT[1]) {
          out[0] = 5;
          out[1] = 6;
          out[2] = (t - SHOT[0]) / (SHOT[1] - SHOT[0]);
        } else {
          out[0] = 6;
          out[1] = 4;
          out[2] = Math.max(0, (t - SHOT[2]) / (RELOAD - SHOT[2]));
        }
        return out;
      }

      function sprite(ctx, g, row, f, alpha) {
        const [sx, sy, sw, sh, cx] = g.sheet.rows[row][f], k = G / g.sheet.H;
        ctx.globalAlpha = alpha;
        ctx.drawImage(g.sheet.img, sx, sy, sw, sh, g.gx - (cx - sx) * k, ground - sh * k, sw * k, sh * k);
        ctx.globalAlpha = 1;
      }

      // Fondu entre deux dessins : au milieu, les deux sont opaques. Le corps, commun aux deux, reste
      // donc plein d'un bout à l'autre ; seuls les bras et l'arc s'effacent et apparaissent.
      // Le fondu est resserré autour du milieu (FADE) : le reste du temps, un seul dessin est affiché, net.
      // Étalé sur toute la durée, il laisserait voir deux arcs et deux bras à la fois, comme une rémanence.
      function blend(ctx, g, rowA, fA, rowB, fB, t) {
        t = FLP.clamp((t - 0.5) / FADE + 0.5, 0, 1);
        if (t < 1) sprite(ctx, g, rowA, fA, Math.min(1, 2 - 2 * t));
        if (t > 0) sprite(ctx, g, rowB, fB, Math.min(1, 2 * t));
      }

      // Le gnome en image : la pose suit le geste (il lève l'arc quand on vise, lâche la corde au tir,
      // se tourne du côté où il tire).
      function drawGnomeImage(ctx, g) {
        const [a, b, mix] = pose(g, mixed);
        if (g.turn < 1) {
          const f = mix < 0.5 ? a : b;
          blend(ctx, g, g.from, f, g.dir, f, smooth(g.turn));
        } else blend(ctx, g, g.dir, a, g.dir, b, smooth(mix));
      }

      function drawGnome(ctx, g) {
        if (img) return drawGnomeImage(ctx, g);
        const { gx, px, py, aim, reload } = g;
        const u = G; // unité : la hauteur du gnome
        const Y = (k) => ground - k * u;
        // bottes
        ctx.fillStyle = '#4a2f1b';
        ctx.beginPath();
        ctx.ellipse(gx - u * 0.11, Y(0.02), u * 0.11, u * 0.045, 0, 0, FLP.TAU);
        ctx.ellipse(gx + u * 0.11, Y(0.02), u * 0.11, u * 0.045, 0, 0, FLP.TAU);
        ctx.fill();
        // pantalon et tunique
        ctx.fillStyle = '#2f9e44';
        ctx.fillRect(gx - u * 0.14, Y(0.2), u * 0.28, u * 0.17);
        ctx.fillStyle = '#1c7ed6';
        ctx.beginPath();
        ctx.moveTo(gx - u * 0.21, Y(0.15));
        ctx.quadraticCurveTo(gx - u * 0.25, Y(0.5), gx - u * 0.13, Y(0.56));
        ctx.lineTo(gx + u * 0.13, Y(0.56));
        ctx.quadraticCurveTo(gx + u * 0.25, Y(0.5), gx + u * 0.21, Y(0.15));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#3b2a1a'; // ceinture
        ctx.fillRect(gx - u * 0.215, Y(0.27), u * 0.43, u * 0.045);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(gx - u * 0.035, Y(0.28), u * 0.07, u * 0.065);
        // tête
        ctx.fillStyle = '#f3c9a5';
        ctx.beginPath();
        ctx.arc(gx, Y(0.64), u * 0.115, 0, FLP.TAU);
        ctx.fill();
        // barbe
        ctx.fillStyle = '#f8f9fa';
        ctx.beginPath();
        ctx.moveTo(gx - u * 0.125, Y(0.64));
        ctx.quadraticCurveTo(gx - u * 0.16, Y(0.42), gx, Y(0.3));
        ctx.quadraticCurveTo(gx + u * 0.16, Y(0.42), gx + u * 0.125, Y(0.64));
        ctx.quadraticCurveTo(gx, Y(0.56), gx - u * 0.125, Y(0.64));
        ctx.fill();
        // yeux et nez
        ctx.fillStyle = '#212529';
        ctx.beginPath();
        ctx.arc(gx - u * 0.045, Y(0.67), u * 0.014, 0, FLP.TAU);
        ctx.arc(gx + u * 0.045, Y(0.67), u * 0.014, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#e8a383';
        ctx.beginPath();
        ctx.arc(gx, Y(0.62), u * 0.032, 0, FLP.TAU);
        ctx.fill();
        // bonnet pointu
        ctx.fillStyle = '#e03131';
        ctx.beginPath();
        ctx.moveTo(gx - u * 0.15, Y(0.69));
        ctx.quadraticCurveTo(gx - u * 0.07, Y(0.9), gx + u * 0.03, Y(1));
        ctx.quadraticCurveTo(gx + u * 0.08, Y(0.86), gx + u * 0.15, Y(0.69));
        ctx.quadraticCurveTo(gx, Y(0.74), gx - u * 0.15, Y(0.69));
        ctx.fill();

        // bras et arc, tournés vers la visée ; la corde se retend pendant le rechargement
        const ready = 1 - reload / RELOAD, grip = u * 0.6, br = u * 0.36, open = 1.05;
        const ex = grip - br * (1 - Math.cos(open)), ey = br * Math.sin(open); // extrémités de l'arc
        const nock = ex - u * 0.24 * ready;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(aim);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#1864ab'; // bras qui tient l'arc
        ctx.lineWidth = u * 0.06;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(grip - u * 0.03, 0);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; // corde
        ctx.lineWidth = Math.max(1, u * 0.012);
        ctx.beginPath();
        ctx.moveTo(ex, -ey);
        ctx.lineTo(nock, 0);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#b5712b'; // arc
        ctx.lineWidth = u * 0.045;
        ctx.beginPath();
        ctx.arc(grip - br, 0, br, -open, open);
        ctx.stroke();
        ctx.fillStyle = '#f3c9a5'; // main
        ctx.beginPath();
        ctx.arc(grip - u * 0.01, 0, u * 0.04, 0, FLP.TAU);
        ctx.fill();
        ctx.restore();
      }

      return {
        update(dt, m) {
          time += dt;
          layout();
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.5;
            p.vy += S * 0.9 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          for (let i = labels.length - 1; i >= 0; i--) {
            labels[i].life -= dt;
            labels[i].y -= S * 0.08 * dt;
            if (labels[i].life <= 0) labels.splice(i, 1);
          }
          for (const g of gnomes) {
            g.reload = Math.max(0, g.reload - dt);
            g.turn = Math.min(1, g.turn + dt / TURN);
            const up = pause <= 0 && (g.aimed || g.reload > 0);
            g.raise = FLP.clamp(g.raise + (up ? dt / RAISE : -dt / LOWER), 0, 1);
          }
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score = 0;
              left = ROUND;
              spawnIn = 0;
            }
            return;
          }
          left -= dt;
          if (left <= 0) {
            best = Math.max(best, score);
            pause = PAUSE;
            B.length = A.length = 0;
            FLP.sound.play(520, 0.5, 'triangle', 0.2, 0.5);
            return;
          }
          padOn = !m.limbPose;
          for (const g of gnomes) {
            g.padLit = Math.max(0, g.padLit - dt);
            controls(dt, m, g);
          }

          spawnIn -= dt;
          if (spawnIn <= 0 && B.length < max) {
            spawn();
            spawnIn = FLP.rand(0.3, 0.8) * (duo ? 0.7 : 1);
          }
          const fast = 1 + 0.6 * (1 - left / ROUND); // les ballons accélèrent un peu au fil de la partie
          for (let i = B.length - 1; i >= 0; i--) {
            const b = B[i];
            b.life -= dt;
            b.flash = Math.max(0, b.flash - dt * 3);
            if (b.life <= 0) {
              // trop vieux : il s'envole par le haut
              b.y -= S * 0.35 * dt;
              if (b.y < -R * 3) B.splice(i, 1);
              continue;
            }
            // vol erratique : le cap dérive au hasard, et le ballon rebondit sur les bords de son couloir
            b.turn += FLP.rand(-6, 6) * dt - b.turn * dt;
            b.a += b.turn * dt;
            let vx = Math.cos(b.a), vy = Math.sin(b.a);
            if ((b.x < R && vx < 0) || (b.x > w - R && vx > 0)) vx = -vx;
            if ((b.y < yMin && vy < 0) || (b.y > yMax && vy > 0)) vy = -vy;
            b.a = Math.atan2(vy, vx);
            b.x += vx * b.v * fast * dt;
            b.y += vy * b.v * fast * dt;
          }

          for (let i = A.length - 1; i >= 0; i--) {
            const a = A[i];
            const steps = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy) * dt) / (R * 0.5)));
            let gone = false;
            for (let s = 0; s < steps && !gone; s++) {
              a.x += (a.vx * dt) / steps;
              a.y += (a.vy * dt) / steps;
              for (let j = B.length - 1; j >= 0; j--) {
                const b = B[j];
                if (((a.x - b.x) / (R * 0.84)) ** 2 + ((a.y - b.y) / R) ** 2 > 1) continue;
                if (pierce(b)) B.splice(j, 1);
                gone = true; // la flèche s'arrête au premier ballon touché
                break;
              }
            }
            if (gone || a.x < -S * 0.1 || a.x > w + S * 0.1 || a.y < -S * 0.1) A.splice(i, 1);
          }
        },
        draw(ctx) {
          layout();
          if (ok(bgImg)) {
            // le paysage couvre toute l'image, calé en bas : c'est le ciel qui est rogné s'il le faut
            // Il est mis à l'échelle et assombri une seule fois : à chaque image, il n'y a plus qu'à le recopier.
            if (!backdrop) {
              backdrop = document.createElement('canvas');
              backdrop.width = w;
              backdrop.height = h;
              const c = backdrop.getContext('2d');
              const k = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
              const bw = bgImg.naturalWidth * k, bh = bgImg.naturalHeight * k;
              c.drawImage(bgImg, (w - bw) / 2, h - bh, bw, bh);
              c.fillStyle = `rgba(0,0,0,${DIM})`;
              c.fillRect(0, 0, w, h);
            }
            ctx.drawImage(backdrop, 0, 0);
          } else {
            const bg = ctx.createLinearGradient(0, 0, 0, ground);
            bg.addColorStop(0, '#111a3d');
            bg.addColorStop(1, '#2b3f7a');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, w, h);
            for (const s of stars) {
              ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.25 * Math.sin(time * 1.5 + s.ph)})`;
              ctx.fillRect(s.x, s.y, s.r, s.r);
            }
            ctx.fillStyle = '#1e5a26';
            ctx.fillRect(0, ground, w, h - ground);
            ctx.strokeStyle = '#3f8f3a';
            ctx.lineWidth = Math.max(1, S * 0.004);
            ctx.beginPath();
            for (const t of tufts) {
              const k = S * 0.018 * t.s;
              ctx.moveTo(t.x - k * 0.5, t.y);
              ctx.lineTo(t.x - k * 0.8, t.y - k);
              ctx.moveTo(t.x, t.y);
              ctx.lineTo(t.x, t.y - k * 1.3);
              ctx.moveTo(t.x + k * 0.5, t.y);
              ctx.lineTo(t.x + k * 0.8, t.y - k);
            }
            ctx.stroke();
          }

          if (padOn && pause <= 0) {
            // dalles de tir, quand la reconnaissance de pose ne commande pas le jeu
            for (const { pad, padLit } of gnomes) {
              ctx.fillStyle = padLit > 0 ? 'rgba(255,212,59,0.85)' : 'rgba(255,212,59,0.3)';
              ctx.strokeStyle = '#ffd43b';
              ctx.lineWidth = Math.max(2, S * 0.006);
              ctx.beginPath();
              ctx.rect(pad.x, pad.y, pad.s, pad.s);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#fff';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.font = `800 ${Math.round(S * 0.06)}px system-ui, sans-serif`;
              ctx.fillText('TIR', pad.x + pad.s / 2, pad.y + pad.s / 2);
            }
          }

          for (const b of B) drawBalloon(ctx, b);

          if (pause <= 0) {
            // lignes de visée en pointillés (plus discrètes quand aucune main ne vise)
            // (un trait sombre sous le trait clair : lisible sur le ciel, sans flou coûteux)
            const d0 = img ? S * 0.1 : G * 0.85;
            ctx.setLineDash([S * 0.012, S * 0.02]);
            for (const g of gnomes) {
              const c = Math.cos(g.aim), s = Math.sin(g.aim);
              ctx.beginPath();
              ctx.moveTo(g.px + c * d0, g.py + s * d0);
              ctx.lineTo(g.px + c * S * 0.55, g.py + s * S * 0.55);
              ctx.strokeStyle = `rgba(0,0,0,${g.aimed ? 0.35 : 0.12})`;
              ctx.lineWidth = Math.max(4, S * 0.009);
              ctx.stroke();
              ctx.strokeStyle = `rgba(255,255,255,${g.aimed ? 0.85 : 0.3})`;
              ctx.lineWidth = Math.max(2, S * 0.005);
              ctx.stroke();
            }
            ctx.setLineDash([]);
          }
          for (const a of A) {
            const dir = Math.atan2(a.vy, a.vx);
            if (Math.hypot(a.x - a.ox, a.y - a.oy) > S * 0.16) {
              drawArrow(ctx, a.x, a.y, dir);
              continue;
            }
            // elle sort de l'arc : on ne dessine que ce qui a dépassé son point de départ
            ctx.save();
            ctx.translate(a.ox, a.oy);
            ctx.rotate(dir);
            ctx.beginPath();
            ctx.rect(0, -S, S, 2 * S);
            ctx.clip();
            ctx.rotate(-dir);
            ctx.translate(-a.ox, -a.oy);
            drawArrow(ctx, a.x, a.y, dir);
            ctx.restore();
          }
          for (const g of gnomes) drawGnome(ctx, g);

          for (const p of P) {
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.c;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot + p.life * 5);
            ctx.fillRect(-S * 0.008, -S * 0.004, S * 0.016, S * 0.008);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          // les textes restent lisibles sur le ciel clair grâce à un contour sombre (moins coûteux qu'une ombre floue)
          ctx.lineJoin = 'round';
          const text = (str, x, y, size, weight) => {
            ctx.font = `${weight} ${Math.round(size)}px system-ui, sans-serif`;
            ctx.lineWidth = size * 0.08 + 2;
            ctx.strokeText(str, x, y);
            ctx.fillText(str, x, y);
          };
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const l of labels) {
            ctx.strokeStyle = `rgba(0,0,0,${0.45 * l.life})`;
            ctx.fillStyle = l.bad ? `rgba(255,135,135,${l.life})` : `rgba(255,255,255,${l.life})`;
            text(l.text, l.x, l.y, S * 0.055, 800);
          }

          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          if (pause > 0) {
            text(`${score} 🎈`, w / 2, h * 0.36, S * 0.16, 800);
            text(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.52, S * 0.045, 600);
          } else {
            ctx.textBaseline = 'top';
            ctx.textAlign = 'left';
            text(`🎈 ${score}`, S * 0.04, S * 0.03, S * 0.06, 700);
            ctx.textAlign = 'right';
            if (left < 10) ctx.fillStyle = '#ff8787';
            text(`${Math.ceil(left)} s`, w - S * 0.04, S * 0.03, S * 0.06, 700);
          }
        },
      };
    },
  });
  FLP.register(game(false));
  FLP.register(game(true));
})();
