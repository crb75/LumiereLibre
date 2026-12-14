// Le chat et le sapin : un chat se promène dans le sapin de Noël et fait tomber des boules.
// En bas, deux souris portent un panier qui suit le joueur : il faut rattraper les boules.
// Une boule qui touche le sol se casse et coûte une vie. Rouge, bleue, argentée, dorée : 1, 3, 5 ou 10 points.
(function () {
  const FLP = window.FLP;
  const LIVES = 5, PAUSE = 8;
  const ZONE = 0.6; // seuls les mouvements dans le bas de l'image (au-delà de cette hauteur) guident le panier
  const ORNAMENTS = 14, REGROW = 3; // boules accrochées, et délai avant qu'une boule tombée soit remplacée
  // w : fréquence relative de chaque couleur
  // s : la boule dans la planche d'images : [bord gauche, largeur, x du centre, y du centre, rayon]
  const KINDS = [
    { pts: 1, w: 50, color: '#ff6b6b', rgb: '255,107,107', s: [1, 152, 76.5, 117, 76] },
    { pts: 3, w: 28, color: '#4dabf7', rgb: '77,171,247', s: [484, 156, 561.5, 119, 78] },
    { pts: 5, w: 15, color: '#dee2e6', rgb: '222,226,230', s: [645, 155, 722, 117, 77.5] },
    { pts: 10, w: 7, color: '#ffd43b', rgb: '255,212,59', s: [156, 150, 230.5, 113, 75] },
  ];
  const TOTAL_W = KINDS.reduce((s, k) => s + k.w, 0);
  // Images (fond transparent) ; si l'une manque, le jeu dessine lui-même ce qu'elle représente.
  const load = (src) => Object.assign(new Image(), { src });
  const ready = (img) => img.complete && img.naturalWidth > 0;
  // Le chaton : une planche de 3 x 3 cases de CAT_W x CAT_H pixels, le chaton au milieu de chaque case.
  // En haut : il court vers la gauche, il est assis de face, il court vers la droite. Au milieu : il bondit
  // vers le haut (à gauche, tout droit, à droite). En bas : il plonge (à gauche, tout droit, à droite).
  const catSheet = load('img/chaton.webp');
  const CAT_W = 400, CAT_H = 345;
  // case [colonne, rangée] pour chacune des huit directions de course, à partir de la droite, dans le sens
  // des aiguilles d'une montre (à l'écran : droite, bas à droite, bas, bas à gauche, gauche…)
  const CAT_RUN = [[2, 0], [2, 2], [1, 2], [0, 2], [0, 0], [0, 1], [1, 1], [2, 1]];
  // Les boules : une planche de 800 x 203 pixels (voir `s` dans KINDS).
  const ballSheet = load('img/boules.png');
  const SHEET_H = 203;
  // Les deux souris et leur panier (img/souris.webp), trois poses l'une sous l'autre : à l'arrêt, puis en
  // train de déplacer le panier vers la droite, puis vers la gauche. Pour chaque pose : y et h, sa bande
  // dans l'image ; cx, le milieu du panier ; rim, la largeur de son bord ; bottom, la ligne de son fond
  // (posée au sol), comptée depuis le haut de la bande.
  const carryImg = load('img/souris.webp');
  const CARRY = {
    still: { y: 0, h: 197, cx: 333, rim: 300, bottom: 191 },
    right: { y: 197, h: 169, cx: 331, rim: 291, bottom: 165 },
    left: { y: 366, h: 166, cx: 318, rim: 294, bottom: 160 },
  };
  // Le sapin, sans décor autour : sur le fond sombre du jeu, l'image projetée reste peu lumineuse et la
  // caméra distingue mieux les joueurs. Dans l'image (1000 x 750) : la cime est en (497, 2) et le feuillage
  // descend jusqu'à la ligne 660, au-dessus du tapis rouge.
  const treeImg = load('img/sapin.png');
  const TREE = { w: 1000, h: 750, x: 497, y: 2, leaves: 658 };

  FLP.register({
    id: 'sapin',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Le chat et le sapin',
    desc: 'Le chat fait tomber les boules du sapin : rattrapez-les avec le panier des souris !',
    icon: '🎄',
    colors: ['#2f9e44', '#3b1d1d'],
    create(w, h) {
      const S = Math.min(w, h);
      const cx = w / 2;
      const top = h * 0.08, TH = Math.min(h * 0.711, w * 0.645); // sommet et hauteur du feuillage
      const HB = TH * 0.68; // demi-largeur du sapin à sa base
      const FY = h * 0.94; // sol : là où les boules se cassent
      const RB = S * 0.032; // rayon d'une boule
      const BW = S * 0.192, BH = S * 0.102; // panier
      const RY = FY - BH; // hauteur du bord du panier
      const MS = S * 0.036; // taille d'une souris
      const BMIN = BW / 2 + MS * 3, BMAX = w - BMIN;
      const BASKET_VMAX = S * 2.2;
      const SIGMA2 = (S * 0.25) ** 2; // portée dans laquelle le panier « s'accroche » à son joueur
      const IGNORE2 = (RB * 2.6) ** 2; // la caméra voit tomber les boules projetées : on ignore ce qui les entoure
      const CS = S * 0.065; // taille du chat

      // point au hasard dans le feuillage (v : 0 au sommet, 1 à la base)
      function inTree() {
        const v = 0.22 + 0.73 * Math.sqrt(Math.random());
        return { x: cx + FLP.rand(-0.6, 0.6) * HB * v, y: top + TH * v };
      }
      function pickKind() {
        let r = FLP.rand(TOTAL_W);
        for (let i = 0; i < KINDS.length; i++) if ((r -= KINDS[i].w) < 0) return i;
        return 0;
      }
      const hang = () => Object.assign(inTree(), { kind: pickKind(), grow: 0, wait: 0 });

      const ornaments = [];
      for (let i = 0; i < ORNAMENTS; i++) ornaments.push(Object.assign(hang(), { grow: 1 }));
      const lights = [];
      for (let i = 0; i < 26; i++) lights.push(Object.assign(inTree(), { ph: FLP.rand(FLP.TAU), hue: [48, 0, 200, 130][i % 4] }));
      const cat = { x: cx, y: top + TH * 0.5, dir: 1, run: 0, target: null, goal: null, state: 'rest', t: 1.5, step: 0 };
      const basket = { x: cx, tx: cx, vx: 0, dir: 1, moved: -1, step: 0, sx: 0, sw: 0, n: 0, bump: 0, trace: FLP.trace() };
      let selfBlind = true;
      const falling = [], P = [], labels = [];
      let score = 0, best = 0, lives = LIVES, caught = 0, pause = 0, time = 0, hurt = 0;

      function reset() {
        score = caught = 0;
        lives = LIVES;
        falling.length = 0;
        cat.state = 'rest';
        cat.t = 1.5;
      }

      function shatter(b) {
        const k = KINDS[b.kind];
        for (let j = 0; j < 16; j++) {
          const a = -FLP.rand(Math.PI), sp = S * FLP.rand(0.15, 0.5);
          P.push({ x: b.x, y: FY - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rgb: k.rgb, shard: true, rot: FLP.rand(FLP.TAU) });
        }
        // bruit de verre brisé : deux éclats aigus qui retombent
        FLP.sound.play(2400, 0.09, 'square', 0.12, 0.35);
        FLP.sound.play(3300, 0.16, 'sawtooth', 0.08, 0.25);
        hurt = 1;
        if (--lives <= 0) {
          best = Math.max(best, score);
          pause = PAUSE;
          falling.length = 0;
          FLP.sound.play(300, 0.6, 'triangle', 0.2, 0.3);
        }
      }

      function collect(b) {
        const k = KINDS[b.kind];
        score += k.pts;
        caught++;
        basket.bump = 1;
        labels.push({ x: b.x, y: RY - RB, text: `+${k.pts}`, life: 1, color: k.color });
        for (let j = 0; j < 8; j++) {
          const a = -FLP.rand(Math.PI), sp = S * FLP.rand(0.08, 0.25);
          P.push({ x: b.x, y: RY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, rgb: k.rgb });
        }
        FLP.sound.play(520 + k.pts * 50, 0.14, 'sine', 0.14, 1.5);
      }

      // Le chat marche jusqu'à une boule accrochée, lui donne un coup de patte, se repose, recommence.
      // Comme il doit se déplacer entre deux boules, deux chutes éloignées ne sont jamais simultanées.
      function moveCat(dt) {
        const playing = pause <= 0;
        if (cat.state === 'rest') {
          cat.t -= dt;
          if (cat.t > 0) return;
          const ready = ornaments.filter((o) => o.grow >= 1);
          cat.target = playing && ready.length ? ready[Math.floor(FLP.rand(ready.length))] : null;
          cat.goal = cat.target ? { x: cat.target.x, y: cat.target.y - CS * 0.6 } : inTree();
          cat.state = 'walk';
        } else if (cat.state === 'walk') {
          const dx = cat.goal.x - cat.x, dy = cat.goal.y - cat.y, d = Math.hypot(dx, dy);
          const sp = S * Math.min(0.7, 0.3 + 0.012 * caught) * dt;
          if (Math.abs(dx) > 1) cat.dir = dx > 0 ? 1 : -1;
          if (d > sp) cat.run = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8; // l'une des huit directions
          cat.step += dt * 10;
          if (d > sp) {
            cat.x += (dx / d) * sp;
            cat.y += (dy / d) * sp;
            return;
          }
          cat.x = cat.goal.x;
          cat.y = cat.goal.y;
          cat.state = cat.target && playing ? 'swipe' : 'rest';
          cat.t = cat.state === 'swipe' ? 0.35 : 1;
        } else {
          cat.t -= dt;
          if (cat.t > 0) return;
          const o = cat.target;
          if (pause <= 0 && o.grow >= 1) {
            falling.push({ x: o.x, y: o.y, vy: 0, kind: o.kind, prevY: o.y });
            Object.assign(o, hang(), { wait: REGROW });
            FLP.sound.play(900, 0.05, 'triangle', 0.06, 0.7);
          }
          cat.state = 'rest';
          cat.t = Math.max(0.4, 1.8 - 0.06 * caught);
        }
      }

      // Le panier vise le barycentre des mouvements du bas de l'image, pondéré vers sa position
      // actuelle : il reste avec le joueur qu'il suit déjà plutôt que de flotter entre plusieurs.
      function onHit(nx, ny) {
        if (ny < ZONE) return;
        const x = nx * w, y = ny * h;
        for (const b of falling) if ((x - b.x) ** 2 + (y - b.y) ** 2 < IGNORE2) return;
        // le panier et les souris qui bougent sont vus par la caméra : on ignore leur reflet (voir FLP.trace)
        if (selfBlind && basket.trace.covers(x, y, BW / 2 + MS * 3.3, BH * 0.8)) return;
        const k = Math.exp(-((x - basket.x) ** 2) / SIGMA2) + 0.02;
        basket.sx += x * k;
        basket.sw += k;
        basket.n++;
      }

      function moveBasket(dt, motion) {
        basket.sx = basket.sw = basket.n = 0;
        basket.trace.add(basket.x, (RY + FY) / 2, time);
        selfBlind = !motion.limbPose;
        motion.forEachHit(onHit);
        if (basket.n >= 2) basket.tx = basket.sx / basket.sw;
        const lim = BASKET_VMAX * dt;
        const d = FLP.clamp((basket.tx - basket.x) * Math.min(1, dt * 12), -lim, lim);
        const x0 = basket.x;
        basket.x = FLP.clamp(basket.x + d, BMIN, BMAX);
        basket.vx = dt > 0 ? (basket.x - x0) / dt : 0;
        if (Math.abs(basket.vx) > S * 0.03) {
          basket.dir = basket.vx > 0 ? 1 : -1;
          basket.moved = time;
          basket.step += Math.abs(basket.vx) * dt / (MS * 0.5);
        }
        basket.bump = Math.max(0, basket.bump - dt * 5);
      }

      function ball(ctx, x, y, r, k) {
        if (ready(ballSheet)) {
          const [x0, sw, sx, sy, sr] = k.s, q = r / sr;
          ctx.drawImage(ballSheet, x0, 0, sw, SHEET_H, x - (sx - x0) * q, y - sy * q, sw * q, SHEET_H * q);
          return;
        }
        ctx.fillStyle = '#ced4da';
        ctx.fillRect(x - r * 0.22, y - r * 1.28, r * 0.44, r * 0.4);
        ctx.fillStyle = k.color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.ellipse(x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.18, -0.7, 0, FLP.TAU);
        ctx.fill();
      }

      function drawTree(ctx) {
        if (ready(treeImg)) {
          const k = TH / TREE.leaves;
          ctx.drawImage(treeImg, cx - TREE.x * k, top - TREE.y * k, TREE.w * k, TREE.h * k);
        } else {
          // dessin de secours : tronc, pot, feuillage et guirlande
          ctx.fillStyle = '#5a3a1e';
          ctx.fillRect(cx - HB * 0.07, top + TH - 2, HB * 0.14, FY - top - TH);
          ctx.fillStyle = '#c92a2a';
          ctx.beginPath();
          ctx.moveTo(cx - HB * 0.17, FY - S * 0.07);
          ctx.lineTo(cx + HB * 0.17, FY - S * 0.07);
          ctx.lineTo(cx + HB * 0.13, FY);
          ctx.lineTo(cx - HB * 0.13, FY);
          ctx.fill();
          // quatre étages qui se chevauchent, les plus bas plus sombres
          for (let i = 3; i >= 0; i--) {
            const y0 = top + TH * 0.2 * i, y1 = top + TH * (0.4 + 0.2 * i), hw = HB * (0.4 + 0.2 * i);
            ctx.fillStyle = ['#2f9e44', '#2b8a3e', '#237032', '#1c5c29'][i];
            ctx.beginPath();
            ctx.moveTo(cx, y0);
            ctx.lineTo(cx + hw, y1);
            ctx.quadraticCurveTo(cx, y1 + TH * 0.035, cx - hw, y1);
            ctx.closePath();
            ctx.fill();
          }
          // guirlande lumineuse : scintillement lent, pour ne pas être pris pour un mouvement
          for (const l of lights) {
            ctx.fillStyle = `hsla(${l.hue},100%,75%,${0.45 + 0.35 * Math.sin(time * 1.2 + l.ph)})`;
            ctx.beginPath();
            ctx.arc(l.x, l.y, S * 0.006, 0, FLP.TAU);
            ctx.fill();
          }
        }
        // étoile
        ctx.fillStyle = '#ffe066';
        ctx.shadowColor = '#ffe066';
        ctx.shadowBlur = S * 0.03;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5, r = S * (i % 2 ? 0.018 : 0.042);
          ctx.lineTo(cx + Math.cos(a) * r, top + Math.sin(a) * r);
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Le chaton : à l'arrêt, assis de face ; en route vers une boule, il court ou bondit dans le sens de
      // sa course (huit directions) ; pour le coup de patte, il plonge vers la boule, du côté d'où il vient.
      function drawCat(ctx) {
        if (!ready(catSheet)) return drawSpareCat(ctx);
        const u = CS, cw = u * 3.4, ch = (cw * CAT_H) / CAT_W;
        let cell = [1, 0], rot = 0, dy = 0, sx = 1, sy = 1;
        if (cat.state === 'rest') sy = 1 + 0.015 * Math.sin(time * 2.2); // il respire
        else if (cat.state === 'walk') {
          cell = CAT_RUN[cat.run];
          rot = Math.sin(cat.step) * 0.08 * cat.dir;
          dy = -Math.abs(Math.sin(cat.step * 0.5)) * u * 0.3;
          sx = 1 + 0.05 * Math.cos(cat.step);
        } else {
          const k = Math.sin((1 - cat.t / 0.35) * Math.PI);
          cell = [cat.dir > 0 ? 2 : 0, 2];
          rot = 0.2 * k * cat.dir;
          dy = u * 0.15 * k;
        }
        ctx.save();
        ctx.translate(cat.x, cat.y + dy);
        ctx.scale(sx, sy);
        ctx.rotate(rot);
        ctx.drawImage(catSheet, cell[0] * CAT_W, cell[1] * CAT_H, CAT_W, CAT_H, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      }

      // dessin de secours
      function drawSpareCat(ctx) {
        const u = CS, walking = cat.state === 'walk', swipe = cat.state === 'swipe';
        ctx.save();
        ctx.translate(cat.x, cat.y + (walking ? Math.abs(Math.sin(cat.step)) * -u * 0.08 : 0));
        ctx.scale(cat.dir, 1);
        ctx.lineCap = 'round';
        // queue
        ctx.strokeStyle = '#e8590c';
        ctx.lineWidth = u * 0.22;
        ctx.beginPath();
        ctx.moveTo(-u * 0.95, 0);
        ctx.quadraticCurveTo(-u * 1.7, -u * 0.1, -u * 1.55, -u * (0.9 + 0.2 * Math.sin(time * 3)));
        ctx.stroke();
        // pattes
        ctx.lineWidth = u * 0.24;
        ctx.beginPath();
        for (const [px, ph] of [[-0.6, 0], [0.45, Math.PI]]) {
          const sw = walking ? Math.sin(cat.step + ph) * u * 0.25 : 0;
          ctx.moveTo(px * u, u * 0.3);
          ctx.lineTo(px * u + sw, u * 0.78);
        }
        ctx.stroke();
        // corps
        ctx.fillStyle = '#fd7e14';
        ctx.beginPath();
        ctx.ellipse(0, 0, u * 1.05, u * 0.55, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.strokeStyle = '#e8590c';
        ctx.lineWidth = u * 0.1;
        ctx.beginPath();
        for (const sx of [-0.45, -0.1, 0.25]) {
          ctx.moveTo(sx * u, -u * 0.5);
          ctx.lineTo(sx * u + u * 0.08, -u * 0.15);
        }
        ctx.stroke();
        // patte qui donne le coup
        if (swipe) {
          const k = Math.sin((1 - cat.t / 0.35) * Math.PI);
          ctx.strokeStyle = '#fd7e14';
          ctx.lineWidth = u * 0.24;
          ctx.beginPath();
          ctx.moveTo(u * 0.7, u * 0.2);
          ctx.lineTo(u * (0.7 + 0.3 * k), u * (0.5 + 0.35 * k));
          ctx.stroke();
        }
        // tête
        const hx = u * 1.05, hy = -u * 0.45;
        ctx.fillStyle = '#fd7e14';
        ctx.beginPath();
        ctx.arc(hx, hy, u * 0.48, 0, FLP.TAU);
        for (const sx of [-1, 1]) {
          ctx.moveTo(hx + sx * u * 0.42, hy - u * 0.2);
          ctx.lineTo(hx + sx * u * 0.36, hy - u * 0.78);
          ctx.lineTo(hx + sx * u * 0.08, hy - u * 0.42);
        }
        ctx.fill();
        ctx.fillStyle = '#fff3bf';
        ctx.beginPath();
        ctx.ellipse(hx + u * 0.06, hy + u * 0.18, u * 0.24, u * 0.17, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#1b1210';
        for (const sx of [-0.17, 0.25]) {
          ctx.beginPath();
          ctx.ellipse(hx + sx * u, hy - u * 0.08, u * 0.06, u * 0.09, 0, 0, FLP.TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#ff8fa3';
        ctx.beginPath();
        ctx.arc(hx + u * 0.06, hy + u * 0.1, u * 0.06, 0, FLP.TAU);
        ctx.fill();
        ctx.restore();
      }

      // souris vue de profil, museau vers +x ; side = -1 à gauche du panier, +1 à droite
      function drawMouse(ctx, side) {
        const u = MS, moving = Math.abs(basket.vx) > S * 0.03;
        const x = basket.x + side * (BW / 2 + u * 1.5);
        const y = FY - u * 0.75 - (moving ? Math.abs(Math.sin(basket.step + (side > 0 ? 1.5 : 0))) * u * 0.15 : 0);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(basket.dir, 1);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#f4a6b8';
        ctx.lineWidth = u * 0.12;
        ctx.beginPath();
        ctx.moveTo(-u * 0.9, u * 0.2);
        ctx.quadraticCurveTo(-u * 1.7, u * 0.5, -u * 1.9, -u * 0.2);
        ctx.stroke();
        ctx.strokeStyle = '#868e96';
        ctx.lineWidth = u * 0.2;
        ctx.beginPath();
        for (const [px, ph] of [[-0.45, 0], [0.4, Math.PI]]) {
          const sw = moving ? Math.sin(basket.step + ph) * u * 0.25 : 0;
          ctx.moveTo(px * u, u * 0.3);
          ctx.lineTo(px * u + sw, u * 0.75);
        }
        ctx.stroke();
        ctx.fillStyle = '#adb5bd';
        ctx.beginPath();
        ctx.ellipse(0, 0, u, u * 0.6, 0, 0, FLP.TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(u * 0.6, -u * 0.5);
        ctx.lineTo(u * 1.55, u * 0.1);
        ctx.lineTo(u * 0.6, u * 0.45);
        ctx.fill();
        ctx.fillStyle = '#f4a6b8';
        ctx.beginPath();
        ctx.arc(u * 0.55, -u * 0.62, u * 0.36, 0, FLP.TAU);
        ctx.arc(u * 1.55, u * 0.1, u * 0.12, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#1b1210';
        ctx.beginPath();
        ctx.arc(u * 0.95, -u * 0.12, u * 0.09, 0, FLP.TAU);
        ctx.fill();
        // bras tendu vers le panier
        ctx.restore();
        ctx.strokeStyle = '#868e96';
        ctx.lineWidth = u * 0.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - side * u * 0.5, y);
        ctx.lineTo(basket.x + side * BW * 0.5, RY + BH * 0.25);
        ctx.stroke();
      }

      function drawBasket(ctx) {
        const x = basket.x, y0 = RY + basket.bump * BH * 0.08, hw = BW / 2;
        ctx.fillStyle = '#b3742e';
        ctx.beginPath();
        ctx.moveTo(x - hw, y0);
        ctx.lineTo(x + hw, y0);
        ctx.lineTo(x + hw * 0.78, FY);
        ctx.lineTo(x - hw * 0.78, FY);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(70,40,10,0.55)';
        ctx.lineWidth = Math.max(1.5, S * 0.004);
        ctx.beginPath();
        for (let i = -6; i <= 6; i++) {
          ctx.moveTo(x + (i * hw) / 3 - BH * 0.5, y0);
          ctx.lineTo(x + (i * hw) / 3 + BH * 0.5, FY);
          ctx.moveTo(x + (i * hw) / 3 + BH * 0.5, y0);
          ctx.lineTo(x + (i * hw) / 3 - BH * 0.5, FY);
        }
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#e0a458';
        ctx.fillRect(x - hw * 1.04, y0 - BH * 0.08, hw * 2.08, BH * 0.2);
      }

      // Les souris et leur panier. Elles gardent la pose « en route » un court instant après s'être arrêtées,
      // pour ne pas changer d'image sans cesse quand le joueur bouge à peine.
      function drawCarriers(ctx) {
        if (!ready(carryImg)) {
          drawMouse(ctx, -1);
          drawBasket(ctx);
          drawMouse(ctx, 1);
          return;
        }
        const moving = time - basket.moved < 0.18;
        const sp = moving ? (basket.dir > 0 ? CARRY.right : CARRY.left) : CARRY.still;
        const k = (BW * 1.05) / sp.rim;
        const hop = moving ? Math.abs(Math.sin(basket.step * 0.8)) * BH * 0.07 : 0; // elles trottinent
        ctx.save();
        ctx.translate(basket.x, FY - hop);
        ctx.scale(1 + 0.04 * basket.bump, 1 - 0.06 * basket.bump); // le panier s'écrase un peu quand une boule y tombe
        ctx.drawImage(carryImg, 0, sp.y, carryImg.naturalWidth, sp.h, -sp.cx * k, -sp.bottom * k, carryImg.naturalWidth * k, sp.h * k);
        ctx.restore();
      }

      return {
        update(dt, motion) {
          time += dt;
          hurt = Math.max(0, hurt - dt * 2);
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.5;
            p.vy += S * 1.2 * dt;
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
          for (const o of ornaments) {
            if (o.wait > 0) o.wait -= dt;
            else if (o.grow < 1) o.grow = Math.min(1, o.grow + dt * 1.5);
          }
          moveCat(dt);
          moveBasket(dt, motion);
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) reset();
            return;
          }
          const vmax = h * Math.min(0.75, 0.36 + 0.008 * caught);
          for (let i = falling.length - 1; i >= 0; i--) {
            const b = falling[i];
            b.prevY = b.y;
            b.vy = Math.min(vmax, b.vy + h * 0.5 * dt);
            b.y += b.vy * dt;
            // rattrapée si elle franchit le bord du panier au-dessus de lui
            if (b.prevY + RB < RY && b.y + RB >= RY && Math.abs(b.x - basket.x) < BW / 2 - RB * 0.2) {
              falling.splice(i, 1);
              collect(b);
            } else if (b.y + RB >= FY) {
              falling.splice(i, 1);
              shatter(b);
              if (pause > 0) break;
            }
          }
        },
        draw(ctx) {
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, '#0b1026');
          bg.addColorStop(1, '#27173a');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#4a2f1b';
          ctx.fillRect(0, h * 0.87, w, h * 0.13);
          ctx.fillStyle = '#5c3b22';
          ctx.fillRect(0, h * 0.87, w, S * 0.008);

          drawTree(ctx);
          for (const o of ornaments) if (o.wait <= 0) ball(ctx, o.x, o.y, RB * 0.85 * o.grow, KINDS[o.kind]);
          drawCat(ctx);
          for (const b of falling) ball(ctx, b.x, b.y, RB, KINDS[b.kind]);
          drawCarriers(ctx);

          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            if (p.shard) {
              const r = S * 0.012;
              ctx.moveTo(p.x + Math.cos(p.rot) * r, p.y + Math.sin(p.rot) * r);
              ctx.lineTo(p.x + Math.cos(p.rot + 2.2) * r, p.y + Math.sin(p.rot + 2.2) * r);
              ctx.lineTo(p.x + Math.cos(p.rot + 4) * r * 0.7, p.y + Math.sin(p.rot + 4) * r * 0.7);
            } else ctx.arc(p.x, p.y, S * 0.008 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(S * 0.06)}px system-ui, sans-serif`;
          for (const l of labels) {
            ctx.globalAlpha = Math.max(0, l.life);
            ctx.fillStyle = l.color;
            ctx.fillText(l.text, l.x, l.y);
          }
          ctx.globalAlpha = 1;

          // score, barème et vies
          const m = S * 0.04, fs = S * 0.06;
          ctx.textAlign = 'left';
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
          ctx.fillText(String(score), m, m + fs * 0.5);
          ctx.font = `700 ${Math.round(fs * 0.5)}px system-ui, sans-serif`;
          KINDS.forEach((k, i) => {
            const y = m + fs * 1.5 + i * fs * 0.75;
            ball(ctx, m + fs * 0.25, y, fs * 0.22, k);
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.fillText(String(k.pts), m + fs * 0.65, y);
          });
          ctx.textAlign = 'right';
          ctx.font = `800 ${Math.round(fs * (1 + 0.3 * hurt))}px system-ui, sans-serif`;
          for (let i = 0; i < LIVES; i++) {
            ctx.fillStyle = i < lives ? '#ff6b6b' : 'rgba(255,255,255,0.18)';
            ctx.fillText('♥', w - m - i * fs * 0.9, m + fs * 0.5);
          }

          if (pause > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, w, h);
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.font = `800 ${Math.round(S * 0.16)}px system-ui, sans-serif`;
            ctx.fillText(`${score} 🎄`, w / 2, h * 0.45);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.fillText(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.62);
          }
        },
      };
    },
  });
})();
