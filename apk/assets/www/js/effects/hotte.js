// La hotte du Père Noël : à gauche et à droite, des lutins lancent des jouets. En haut à droite, la liste au
// Père Noël montre ceux qu'il faut attraper (de la main au mur, du pied au sol) pour remplir la hotte.
// Un jouet qui n'est pas sur la liste coûte une canne à sucre ; chaque liste complétée rapporte un cookie.
(function () {
  const FLP = window.FLP;
  const LIVES = 5, PAUSE = 8, IMMUNE = 1.5;
  const PARTY = 4.5, FIREWORKS = 3.2; // la fête dure le temps du « Ho ho ho ! » ; les étoiles jaillissent au début
  const GRINCH = 2.6, RISE = 0.25, SINK = 0.35; // le Grinch sort de la hotte, ricane, puis replonge
  const WIND = 0.5, REACH = 0.15, SWING = 0.4, FOLLOW = 0.25; // le lutin tient le jouet, tend les bras, lance, puis se redresse
  const TOYS = ['🧸', '🚗', '⚽', '🤖', '🚂', '🦆', '🥁', '🚀', '🎸', '🎲', '🎺', '🚁'];
  const EMOJI = 'system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const SPARKS = ['255,224,102', '255,255,255', '255,135,135', '140,233,154', '116,192,252'];

  // Les lutins : une planche de six lutins de profil (img/lutins.webp, fond transparent), un par colonne ;
  // les trois premiers regardent à droite (côté gauche de l'image), les trois autres à gauche. Chaque
  // colonne décompose le lancer en trois cases, de haut en bas : accroupi les mains jointes, bras tendus,
  // bras lancés. Dans une case de CELL_W × CELL_H, pour chaque côté (0 : gauche, 1 : droite) : BODY, le
  // milieu du corps ; HAND_X, les mains dans chaque pose ; HAND_Y, leur hauteur au-dessus des pieds.
  // Si l'image ne se charge pas, le jeu dessine ses propres lutins.
  const CELL_W = 410, CELL_H = 356;
  const BODY = [135, 282], HAND_X = [[175, 305, 355], [238, 75, 35]], HAND_Y = [105, 152, 237];
  const sheet = new Image();
  sheet.src = 'img/lutins.webp';

  // Le « Ho ho ho ! » du Père Noël : un enregistrement d'un peu plus de 4 secondes (snd/hohoho.mp3).
  // Si le fichier manque ou ne peut pas être lu, un simple carillon le remplace.
  const voice = new Audio('snd/hohoho.mp3');
  voice.preload = 'auto';
  function chime() {
    FLP.sound.play(1047, 0.5, 'sine', 0.12, 1);
    FLP.sound.play(1568, 0.7, 'sine', 0.08, 1);
  }
  function hoHoHo() {
    if (!FLP.settings.sound) return;
    try {
      voice.currentTime = 0;
      const p = voice.play();
      if (p) p.catch(chime);
    } catch (e) {
      chime();
    }
  }

  // Le décor : l'atelier des lutins (img/atelier.jpg). L'image est très détaillée et lumineuse : elle est
  // assombrie (DIM, de 0 à 1) pour que les jouets, les lutins et la liste s'en détachent, et pour que la
  // caméra distingue mieux les joueurs. Sans l'image, le jeu garde son ciel étoilé.
  const DIM = 0.55;
  const bgImg = new Image();
  bgImg.src = 'img/atelier.jpg';

  // La hotte (img/hotte.webp, fond transparent). Ce qui sort de la hotte est dessiné entre deux couches de la
  // même image : l'image entière, puis de nouveau sa partie avant. FRONT en donne le contour, en fractions
  // de la largeur et de la hauteur : il suit le haut du rebord de devant. OPEN_X : milieu de l'ouverture.
  // Si l'image ne se charge pas, le jeu dessine sa propre hotte.
  const sackImg = new Image();
  sackImg.src = 'img/hotte.webp';
  const SACK_RATIO = 660 / 900, OPEN_X = 0.5, OPEN_Y = 0.37; // OPEN_Y : niveau de l'ouverture, depuis le haut
  const FRONT = [
    [0, 1], [0, 0.199], [0.164, 0.199], [0.171, 0.299], [0.219, 0.318], [0.284, 0.343], [0.299, 0.393], [0.365, 0.408],
    [0.408, 0.423], [0.474, 0.408], [0.54, 0.413], [0.584, 0.398], [0.627, 0.376], [0.678, 0.383], [0.7, 0.338],
    [0.759, 0.318], [0.824, 0.289], [0.832, 0.199], [1, 0.199], [1, 1],
  ];

  // Le Grinch : à chaque mauvais jouet, sa tête sort de la hotte et il ricane (snd/riregrinch.mp3, un peu
  // moins de 4 secondes). img/grinch.webp (fond transparent) aligne trois têtes, du sourire au fou rire.
  // Sans l'image, on n'a que le rire ; sans le son, un simple bourdonnement.
  const grinchImg = new Image();
  grinchImg.src = 'img/grinch.webp';
  const laugh = new Audio('snd/riregrinch.mp3');
  laugh.preload = 'auto';
  const buzz = () => FLP.sound.play(180, 0.3, 'sawtooth', 0.14, 0.5);
  function grinchLaugh() {
    if (!FLP.settings.sound) return;
    try {
      // un rire déjà en cours n'est pas coupé à son début par une nouvelle erreur
      if (!laugh.paused && !laugh.ended && laugh.currentTime < 2) return;
      laugh.currentTime = 0;
      const p = laugh.play();
      if (p) p.catch(buzz);
    } catch (e) {
      buzz();
    }
  }

  FLP.register({
    id: 'hotte',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'La hotte du Père Noël',
    desc: 'Les lutins lancent des jouets : attrapez ceux de la liste pour remplir la hotte !',
    icon: '🎅',
    colors: ['#c92a2a', '#0b2e1a'],
    create(w, h) {
      const S = Math.min(w, h);
      const cx = w / 2;
      const FY = h * 0.985; // sol : le bas de l'image, là où la hotte est posée et où les jouets finissent leur chute
      const RT = S * 0.05; // rayon d'un jouet
      const SW = S * 0.4, SH = SW * SACK_RATIO; // taille de l'image de la hotte
      const HW = S * 0.13, HH = SH * (0.985 - OPEN_Y), MY = FY - HH; // hotte : demi-largeur de l'ouverture, hauteur de l'ouverture au-dessus du sol
      const U = S * 0.05; // unité des lutins dessinés par le jeu (dessin de secours)
      const EH = S * 0.19, EW = (EH * CELL_W) / CELL_H, EK = EH / CELL_H; // une case de la planche des lutins, à l'écran
      const SIDE = w * 0.16; // les deux bords de l'image sont le coin des lutins : on n'y attrape rien
      const SHELF = w * 0.13;
      // trois lutins de chaque côté ; dir : sens du lancer (1 pour ceux de gauche, -1 pour ceux de droite)
      // chacun reçoit un modèle différent, tiré au sort parmi les trois tournés du bon côté
      const elves = [];
      for (const dir of [1, -1]) {
        const models = dir > 0 ? [0, 1, 2] : [3, 4, 5];
        [0.4, 0.62, 0.84].forEach((v, i) => {
          const off = w * (0.05 + 0.025 * ((i + (dir < 0 ? 1 : 0)) % 2));
          elves.push({ x: dir > 0 ? off : w - off, y: h * v, dir, model: models.splice(Math.floor(FLP.rand(models.length)), 1)[0], hold: -1, wind: 0, swing: 0, ph: i * 2 + (dir < 0 ? 1 : 0) });
        });
      }
      const sky = [];
      for (let i = 0; i < 70; i++) sky.push({ x: FLP.rand(w), y: FLP.rand(h * 0.85), r: FLP.rand(1, 2.4), ph: FLP.rand(FLP.TAU) });

      // Décor mis à l'échelle une fois pour toutes : l'image couvre tout l'écran (elle est rognée si les
      // formats diffèrent), déjà assombrie.
      let backdrop = null;
      function buildBackdrop() {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        const k = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
        const bw = bgImg.naturalWidth * k, bh = bgImg.naturalHeight * k;
        g.drawImage(bgImg, (w - bw) / 2, (h - bh) / 2, bw, bh);
        g.fillStyle = `rgba(6,10,26,${DIM})`;
        g.fillRect(0, 0, w, h);
        return c;
      }

      const toys = [], P = [], labels = [], bag = [];
      let list = [], cookies = 0, best = 0, lives = LIVES;
      let pause = 0, party = 0, immune = 0, hurt = 0, bump = 0, grinch = 0, time = 0, nextThrow = 1.5, fire = 0;

      function newList() {
        const n = cookies < 2 ? 3 : cookies < 5 ? 4 : 5;
        const pool = TOYS.map((_, i) => i);
        list = [];
        for (let i = 0; i < n; i++) list.push({ k: pool.splice(Math.floor(FLP.rand(pool.length)), 1)[0], done: false, in: false });
        bag.length = 0;
        nextThrow = 0.8;
      }

      function reset() {
        cookies = 0;
        lives = LIVES;
        toys.length = 0;
        newList();
      }

      function puff(x, y, rgb, n = 10) {
        for (let j = 0; j < n; j++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.08, 0.3);
          P.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rate: 1.8, rgb, g: S * 0.6 });
        }
      }

      // Une fois sur deux, le lutin lance un jouet encore attendu (et pas déjà en l'air) ; sinon, au hasard.
      function pickToy() {
        const busy = (k) => toys.some((t) => t.k === k && t.state === 'air') || elves.some((e) => e.hold === k);
        const wanted = list.filter((it) => !it.done && !busy(it.k));
        if (wanted.length && Math.random() < 0.5) return wanted[Math.floor(FLP.rand(wanted.length))].k;
        return Math.floor(FLP.rand(TOYS.length));
      }

      // Le jouet décrit une cloche et retombe au sol, à côté de la hotte et avant le coin des lutins
      // d'en face : il faut l'attraper au vol.
      function launch(e) {
        const [x0, y0] = hand(e, 2); // le jouet quitte les mains au bout du geste
        let tx;
        do tx = e.x + e.dir * FLP.rand(w * 0.17, w * 0.75); while (Math.abs(tx - cx) < SW * 0.5);
        const T = FLP.rand(3.2, 4.4) * Math.max(0.6, 1 - 0.03 * cookies);
        const vy = -h * FLP.rand(0.05, 0.22);
        toys.push({
          k: e.hold, x: x0, y: y0, vx: (tx - x0) / T, vy, g: (2 * (FY - RT - y0 - vy * T)) / (T * T),
          age: 0, rot: 0, vr: FLP.rand(-1.5, 1.5), state: 'air', t: 0, sx: 0, sy: 0,
        });
        FLP.sound.play(500, 0.08, 'triangle', 0.05, 1.6);
      }

      // position à l'écran des mains d'un lutin dans la pose p (0 : accroupi, 1 : bras tendus, 2 : bras lancés)
      function hand(e, p) {
        const s = e.dir > 0 ? 0 : 1;
        return [e.x + (HAND_X[s][p] - BODY[s]) * EK, e.y - HAND_Y[p] * EK];
      }

      function moveElves(dt, playing) {
        if (playing) {
          nextThrow -= dt;
          const maxFly = Math.min(6, 3 + Math.floor(cookies / 2));
          if (nextThrow <= 0 && toys.filter((t) => t.state === 'air').length < maxFly) {
            const free = elves.filter((e) => e.hold < 0 && e.swing <= 0);
            if (free.length) {
              const e = free[Math.floor(FLP.rand(free.length))];
              e.hold = pickToy();
              e.wind = WIND;
              nextThrow = Math.max(0.75, 1.5 - 0.06 * cookies) * FLP.rand(0.8, 1.2);
            }
          }
        }
        for (const e of elves) {
          e.swing = Math.max(0, e.swing - dt);
          if (e.hold < 0) continue;
          if (!playing) e.hold = -1;
          else if ((e.wind -= dt) <= 0) {
            launch(e);
            e.hold = -1;
            e.swing = SWING;
          }
        }
      }

      function complete() {
        cookies++;
        party = PARTY;
        fire = 0;
        for (const t of toys) if (t.state === 'air') puff(t.x, t.y, '255,255,255', 6);
        for (let i = toys.length - 1; i >= 0; i--) if (toys[i].state !== 'in') toys.splice(i, 1);
        labels.push({ x: cx, y: MY - S * 0.12, text: '+1', cookie: true, life: 1.6, color: '#ffe066' });
        hoHoHo();
      }

      function gameOver() {
        best = Math.max(best, cookies);
        pause = PAUSE;
        toys.length = 0;
        FLP.sound.play(300, 0.6, 'triangle', 0.2, 0.3);
      }

      function touched(m, t) {
        const k = RT * 0.6;
        return m.sample(t.x / w, t.y / h) > 0.4 || m.sample((t.x - k) / w, t.y / h) > 0.4 || m.sample((t.x + k) / w, t.y / h) > 0.4 ||
          m.sample(t.x / w, (t.y - k) / h) > 0.4 || m.sample(t.x / w, (t.y + k) / h) > 0.4;
      }

      // Jouet attrapé : sur la liste, il file dans la hotte ; déjà trouvé, il disparaît sans dommage ;
      // hors liste, il coûte une vie (puis un court répit pendant lequel on ne peut plus se tromper).
      function grab(t) {
        const it = list.find((i) => i.k === t.k);
        if (it && !it.done) {
          it.done = true;
          t.state = 'in';
          t.t = 0;
          t.sx = t.x;
          t.sy = t.y;
          FLP.sound.play(660, 0.14, 'sine', 0.14, 1.5);
          return true;
        }
        if (it) {
          puff(t.x, t.y, '255,255,255', 6);
          return false;
        }
        if (immune > 0) return true; // répit : le mauvais jouet poursuit sa chute
        puff(t.x, t.y, '255,107,107', 14);
        labels.push({ x: t.x, y: t.y, text: '✗', life: 1, color: '#ff6b6b' });
        // le Grinch surgit et ricane, sans rien interrompre : les jouets continuent de tomber
        grinch = grinch > SINK ? Math.max(grinch, GRINCH - RISE) : GRINCH;
        grinchLaugh();
        hurt = 1;
        immune = IMMUNE;
        if (--lives <= 0) gameOver();
        return false;
      }

      function moveToys(dt, m) {
        let full = false; // la liste vient d'être complétée
        for (let i = toys.length - 1; i >= 0; i--) {
          const t = toys[i];
          t.age += dt;
          if (t.state === 'in') {
            // vol vers l'ouverture de la hotte, en cloche
            t.t += dt / 0.45;
            const k = Math.min(1, t.t);
            t.x = t.sx + (cx - t.sx) * k;
            t.y = t.sy + (MY - t.sy) * k - Math.sin(k * Math.PI) * S * 0.12;
            if (k >= 1) {
              toys.splice(i, 1);
              bag.push(t.k);
              list.find((it) => it.k === t.k).in = true;
              bump = 1;
              puff(cx, MY, '255,224,102', 8);
              full = party <= 0 && list.every((it) => it.in);
            }
            continue;
          }
          if (t.state === 'land') {
            if ((t.t += dt * 2.5) >= 1) toys.splice(i, 1);
            continue;
          }
          t.vy += t.g * dt;
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.rot += t.vr * dt;
          if (t.y >= FY - RT) {
            t.y = FY - RT;
            t.state = 'land';
            t.t = 0;
          } else if (party <= 0 && t.age > 0.4 && t.x > SIDE && t.x < w - SIDE && touched(m, t) && !grab(t)) {
            toys.splice(i, 1);
            if (pause > 0) return;
          }
        }
        // seulement une fois la boucle finie : complete() retire les jouets encore en l'air
        if (full) complete();
      }

      function star(ctx, x, y, r, rot) {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = rot + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
          ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
      }

      function emoji(ctx, k, x, y, size, rot = 0) {
        ctx.font = `${Math.round(size)}px ${EMOJI}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (!rot) return ctx.fillText(TOYS[k], x, y);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillText(TOYS[k], 0, 0);
        ctx.restore();
      }

      // canne à sucre : une crosse blanche rayée de rouge (grisée quand la vie est perdue)
      function cane(ctx, x, y, s, alive) {
        const path = () => {
          ctx.beginPath();
          ctx.moveTo(x - s * 0.16, y + s * 0.45);
          ctx.lineTo(x - s * 0.16, y - s * 0.2);
          ctx.arc(x + s * 0.04, y - s * 0.2, s * 0.2, Math.PI, 0);
        };
        ctx.lineCap = 'round';
        ctx.lineWidth = s * 0.17;
        ctx.strokeStyle = alive ? '#ffffff' : 'rgba(255,255,255,0.16)';
        path();
        ctx.stroke();
        if (!alive) return;
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#e03131';
        ctx.setLineDash([s * 0.12, s * 0.14]);
        path();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      function cookie(ctx, x, y, r) {
        ctx.fillStyle = '#b8792f';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#dba355';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.86, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#5a3418';
        for (const [dx, dy] of [[-0.4, -0.3], [0.3, -0.45], [0.05, 0.05], [-0.35, 0.4], [0.45, 0.3]]) {
          ctx.beginPath();
          ctx.arc(x + dx * r, y + dy * r, r * 0.14, 0, FLP.TAU);
          ctx.fill();
        }
      }

      // Lutin de la planche d'images ; (x, y) : ses pieds. Il tient le jouet accroupi, tend les bras,
      // le lance à bout de bras, puis se redresse.
      function drawElf(ctx, e) {
        if (!sheet.complete || !sheet.naturalWidth) return drawSpareElf(ctx, e);
        const s = e.dir > 0 ? 0 : 1;
        let p = 0;
        if (e.hold >= 0) p = e.wind > REACH ? 0 : 1;
        else if (e.swing > 0) p = e.swing > SWING - FOLLOW ? 2 : 1;
        const hop = party > 0 ? -Math.abs(Math.sin(time * 9 + e.ph)) * EH * 0.12 : 0;
        ctx.save();
        ctx.translate(e.x, e.y + hop);
        ctx.scale(1, 1 + 0.015 * Math.sin(time * 2 + e.ph));
        ctx.drawImage(sheet, e.model * CELL_W, p * CELL_H, CELL_W, CELL_H, -BODY[s] * EK, -EH, EW, EH);
        if (e.hold >= 0) emoji(ctx, e.hold, (HAND_X[s][p] - BODY[s]) * EK, -HAND_Y[p] * EK - RT * 0.3, RT * 1.5);
        ctx.restore();
      }

      // dessin de secours : lutin de profil, tourné vers le centre de l'image
      function drawSpareElf(ctx, e) {
        const u = U;
        // angle du bras : pendant, armé vers l'arrière, puis fouetté vers l'avant
        let a = 1.1 + 0.1 * Math.sin(time * 2 + e.ph);
        if (e.hold >= 0) a = -0.3 - 2.1 * (1 - e.wind / WIND);
        else if (e.swing > 0) a = -2.4 + 2.8 * (1 - e.swing / SWING);
        const hop = party > 0 ? -Math.abs(Math.sin(time * 9 + e.ph)) * u * 0.3 : 0;
        ctx.save();
        ctx.translate(e.x, e.y + hop);
        ctx.scale(e.dir, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#1c5c29';
        ctx.lineWidth = u * 0.22;
        ctx.beginPath();
        ctx.moveTo(-u * 0.18, -u * 0.5);
        ctx.lineTo(-u * 0.2, -u * 0.08);
        ctx.moveTo(u * 0.18, -u * 0.5);
        ctx.lineTo(u * 0.2, -u * 0.08);
        ctx.stroke();
        ctx.fillStyle = '#c92a2a';
        for (const sx of [-0.2, 0.2]) {
          ctx.beginPath();
          ctx.ellipse(sx * u + u * 0.12, -u * 0.06, u * 0.24, u * 0.11, 0, 0, FLP.TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#2f9e44';
        ctx.beginPath();
        ctx.moveTo(-u * 0.5, -u * 0.4);
        ctx.quadraticCurveTo(0, -u * 0.3, u * 0.5, -u * 0.4);
        ctx.lineTo(u * 0.3, -u * 1.3);
        ctx.lineTo(-u * 0.3, -u * 1.3);
        ctx.fill();
        ctx.fillStyle = '#1b1210';
        ctx.fillRect(-u * 0.4, -u * 0.82, u * 0.8, u * 0.13);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(-u * 0.09, -u * 0.86, u * 0.2, u * 0.2);
        // tête, oreille pointue, bonnet à grelot
        const hy = -u * 1.65;
        ctx.fillStyle = '#ffd8a8';
        ctx.beginPath();
        ctx.arc(0, hy, u * 0.42, 0, FLP.TAU);
        ctx.moveTo(-u * 0.3, hy - u * 0.12);
        ctx.lineTo(-u * 0.72, hy - u * 0.32);
        ctx.lineTo(-u * 0.36, hy + u * 0.14);
        ctx.fill();
        ctx.fillStyle = '#c92a2a';
        ctx.beginPath();
        ctx.moveTo(-u * 0.44, hy - u * 0.14);
        ctx.quadraticCurveTo(0, hy - u * 0.5, u * 0.44, hy - u * 0.14);
        ctx.quadraticCurveTo(u * 0.1, hy - u * 1.0, -u * 0.62, hy - u * 0.95);
        ctx.quadraticCurveTo(-u * 0.3, hy - u * 0.7, -u * 0.44, hy - u * 0.14);
        ctx.fill();
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.arc(-u * 0.64, hy - u * 0.95, u * 0.12, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#1b1210';
        ctx.beginPath();
        ctx.arc(u * 0.2, hy - u * 0.02, u * 0.055, 0, FLP.TAU);
        ctx.fill();
        ctx.strokeStyle = '#a8553a';
        ctx.lineWidth = u * 0.06;
        ctx.beginPath();
        ctx.arc(u * 0.14, hy + u * 0.12, u * 0.14, 0.2, 1.6);
        ctx.stroke();
        // bras, et jouet tenu avant le lancer
        const sx = u * 0.12, sy = -u * 1.15, ex = sx + Math.cos(a) * u * 0.7, ey = sy + Math.sin(a) * u * 0.7;
        ctx.strokeStyle = '#37b24d';
        ctx.lineWidth = u * 0.22;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = '#ffd8a8';
        ctx.beginPath();
        ctx.arc(ex, ey, u * 0.13, 0, FLP.TAU);
        ctx.fill();
        if (e.hold >= 0) {
          ctx.translate(ex, ey - u * 0.5);
          ctx.scale(e.dir, 1); // le jouet, lui, n'est pas retourné
          emoji(ctx, e.hold, 0, 0, RT * 1.5);
        }
        ctx.restore();
      }

      const sackReady = () => sackImg.complete && sackImg.naturalWidth > 0;
      // l'image de la hotte, posée au sol, l'ouverture centrée ; elle s'écrase un peu quand un jouet y tombe
      function sackImage(ctx) {
        ctx.translate(cx, FY);
        ctx.scale(1 + 0.03 * bump, 1 - 0.04 * bump);
        ctx.drawImage(sackImg, -SW * OPEN_X, -SH * 0.985, SW, SH);
      }

      // fond de la hotte, et jouets déjà trouvés qui en dépassent
      function drawBag(ctx) {
        const b = bump * HH * 0.05;
        if (sackReady()) {
          ctx.save();
          sackImage(ctx);
          ctx.restore();
        }
        bag.forEach((k, i) => {
          const n = bag.length, off = n > 1 ? (i / (n - 1) - 0.5) * HW * 1.1 : 0;
          emoji(ctx, k, cx + off, MY - RT * (0.35 + 0.25 * (i % 2)) + b, RT * 1.4, (i % 2 ? 0.25 : -0.25));
        });
      }

      // devant de la hotte, par-dessus ce qui en sort
      function drawBagFront(ctx) {
        const b = bump * HH * 0.05;
        if (sackReady()) {
          ctx.save();
          ctx.beginPath();
          for (const [fx, fy] of FRONT) ctx.lineTo(cx + (fx - OPEN_X) * SW, FY + (fy - 0.985) * SH);
          ctx.clip();
          sackImage(ctx);
          ctx.restore();
          return;
        }
        // dessin de secours
        ctx.fillStyle = '#c92a2a';
        ctx.beginPath();
        ctx.moveTo(cx - HW * 0.66, MY + b);
        ctx.bezierCurveTo(cx - HW * 1.3, MY + HH * 0.5, cx - HW * 1.05, FY, cx - HW * 0.55, FY);
        ctx.lineTo(cx + HW * 0.55, FY);
        ctx.bezierCurveTo(cx + HW * 1.05, FY, cx + HW * 1.3, MY + HH * 0.5, cx + HW * 0.66, MY + b);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.ellipse(cx + HW * 0.35, MY + HH * 0.6, HW * 0.3, HH * 0.32, 0.2, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#f8f9fa';
        ctx.beginPath();
        ctx.ellipse(cx, MY + b, HW * 0.76, HH * 0.1, 0, 0, FLP.TAU);
        ctx.fill();
      }

      // La tête du Grinch monte de l'ouverture de la hotte, les pattes posées sur le rebord, et tremble de rire.
      function drawGrinch(ctx) {
        if (grinch <= 0 || !grinchImg.complete || !grinchImg.naturalWidth) return;
        const k = Math.min(1, (GRINCH - grinch) / RISE, grinch / SINK);
        // d'abord le sourire, puis le rire, puis le fou rire, qui alterne avec le rire
        const age = GRINCH - grinch;
        const f = age < 0.45 ? 0 : age < 0.7 ? 1 : Math.floor((age - 0.7) / 0.18) % 2 ? 1 : 2;
        const fw = grinchImg.naturalWidth / 3, gw = S * 0.25, gh = (gw * grinchImg.naturalHeight) / fw;
        const base = MY + SH * 0.08;
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx - gw, base - gh * 1.3, gw * 2, gh * 1.3); // rien ne dépasse sous le rebord
        ctx.clip();
        ctx.translate(cx, base);
        ctx.rotate(Math.sin(time * 16) * 0.035 * k);
        ctx.drawImage(grinchImg, f * fw, 0, fw, grinchImg.naturalHeight, -gw / 2, -gh * k * (2 - k), gw, gh);
        ctx.restore();
      }

      function drawList(ctx) {
        const m = S * 0.03, IS = S * 0.085, pad = S * 0.018, th = S * 0.04;
        const pw = list.length * IS + pad * 2, ph = IS + th + pad * 2;
        const x0 = w - m - pw, y0 = m;
        ctx.fillStyle = '#fff3bf';
        ctx.fillRect(x0, y0, pw, ph);
        ctx.strokeStyle = '#c92a2a';
        ctx.lineWidth = Math.max(2, S * 0.006);
        ctx.strokeRect(x0, y0, pw, ph);
        ctx.fillStyle = '#a61e1e';
        ctx.font = `700 ${Math.round(th * 0.72)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(list.length > 3 ? 'Liste au Père Noël' : 'Ma liste', x0 + pw / 2, y0 + pad + th * 0.45);
        list.forEach((it, i) => {
          const x = x0 + pad + IS * (i + 0.5), y = y0 + pad + th + IS * 0.5;
          ctx.globalAlpha = it.done ? 0.3 : 1;
          ctx.fillStyle = '#000';
          emoji(ctx, it.k, x, y, IS * 0.74);
          ctx.globalAlpha = 1;
          if (!it.done) return;
          ctx.strokeStyle = '#2b8a3e';
          ctx.lineWidth = IS * 0.12;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(x - IS * 0.25, y);
          ctx.lineTo(x - IS * 0.05, y + IS * 0.2);
          ctx.lineTo(x + IS * 0.28, y - IS * 0.22);
          ctx.stroke();
        });
      }

      newList();

      return {
        update(dt, motion) {
          time += dt;
          hurt = Math.max(0, hurt - dt * 2);
          bump = Math.max(0, bump - dt * 5);
          grinch = Math.max(0, grinch - dt);
          immune = Math.max(0, immune - dt);
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * p.rate;
            p.vy += p.g * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          for (let i = labels.length - 1; i >= 0; i--) {
            const l = labels[i];
            l.life -= dt * 1.1;
            l.y -= S * 0.1 * dt;
            if (l.life <= 0) labels.splice(i, 1);
          }
          moveElves(dt, pause <= 0 && party <= 0);
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) reset();
            return;
          }
          if (party > 0) {
            // feu d'artifice : des gerbes d'étoiles jaillissent de la hotte
            party -= dt;
            fire -= dt;
            if (party > PARTY - FIREWORKS && fire <= 0) {
              fire = 0.035;
              for (let j = 0; j < 3; j++) {
                const a = -Math.PI / 2 + FLP.rand(-0.85, 0.85), sp = S * FLP.rand(0.5, 1.25);
                P.push({
                  x: cx + FLP.rand(-0.4, 0.4) * HW, y: MY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rate: FLP.rand(0.6, 0.9),
                  rgb: SPARKS[Math.floor(FLP.rand(SPARKS.length))], g: S * 0.9, star: true, rot: FLP.rand(FLP.TAU),
                });
              }
            }
            if (party <= 0) newList();
          }
          moveToys(dt, motion);
        },
        draw(ctx) {
          if (!backdrop && bgImg.complete && bgImg.naturalWidth) backdrop = buildBackdrop();
          if (backdrop) ctx.drawImage(backdrop, 0, 0);
          else {
            // décor de secours : ciel étoilé et sol enneigé
            const bg = ctx.createLinearGradient(0, 0, 0, h);
            bg.addColorStop(0, '#0a1230');
            bg.addColorStop(1, '#122a3a');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, w, h);
            for (const s of sky) {
              ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.25 * Math.sin(time * 1.2 + s.ph)})`;
              ctx.fillRect(s.x, s.y, s.r, s.r);
            }
            ctx.fillStyle = '#3d4f73';
            ctx.fillRect(0, h * 0.88, w, h * 0.12);
            ctx.fillStyle = '#566a94';
            ctx.fillRect(0, h * 0.88, w, S * 0.008);
          }

          // une étagère par lutin
          for (const e of elves) {
            ctx.fillStyle = '#5a3a1e';
            const x0 = e.dir > 0 ? 0 : w - SHELF;
            ctx.fillRect(x0, e.y, SHELF, S * 0.02);
            ctx.fillStyle = '#7a5230';
            ctx.fillRect(x0, e.y, SHELF, S * 0.006);
            drawElf(ctx, e);
          }
          drawBag(ctx);
          drawGrinch(ctx);
          drawBagFront(ctx);
          drawList(ctx);

          for (const t of toys) {
            const k = t.state === 'in' ? 1 - 0.5 * Math.min(1, t.t) : 1;
            ctx.globalAlpha = t.state === 'land' ? 1 - t.t : 1;
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.beginPath();
            ctx.arc(t.x, t.y, RT * 1.15 * k, 0, FLP.TAU);
            ctx.fill();
            ctx.fillStyle = '#000';
            emoji(ctx, t.k, t.x, t.y, RT * 1.7 * k, Math.sin(t.rot) * 0.35);
          }
          ctx.globalAlpha = 1;

          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, Math.min(1, p.life * 1.5))})`;
            if (p.star) star(ctx, p.x, p.y, S * 0.016, p.rot + p.x * 0.01);
            else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, S * 0.008 * p.life + 1, 0, FLP.TAU);
            }
            ctx.fill();
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (const l of labels) {
            ctx.globalAlpha = Math.max(0, Math.min(1, l.life));
            ctx.fillStyle = l.color;
            ctx.font = `800 ${Math.round(S * 0.08)}px system-ui, sans-serif`;
            ctx.fillText(l.text, l.x, l.y);
            if (l.cookie) cookie(ctx, l.x + S * 0.09, l.y, S * 0.035);
          }
          ctx.globalAlpha = 1;

          // vies (cannes à sucre) et récompenses (cookies)
          const m = S * 0.04, fs = S * 0.075;
          for (let i = 0; i < LIVES; i++) {
            const alive = i < lives, last = i === lives && hurt > 0; // la canne qu'on vient de perdre s'efface
            if (last) ctx.globalAlpha = hurt;
            cane(ctx, m + fs * 0.3 + i * fs * 0.62, m + fs * 0.5, fs * (last ? 1 + 0.4 * hurt : 1), alive || last);
            ctx.globalAlpha = 1;
          }
          const cy = m + fs * 1.65, cr = fs * 0.3;
          if (cookies <= 6) for (let i = 0; i < cookies; i++) cookie(ctx, m + cr + i * cr * 2.3, cy, cr);
          else {
            cookie(ctx, m + cr, cy, cr);
            ctx.textAlign = 'left';
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.font = `800 ${Math.round(fs * 0.6)}px system-ui, sans-serif`;
            ctx.fillText(`× ${cookies}`, m + cr * 2.5, cy);
          }

          if (pause > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.font = `800 ${Math.round(S * 0.16)}px system-ui, sans-serif`;
            ctx.fillText(String(cookies), w / 2 - S * 0.07, h * 0.45);
            cookie(ctx, w / 2 + S * 0.07, h * 0.44, S * 0.065);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.fillText(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.62);
          }
        },
      };
    },
  });
})();
