// Patinoire : la glace défile sans fin et le patineur du joueur le suit partout sur l'image.
// Tout arrive par la droite : patineurs, surfaceuse, pingouins sur le ventre, hockeyeurs qui
// tirent parfois un palet, patineuses artistiques qui tracent de grandes figures.
// Le score est la durée tenue sans choc ; les obstacles accélèrent avec le temps.
(function () {
  const FLP = window.FLP;
  const DOWN = 5; // secondes au tapis après un choc, avant de repartir
  const KMAX = 2.5, K_TIME = 50; // la vitesse double en K_TIME secondes, jusqu'à KMAX fois celle du départ
  // Les tailles respectent les proportions réelles : un patineur debout (1,80 m avec ses patins) fait 3,1 u.
  // Pour chaque type, en unités u :
  //  - w : fréquence relative ;
  //  - hw, hh : demi-dimensions du dessin, autour de sa position (ce que la caméra voit bouger) ;
  //  - foot, rx, ry : son emprise au sol, là où se jouent les chocs. C'est une ellipse centrée sous lui, à
  //    la hauteur de ses patins (`foot` sous sa position), large de son envergure (rx) et peu profonde (ry).
  //    Deux personnages se heurtent quand leurs emprises se touchent : on peut donc passer derrière ou
  //    devant quelqu'un, même si les dessins se recouvrent.
  const TYPES = {
    patineur: { w: 34, hw: 0.6, hh: 1.3, foot: 1.5, rx: 0.65, ry: 0.3 },
    pingouin: { w: 22, hw: 1.05, hh: 0.4, foot: 0.2, rx: 1.1, ry: 0.4 }, // couché : c'est tout son corps
    hockeyeur: { w: 18, hw: 0.7, hh: 1.3, foot: 1.5, rx: 0.85, ry: 0.3 }, // avec sa crosse
    artistique: { w: 14, hw: 0.6, hh: 1.3, foot: 1.5, rx: 0.8, ry: 0.3, max: 2 }, // bras écartés
    surfaceuse: { w: 12, hw: 3.4, hh: 1.9, foot: 1.6, rx: 3.4, ry: 0.9, max: 1 },
    palet: { w: 0, hw: 0.22, hh: 0.15, foot: 0, rx: 0.25, ry: 0.15 },
  };
  const PLAYER = { foot: 1.5, rx: 0.9, ry: 0.35 }; // emprise au sol du joueur : ses patins, pas sa tête ni sa queue
  const COATS = ['#1c7ed6', '#2f9e44', '#e8590c', '#9c36b5', '#0c8599', '#e03131'];
  const SKIN = '#ffd8a8', INK = '#0b2540';

  // Images (fond transparent) ; si l'une manque, le jeu dessine lui-même ce qu'elle représente.
  const load = (src) => Object.assign(new Image(), { src });
  const ready = (img) => img.complete && img.naturalWidth > 0;
  const ICE = load('img/glace.jpg'); // glace sans marquage, qui défile sous les patineurs
  // Planches de poses. Chaque pose : [x, y, largeur, hauteur, axe], l'axe étant la colonne (comptée depuis
  // le bord gauche de la pose) à placer à l'aplomb du personnage. `ref` : hauteur d'un personnage debout
  // dans la planche, pour que toutes les poses soient dessinées à la même échelle.
  // Patineur, de profil, qui va vers la gauche : douze poses qui décomposent sa foulée (la jambe de poussée
  // revient sous lui, puis repart en arrière). Il patine penché en avant.
  const SKATER = {
    img: load('img/patineur.png'), ref: 239,
    f: [
      [74, 10, 201, 240, 69.4], [351, 10, 175, 238, 63.8], [622, 10, 138, 238, 64.6], [893, 10, 134, 238, 65.0],
      [1164, 10, 129, 239, 64.9], [1435, 10, 125, 238, 63.1], [80, 281, 126, 237, 63.1], [344, 282, 132, 238, 64.2],
      [605, 282, 161, 239, 65.0], [865, 283, 185, 238, 66.9], [1123, 283, 213, 238, 68.0], [1384, 284, 226, 237, 69.3],
    ],
  };
  // Le patineur du joueur : un T-rex en costume de licorne, tourné vers la droite. Dix poses qui
  // décomposent sa foulée.
  const TREX = {
    img: load('img/trexlicorne.png'), ref: 250,
    f: [
      [57, 10, 301, 246, 145.3], [375, 10, 301, 247, 142.9], [692, 8, 302, 241, 146.9], [1009, 6, 297, 244, 142.8],
      [1323, 5, 292, 251, 140.5], [47, 276, 298, 254, 140.9], [359, 276, 294, 254, 140.7], [662, 277, 297, 253, 146.0],
      [961, 276, 304, 254, 150.3], [1266, 280, 301, 251, 148.3],
    ],
  };
  // Hockeyeur, tourné vers la gauche : 0 à 2 il patine, 3 à 5 il arme sa crosse, 6 et 7 il frappe,
  // 8 et 9 il accompagne son tir.
  const HOCKEY = {
    img: load('img/hockeyeur.png'), ref: 240,
    f: [
      [43, 11, 277, 238, 152.3], [352, 11, 265, 238, 138.2], [723, 9, 143, 239, 67.1], [964, 11, 199, 237, 129.4],
      [1344, 8, 253, 241, 67.8], [101, 281, 182, 247, 63.1], [389, 288, 150, 239, 64.8], [674, 288, 198, 241, 68.7],
      [980, 287, 281, 242, 78.4], [1314, 280, 265, 248, 76.6],
    ],
  };
  // Patineuse qui tourne sur elle-même : de face, de profil vers la gauche, de dos, de profil vers la
  // droite. L'axe est son pied d'appui.
  const DANCER = [
    { img: load('img/patineuse1.png'), ax: 152.5 }, { img: load('img/patineuse2.png'), ax: 136.3 },
    { img: load('img/patineuse3.png'), ax: 152.3 }, { img: load('img/patineuse4.png'), ax: 139.5 },
  ];
  const DANCER_REF = 480;
  const PENGUIN = load('img/pingouin.png'), ZAMBONI = load('img/surfaceuse.png'), PUCK = load('img/palet.png');
  const WIND = 0.45, FOLLOW = 0.35; // le hockeyeur arme son tir, puis accompagne son geste


  FLP.register({
    id: 'patinoire',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Patinoire',
    desc: 'Votre patineur vous suit : évitez tout ce qui arrive et tenez le plus longtemps possible !',
    icon: '⛸️',
    colors: ['#74c0fc', '#1864ab'],
    create(w, h) {
      const S = Math.min(w, h);
      const u = S * 0.05; // unité de taille des personnages (ils font environ 3 u de haut)
      const B = S * 0.05; // épaisseur des balustrades en haut et en bas
      const V = w * 0.16; // vitesse de défilement au départ : l'écran est traversé en 6 secondes environ
      const YMIN = B + u * 1.6, YMAX = h - B - u * 1.6;
      const PLAYER_VMAX = S * 1.8;
      const SIGMA2 = (S * 0.22) ** 2; // portée dans laquelle le patineur « s'accroche » à son joueur
      const size = (T) => ({ hw: T.hw * u, hh: T.hh * u, foot: T.foot * u, rx: T.rx * u, ry: T.ry * u });

      const player = { x: w * 0.25, y: h / 2, tx: w * 0.25, ty: h / 2, vx: 0, vy: 0, step: 0, sx: 0, sy: 0, sw: 0, n: 0, trace: FLP.trace() };
      let selfBlind = true;
      const E = [], P = [];
      const scratches = [];
      for (let i = 0; i < 40; i++) scratches.push({ x: FLP.rand(w), y: FLP.rand(B, h - B), r: S * FLP.rand(0.05, 0.2), a0: FLP.rand(FLP.TAU), len: FLP.rand(0.5, 1.6) });
      let t = 0, best = 0, down = 0, last = 0, time = 0, scroll = 0, spawnIn = 1.5, K = 1;

      function pickType() {
        const ok = Object.keys(TYPES).filter((id) => {
          const T = TYPES[id];
          return T.w && (!T.max || E.filter((e) => e.type === id).length < T.max);
        });
        let r = FLP.rand(ok.reduce((s, id) => s + TYPES[id].w, 0));
        for (const id of ok) if ((r -= TYPES[id].w) < 0) return id;
        return ok[0];
      }

      function spawn() {
        const type = pickType(), T = TYPES[type];
        const e = { type, x: w + T.hw * u + u, y: FLP.rand(YMIN, YMAX), age: 0, ...size(T), ph: FLP.rand(FLP.TAU), color: COATS[Math.floor(FLP.rand(COATS.length))] };
        if (type === 'patineur') Object.assign(e, { f: FLP.rand(1, 1.35), y0: e.y });
        else if (type === 'hockeyeur') Object.assign(e, { shots: [0, 1, 1, 2][Math.floor(FLP.rand(4))], next: FLP.rand(0.6, 1.8), wind: 0, follow: 0 });
        else if (type === 'surfaceuse') e.y = FLP.clamp(e.y, YMIN + u * 0.4, YMAX - u * 0.7); // elle est haute : qu'elle reste sur la glace
        else if (type === 'artistique') Object.assign(e, { bx: e.x + S * 0.12, dir: -1, spin: false });
        E.push(e);
      }

      function crash(e) {
        last = t;
        best = Math.max(best, t);
        down = DOWN;
        for (let j = 0; j < 22; j++) {
          const a = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, 0.5);
          P.push({ x: (player.x + e.x) / 2, y: (player.y + e.y) / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
        }
        FLP.sound.play(180, 0.35, 'sawtooth', 0.2, 0.4);
        FLP.sound.play(90, 0.2, 'square', 0.15, 0.6);
      }

      function moveObstacles(dt) {
        const v = V * K;
        for (let i = E.length - 1; i >= 0; i--) {
          const e = E[i];
          e.age += dt;
          if (e.type === 'patineur') {
            e.x -= v * e.f * dt;
            e.y = FLP.clamp(e.y0 + Math.sin(e.age * 1.5 + e.ph) * S * 0.035, YMIN, YMAX);
          } else if (e.type === 'pingouin') e.x -= v * 1.9 * dt;
          else if (e.type === 'surfaceuse') e.x -= v * 0.55 * dt;
          else if (e.type === 'palet') {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
          } else if (e.type === 'hockeyeur') {
            e.x -= v * dt;
            if (e.follow > 0) e.follow -= dt;
            if (e.wind > 0) {
              // l'élan est visible un instant avant le tir : on peut encore s'écarter
              e.wind -= dt;
              if (e.wind <= 0) {
                // le palet part de la crosse, sur la glace, et vise les patins du joueur
                const py = e.y + u * 1.4;
                const dx = player.x - (e.x - u), dy = player.y + PLAYER.foot * u - py, d = Math.hypot(dx, dy) || 1;
                const T = TYPES.palet, sp = v * 2;
                E.push({ type: 'palet', x: e.x - u, y: py, vx: (dx / d) * sp, vy: (dy / d) * sp, age: 0, ...size(T) });
                FLP.sound.play(900, 0.06, 'square', 0.1, 0.5);
                e.follow = FOLLOW;
              }
            } else if (e.shots > 0 && e.x < w * 0.95 && (e.next -= dt) <= 0) {
              e.next = FLP.rand(1.2, 2.2);
              // il ne tire que vers l'avant, sur un joueur nettement devant lui
              if (player.x < e.x - u * 4 && down <= 0) {
                e.shots--;
                e.wind = WIND;
              }
            }
          } else {
            // patineuse artistique : de grandes boucles qui balaient toute la hauteur de la piste
            const px = e.x;
            e.bx -= v * 0.6 * dt;
            e.ph += 1.5 * dt;
            e.x = e.bx + Math.cos(e.ph) * S * 0.12;
            e.y = (YMIN + YMAX) / 2 + Math.sin(e.ph * 0.5) * (YMAX - YMIN) * 0.48;
            if (Math.abs(e.x - px) > 0.01) e.dir = e.x > px ? 1 : -1;
            e.spin = Math.abs(Math.sin(e.ph * 0.5)) > 0.93; // pirouette en bout de boucle
          }
          const gone = e.x < -e.hw - u * 2 || (e.type === 'palet' && (e.x > w + u || e.y < B || e.y > h - B));
          if (gone) E.splice(i, 1);
        }
      }

      // Le patineur vise le barycentre des mouvements, pondéré vers sa position actuelle.
      // La caméra voit aussi les obstacles projetés : ce qui bouge sur eux est ignoré.
      function onHit(nx, ny) {
        const x = nx * w, y = ny * h;
        if (y < B || y > h - B) return;
        for (const e of E) if (Math.abs(x - e.x) < e.hw * 1.5 + u * 0.5 && Math.abs(y - e.y) < e.hh * 1.3 + u * 0.3) return;
        // le patineur qui bouge est vu par la caméra : on ignore son propre reflet (voir FLP.trace)
        if (selfBlind && player.trace.covers(x, y, u * 1.4, u * 1.9)) return;
        const k = Math.exp(-((x - player.x) ** 2 + (y - player.y) ** 2) / SIGMA2) + 0.005;
        player.sx += x * k;
        player.sy += y * k;
        player.sw += k;
        player.n++;
      }

      function movePlayer(dt, motion) {
        const p = player;
        p.sx = p.sy = p.sw = p.n = 0;
        p.trace.add(p.x, p.y, time);
        selfBlind = !motion.limbPose;
        motion.forEachHit(onHit);
        if (p.n >= 2) {
          p.tx = p.sx / p.sw;
          p.ty = p.sy / p.sw;
        }
        const k = Math.min(1, dt * 12), lim = PLAYER_VMAX * dt;
        let dx = (p.tx - p.x) * k, dy = (p.ty - p.y) * k;
        const d = Math.hypot(dx, dy);
        if (d > lim) {
          dx *= lim / d;
          dy *= lim / d;
        }
        const x0 = p.x, y0 = p.y;
        p.x = FLP.clamp(p.x + dx, u, w - u);
        p.y = FLP.clamp(p.y + dy, YMIN, YMAX);
        if (dt > 0) {
          p.vx = (p.x - x0) / dt;
          p.vy = (p.y - y0) / dt;
        }
        p.step += dt * (5 + Math.hypot(p.vx, p.vy) / u);
      }

      function shadow(ctx, x, y, rx) {
        ctx.fillStyle = 'rgba(11,37,64,0.16)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, rx * 0.28, 0, 0, FLP.TAU);
        ctx.fill();
      }

      // Réduire une grande image à chaque dessin coûte cher : chaque morceau d'image est réduit une seule
      // fois à sa taille d'affichage, puis recopié tel quel.
      const sizedCache = new Map();
      function sized(img, sx, sy, sw, sh, dw, dh) {
        const key = `${img.src}|${sx}|${sy}|${Math.round(dw)}`;
        let c = sizedCache.get(key);
        if (!c) {
          c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(dw));
          c.height = Math.max(1, Math.round(dh));
          c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
          sizedCache.set(key, c);
        }
        return c;
      }
      const whole = (img, dw) => sized(img, 0, 0, img.naturalWidth, img.naturalHeight, dw, (dw * img.naturalHeight) / img.naturalWidth);

      // La glace : une bande de deux images côte à côte, la seconde retournée pour se raccorder sans couture,
      // préparée une fois à la taille de l'écran (1080 lignes au plus) avec son voile clair. Ce voile
      // l'adoucit : moins elle est contrastée, moins la caméra prend son défilement pour un mouvement.
      let strip = null;
      function buildStrip() {
        const sh = Math.min(Math.round(h), 1080), tw = Math.round((sh * ICE.naturalWidth) / ICE.naturalHeight);
        const c = document.createElement('canvas');
        c.width = tw * 2;
        c.height = sh;
        const g = c.getContext('2d');
        g.drawImage(ICE, 0, 0, tw, sh);
        g.save();
        g.translate(tw * 2, 0);
        g.scale(-1, 1);
        g.drawImage(ICE, 0, 0, tw, sh);
        g.restore();
        g.fillStyle = 'rgba(197,228,247,0.3)';
        g.fillRect(0, 0, tw * 2, sh);
        return c;
      }

      // Dessine une pose d'une planche : (x, feet) est le point du sol à l'aplomb du personnage, k l'échelle.
      function pose(ctx, img, f, x, feet, k) {
        ctx.drawImage(sized(img, f[0], f[1], f[2], f[3], f[2] * k, f[3] * k), Math.round(x - f[4] * k), Math.round(feet - f[3] * k));
      }
      const skaterFrame = (step) => SKATER.f[Math.floor(step) % SKATER.f.length];

      // Dessin de secours. Personnage de profil, tourné vers +x, centré en (0,0) : tête vers -1,5 u, patins vers +1,5 u.
      function person(ctx, x, y, o) {
        shadow(ctx, x, y + u * 1.5, u * 0.9);
        ctx.save();
        ctx.translate(x, y);
        if (o.fallen) {
          ctx.translate(0, u * 1.1);
          ctx.rotate(-Math.PI / 2);
        }
        ctx.scale(o.dir * (o.squash === undefined ? 1 : o.squash), 1);
        ctx.rotate(0.12);
        ctx.lineCap = 'round';
        const s = Math.sin(o.step);
        const feet = o.arabesque ? [[0.1, 1.4], [-1.25, 0.25]] : [[0.5 * s + 0.1, 1.4], [-0.5 * s - 0.15, 1.38]];
        for (const [fx, fy] of feet) {
          ctx.strokeStyle = o.pants;
          ctx.lineWidth = u * 0.3;
          ctx.beginPath();
          ctx.moveTo(0, u * 0.35);
          ctx.lineTo(fx * u, fy * u);
          ctx.stroke();
          // patin et lame
          ctx.strokeStyle = '#f8f9fa';
          ctx.lineWidth = u * 0.24;
          ctx.beginPath();
          ctx.moveTo(fx * u - u * 0.05, fy * u);
          ctx.lineTo(fx * u + u * 0.22, fy * u);
          ctx.stroke();
          ctx.strokeStyle = '#495057';
          ctx.lineWidth = u * 0.07;
          ctx.beginPath();
          ctx.moveTo(fx * u - u * 0.2, fy * u + u * 0.17);
          ctx.lineTo(fx * u + u * 0.4, fy * u + u * 0.17);
          ctx.stroke();
        }
        if (o.skirt) {
          ctx.fillStyle = o.coat;
          ctx.beginPath();
          ctx.moveTo(-u * 0.1, u * 0.05);
          ctx.lineTo(u * 0.75, u * 0.6);
          ctx.lineTo(-u * 0.75, u * 0.6);
          ctx.fill();
        }
        // buste
        ctx.strokeStyle = o.coat;
        ctx.lineWidth = u * 0.62;
        ctx.beginPath();
        ctx.moveTo(0, u * 0.25);
        ctx.lineTo(u * 0.14, -u * 0.55);
        ctx.stroke();
        // bras
        ctx.strokeStyle = o.sleeve || o.coat;
        ctx.lineWidth = u * 0.24;
        ctx.beginPath();
        if (o.armsUp) {
          ctx.moveTo(u * 0.1, -u * 0.55);
          ctx.lineTo(u * 0.75, -u * 1.25);
          ctx.moveTo(u * 0.1, -u * 0.55);
          ctx.lineTo(-u * 0.7, -u * 1.15);
        } else {
          ctx.moveTo(u * 0.1, -u * 0.55);
          ctx.lineTo(u * (0.15 - 0.55 * s), u * 0.15);
        }
        ctx.stroke();
        if (o.stick !== undefined) {
          // crosse : levée en arrière pendant l'élan
          const a = o.stick;
          ctx.strokeStyle = '#5c3b22';
          ctx.lineWidth = u * 0.12;
          ctx.beginPath();
          ctx.moveTo(u * 0.3, -u * 0.1);
          ctx.lineTo(u * (0.3 + 1.6 * Math.sin(a)), u * (-0.1 + 1.55 * Math.cos(a)));
          ctx.lineTo(u * (0.3 + 1.6 * Math.sin(a) + 0.4 * Math.cos(a)), u * (-0.1 + 1.55 * Math.cos(a) - 0.4 * Math.sin(a)));
          ctx.stroke();
        }
        if (o.scarf) {
          ctx.strokeStyle = o.scarf;
          ctx.lineWidth = u * 0.2;
          ctx.beginPath();
          ctx.moveTo(u * 0.15, -u * 0.72);
          ctx.quadraticCurveTo(-u * 0.5, -u * (0.75 + 0.1 * s), -u * 1.0, -u * (0.55 + 0.15 * s));
          ctx.stroke();
        }
        // tête, puis bonnet ou casque
        const hx = u * 0.2, hy = -u * 1.1, hr = u * 0.34;
        ctx.fillStyle = SKIN;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(hx + hr * 0.5, hy - hr * 0.05, hr * 0.13, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = o.hat;
        ctx.beginPath();
        if (o.helmet) ctx.arc(hx - hr * 0.1, hy - hr * 0.1, hr * 1.12, Math.PI * 0.75, Math.PI * 1.95);
        else if (o.bun) ctx.arc(hx - hr * 0.9, hy - hr * 0.7, hr * 0.5, 0, FLP.TAU);
        else ctx.arc(hx, hy - hr * 0.15, hr * 1.05, Math.PI, FLP.TAU);
        ctx.fill();
        if (o.pompom) {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(hx - hr * 0.2, hy - hr * 1.3, hr * 0.35, 0, FLP.TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      function penguin(ctx, e) {
        const x = e.x, y = e.y;
        if (ready(PENGUIN)) {
          shadow(ctx, x, y + u * 0.4, u * 1.05);
          // l'image comprend la gerbe de glace, derrière lui : le corps reste centré sur sa position
          // l'image comprend la gerbe de glace, derrière lui : le corps reste centré sur sa position
          ctx.drawImage(whole(PENGUIN, u * 2.86), Math.round(x - u * 1.12), Math.round(y - u * 0.43));
          return;
        }
        shadow(ctx, x, y + u * 0.5, u * 1.1);
        // gerbe de glace derrière lui
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < 4; i++) {
          const k = (e.age * 3 + i * 0.25) % 1;
          ctx.beginPath();
          ctx.arc(x + u * (1.1 + k * 1.2), y + u * (0.3 - k * 0.4 * (i % 2 ? 1 : -0.4)), u * 0.12 * (1 - k), 0, FLP.TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#212529';
        ctx.beginPath();
        ctx.ellipse(x, y, u * 1.15, u * 0.5, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#f8f9fa';
        ctx.beginPath();
        ctx.ellipse(x - u * 0.05, y + u * 0.2, u * 0.85, u * 0.26, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#212529';
        ctx.beginPath();
        ctx.arc(x - u * 1.05, y - u * 0.12, u * 0.36, 0, FLP.TAU);
        ctx.ellipse(x + u * 0.1, y - u * 0.45, u * 0.5, u * 0.14, -0.25 + 0.15 * Math.sin(e.age * 9), 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.moveTo(x - u * 1.35, y - u * 0.2);
        ctx.lineTo(x - u * 1.75, y - u * 0.05);
        ctx.lineTo(x - u * 1.35, y + u * 0.06);
        ctx.ellipse(x + u * 1.2, y + u * 0.1, u * 0.22, u * 0.1, 0.3, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x - u * 1.15, y - u * 0.2, u * 0.08, 0, FLP.TAU);
        ctx.fill();
      }

      function resurfacer(ctx, e) {
        const x = e.x, y = e.y, hw = e.hw, hh = e.hh;
        // Glace fraîchement refaite derrière elle. Avec l'image, elle roule vers la droite, dans le même sens
        // que le joueur mais moins vite que la glace ne défile : elle recule à l'écran, et sa trace est à
        // gauche. Le dessin de secours, lui, est tourné vers la gauche : sa trace est à droite.
        const img = ready(ZAMBONI), side = img ? -1 : 1, x0 = x + side * hw * 0.6;
        const g = ctx.createLinearGradient(x + side * hw, 0, x + side * (hw + u * 9), 0);
        g.addColorStop(0, 'rgba(255,255,255,0.5)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(x0, x0 + side * u * 9), y + hh * 0.55, u * 9, hh * 0.6);
        shadow(ctx, x, y + hh * 1.1, hw * 1.05);
        if (img) {
          const z = whole(ZAMBONI, hw * 2.1);
          ctx.drawImage(z, Math.round(x - z.width / 2), Math.round(y + hh * 1.15 - z.height));
          return;
        }
        ctx.fillStyle = '#1971c2';
        ctx.beginPath();
        ctx.roundRect(x - hw, y - hh * 0.25, hw * 2, hh * 1.1, u * 0.25);
        ctx.fill();
        ctx.fillStyle = '#e7f5ff'; // benne à neige, à l'avant
        ctx.beginPath();
        ctx.roundRect(x - hw, y - hh * 0.75, hw * 1.15, hh * 0.6, u * 0.2);
        ctx.fill();
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(x - hw, y + hh * 0.3, hw * 2, hh * 0.14);
        // conducteur
        ctx.fillStyle = '#e03131';
        ctx.fillRect(x + hw * 0.35, y - hh * 0.7, hw * 0.3, hh * 0.5);
        ctx.fillStyle = SKIN;
        ctx.beginPath();
        ctx.arc(x + hw * 0.5, y - hh * 0.9, u * 0.3, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#212529';
        ctx.beginPath();
        ctx.arc(x - hw * 0.55, y + hh * 0.85, u * 0.45, 0, FLP.TAU);
        ctx.arc(x + hw * 0.5, y + hh * 0.85, u * 0.45, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#495057';
        ctx.fillRect(x + hw * 0.8, y + hh * 0.75, hw * 0.3, hh * 0.3);
      }

      function drawEntity(ctx, e) {
        if (e.type === 'pingouin') return penguin(ctx, e);
        if (e.type === 'surfaceuse') return resurfacer(ctx, e);
        if (e.type === 'palet') {
          ctx.strokeStyle = 'rgba(11,37,64,0.3)';
          ctx.lineWidth = u * 0.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x - e.vx * 0.06, e.y - e.vy * 0.06);
          ctx.stroke();
          if (ready(PUCK)) {
            const c = whole(PUCK, u * 0.45); // quatre fois plus gros qu'un vrai palet, qui serait invisible
            ctx.drawImage(c, Math.round(e.x - c.width / 2), Math.round(e.y - c.height / 2));
            return;
          }
          ctx.fillStyle = '#212529';
          ctx.beginPath();
          ctx.ellipse(e.x, e.y, u * 0.34, u * 0.2, 0, 0, FLP.TAU);
          ctx.fill();
          return;
        }
        const step = e.age * 7 + e.ph, feet = e.y + u * 1.5;
        if (e.type === 'patineur' && ready(SKATER.img)) {
          shadow(ctx, e.x, feet, u * 0.9);
          return pose(ctx, SKATER.img, skaterFrame(step), e.x, feet, (u * 2.9) / SKATER.ref); // penché : un peu moins haut que debout
        }
        if (e.type === 'hockeyeur' && ready(HOCKEY.img)) {
          // il patine, arme sa crosse et frappe pendant l'élan, puis accompagne son tir
          let i = Math.floor(step / 3) % 2;
          if (e.wind > 0) i = 3 + Math.min(4, Math.floor((1 - e.wind / WIND) * 5));
          else if (e.follow > 0) i = e.follow > FOLLOW / 2 ? 8 : 9;
          shadow(ctx, e.x, feet, u * 0.9);
          return pose(ctx, HOCKEY.img, HOCKEY.f[i], e.x, feet, (u * 2.8) / HOCKEY.ref); // il patine fléchi
        }
        if (e.type === 'artistique' && DANCER.every((d) => ready(d.img))) {
          // en pirouette, elle tourne sur elle-même ; sinon elle est de profil, dans le sens de sa course
          const d = DANCER[e.spin ? Math.floor(e.age * 10) % 4 : e.dir < 0 ? 1 : 3], k = (u * 2.9) / DANCER_REF;
          shadow(ctx, e.x, feet, u * 0.9);
          return pose(ctx, d.img, [0, 0, d.img.naturalWidth, d.img.naturalHeight, d.ax], e.x, feet, k);
        }
        if (e.type === 'patineur') person(ctx, e.x, e.y, { dir: -1, step, coat: e.color, pants: '#343a40', hat: '#f8f9fa' });
        else if (e.type === 'hockeyeur')
          person(ctx, e.x, e.y, { dir: -1, step, coat: '#f8f9fa', sleeve: e.color, pants: e.color, hat: e.color, helmet: true, stick: e.wind > 0 ? -2.2 : 0.55 });
        else
          person(ctx, e.x, e.y, {
            dir: e.dir, step, coat: '#f06595', pants: SKIN, hat: '#5c3b22', bun: true, skirt: true,
            arabesque: !e.spin, armsUp: true, squash: e.spin ? Math.cos(e.age * 14) : 1,
          });
      }

      return {
        update(dt, motion) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.5;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          K = 1 + Math.min(KMAX - 1, t / K_TIME);
          scroll += V * K * dt;
          movePlayer(dt, motion);
          moveObstacles(dt);
          if (down > 0) {
            // au tapis : plus rien n'arrive, ce qui était en piste finit de passer
            down -= dt;
            if (down <= 0) {
              t = 0;
              spawnIn = 1.2;
            }
            return;
          }
          const before = Math.floor(t / 10);
          t += dt;
          if (Math.floor(t / 10) > before) FLP.sound.play(660, 0.15, 'triangle', 0.1, 1.5);
          if ((spawnIn -= dt) <= 0) {
            spawn();
            spawnIn = Math.max(0.5, 1.5 - t * 0.012) * FLP.rand(0.7, 1.3);
          }
          for (const e of E)
          {
            // choc : les emprises au sol se touchent (deux ellipses, comparées comme une seule de rayons cumulés)
            const dx = (e.x - player.x) / (e.rx + PLAYER.rx * u);
            const dy = (e.y + e.foot - player.y - PLAYER.foot * u) / (e.ry + PLAYER.ry * u);
            if (dx * dx + dy * dy < 1) return crash(e);
          }
        },
        draw(ctx) {
          if (ready(ICE)) {
            if (!strip) strip = buildStrip();
            // la bande défile, suivie d'elle-même quand elle ne couvre plus tout l'écran
            const period = (strip.width * h) / strip.height, off = Math.round(scroll % period);
            for (let x = -off; x < w; x += period) {
              if (strip.height === Math.round(h)) ctx.drawImage(strip, x, 0);
              else ctx.drawImage(strip, x, 0, period, h);
            }
          } else {
            // dessin de secours : glace unie, traces de patins et lignes de la piste
            ctx.fillStyle = '#c5e4f7';
            ctx.fillRect(0, 0, w, h);
            // traces de patins et lignes de la piste, peu contrastées pour ne pas tromper la caméra
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = Math.max(1, S * 0.003);
            ctx.beginPath();
            for (const s of scratches) {
              const x = ((((s.x - scroll) % (w + S * 0.4)) + w + S * 0.4) % (w + S * 0.4)) - S * 0.2;
              ctx.moveTo(x + Math.cos(s.a0) * s.r, s.y + Math.sin(s.a0) * s.r * 0.4);
              ctx.ellipse(x, s.y, s.r, s.r * 0.4, 0, s.a0, s.a0 + s.len);
            }
            ctx.stroke();
            const gap = Math.max(w * 0.45, S * 0.6);
            for (let i = 0, x = -(scroll % (gap * 2)); x < w + gap; x += gap, i++) {
              ctx.fillStyle = i % 2 ? 'rgba(224,49,49,0.16)' : 'rgba(25,113,194,0.16)';
              ctx.fillRect(x, B, S * 0.012, h - 2 * B);
            }
          }
          // balustrades
          for (const y of [0, h - B]) {
            ctx.fillStyle = '#f8f9fa';
            ctx.fillRect(0, y, w, B);
            const pw = S * 0.3;
            for (let i = 0, x = -(scroll % (pw * 3)); x < w; x += pw, i++) {
              ctx.fillStyle = ['rgba(25,113,194,0.3)', 'rgba(224,49,49,0.3)', 'rgba(47,158,68,0.3)'][i % 3];
              ctx.fillRect(x + pw * 0.1, y + B * 0.25, pw * 0.8, B * 0.5);
            }
            ctx.fillStyle = '#fab005';
            ctx.fillRect(0, y ? y : B - B * 0.12, w, B * 0.12);
          }

          // personnages du fond vers l'avant
          // du fond vers l'avant : celui dont les patins sont le plus bas à l'écran est devant
          const list = E.slice().sort((p, q) => p.y + p.foot - (q.y + q.foot));
          let drawn = false;
          const drawPlayer = () => {
            drawn = true;
            const p = player, fallen = down > 0;
            if (!fallen || Math.floor(time * 6) % 2) {
              ctx.strokeStyle = '#fab005';
              ctx.lineWidth = u * 0.14;
              ctx.beginPath();
              ctx.ellipse(p.x, p.y + u * 1.5, u * 1.6, u * 0.5, 0, 0, FLP.TAU);
              ctx.stroke();
            }
            if (ready(TREX.img)) {
              const k = (u * 4.35) / TREX.ref; // nettement plus grand que les patineurs
              if (fallen) {
                // au tapis : couché sur le dos
                ctx.save();
                ctx.translate(p.x, p.y + u * 1.1);
                ctx.rotate(-Math.PI / 2);
                pose(ctx, TREX.img, TREX.f[0], 0, u * 1.5, k);
                ctx.restore();
              } else {
                shadow(ctx, p.x, p.y + u * 1.5, u * 1.25);
                pose(ctx, TREX.img, TREX.f[Math.floor(p.step / 1.3) % TREX.f.length], p.x, p.y + u * 1.5, k);
              }
            } else person(ctx, p.x, p.y, { dir: 1, step: p.step, coat: '#e03131', pants: '#1c3d5a', hat: '#fab005', pompom: true, scarf: '#fab005', fallen });
          };
          for (const e of list) {
            if (!drawn && e.y + e.foot > player.y + PLAYER.foot * u) drawPlayer();
            drawEntity(ctx, e);
          }
          if (!drawn) drawPlayer();

          for (const p of P) {
            ctx.fillStyle = `rgba(250,176,5,${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, S * 0.012 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }

          ctx.textBaseline = 'middle';
          const m = B + S * 0.03, fs = S * 0.07;
          if (down > 0) {
            ctx.fillStyle = 'rgba(11,37,64,0.55)';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fff';
            ctx.font = `800 ${Math.round(S * 0.1)}px system-ui, sans-serif`;
            ctx.fillText('Chute !', w / 2, h * 0.3);
            ctx.font = `800 ${Math.round(S * 0.14)}px system-ui, sans-serif`;
            ctx.fillStyle = '#ffd43b';
            ctx.fillText(`${Math.floor(last)} s`, w / 2, h * 0.47);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.fillText(`Record : ${Math.floor(best)} s  ·  On repart dans ${Math.ceil(down)} s`, w / 2, h * 0.62);
          } else {
            ctx.fillStyle = INK;
            ctx.textAlign = 'left';
            ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
            ctx.fillText(`${Math.floor(t)} s`, m, m + fs * 0.5);
            ctx.textAlign = 'right';
            ctx.font = `700 ${Math.round(fs * 0.55)}px system-ui, sans-serif`;
            ctx.fillText(`Record : ${Math.floor(best)} s`, w - m, m + fs * 0.5);
          }
        },
      };
    },
  });
})();
