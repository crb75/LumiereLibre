// Saute-dalles : le sol est un damier de dalles vertes. Une ligne de dalles rouges le traverse,
// il faut la franchir en sautant pour rejoindre l'autre bord sans poser le pied sur du rouge.
// À chaque traversée réussie on repart dans l'autre sens, et les motifs se compliquent.
// Comme pour la lave, seuls les pieds comptent (voir motion.limbs).
// À plusieurs, on joue en équipe : la traversée n'est validée que lorsque tout le monde est arrivé.
(function () {
  const FLP = window.FLP;
  const LIVES = 5, PAUSE = 8, COUNT = 3, WAIT = 10, INVULN = 2;
  const TILES = 8; // nombre de dalles dans le petit côté de l'image
  const GREEN = 0, WARN = 1, RED = 2;
  // Départ et arrivée, avec la reconnaissance de pose (voir scan). Distances en dalles.
  const NEAR = 0.25; // un pied compte comme arrivé dès qu'il est à cette distance de la colonne d'arrivée
  const TRAIL = 0.75; // l'autre pied du même joueur peut encore traîner à cette distance derrière le premier seuil
  const START = 1.5; // zone de départ : la première colonne et la moitié de la suivante
  const BEYOND = 3; // on suit encore un pied sorti de l'image par le bord de départ ou d'arrivée, jusqu'à 3 dalles
  const DWELL = 0.15; // durée (s) pendant laquelle tout le monde doit rester à l'arrivée
  const KEEP = 0.6; // durée (s) pendant laquelle un pied perdu de vue à l'arrivée y est encore compté
  const LATE = 0.6; // délai (s) avant de réclamer les retardataires
  const RECENT = 0.5; // sans la reconnaissance de pose : un pied vu à l'arrivée depuis moins longtemps y est encore

  // Motifs, dans l'ordre des niveaux. f : colonne comptée depuis l'arrivée (la ligne part de
  // l'arrivée et vient à la rencontre du joueur), r : rangée, k : numéro du pas, n : nombre de
  // colonnes jouables. `period` : nombre de pas avant que le motif recommence.
  const hash = (f, r, q) => {
    const v = Math.sin(f * 12.9898 + r * 78.233 + q * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  // Écart entre deux lignes qui se suivent : assez de dalles vertes pour se poser entre les deux.
  // Six colonnes d'écart au moins, soit cinq dalles vertes entre deux lignes.
  const gap = (n) => Math.max(6, Math.round(n / 2));
  // Une ligne ne fait jamais plus d'une dalle d'épaisseur, et deux lignes ne sont jamais côte à côte.
  const PATTERNS = [
    { name: 'Une ligne', period: (n) => n + 1, at: (f, r, k) => (f === k ? RED : GREEN) },
    { name: 'Une ligne', period: (n) => n + 1, at: (f, r, k) => (f === k ? RED : GREEN) },
    { name: 'Deux lignes', period: (n) => n + gap(n) + 1, at: (f, r, k, n) => (f === k || f === k - gap(n) ? RED : GREEN) },
    {
      name: 'Trois lignes', period: (n) => n + 2 * gap(n) + 1,
      at: (f, r, k, n) => (f === k || f === k - gap(n) || f === k - 2 * gap(n) ? RED : GREEN),
    },
    { name: 'Diagonale', period: (n, rows) => n + rows, at: (f, r, k) => (f === k - r ? RED : GREEN) },
    {
      name: 'Chevron', period: (n, rows) => n + rows / 2 + 1,
      at: (f, r, k, n, rows) => (f === k - Math.abs(r - Math.floor((rows - 1) / 2)) ? RED : GREEN),
    },
    { name: 'Croisement', period: (n) => n + 1, at: (f, r, k, n, rows) => (f === k || r === k % rows ? RED : GREEN) },
    {
      // la seconde ligne part de façon à croiser la première sur une même colonne, jamais sur deux voisines
      name: 'Tenaille', period: (n) => n + 1,
      at: (f, r, k, n) => (f === k || f === n - (n % 2) - k ? RED : GREEN),
    },
    {
      // la ligne avance de quatre colonnes, recule de deux, et ainsi de suite
      name: 'Va-et-vient', period: (n) => 2 * n + 2,
      at: (f, r, k) => (f === k - 2 * Math.floor(k / 4) ? RED : GREEN),
    },
    {
      // Des dalles isolées s'allument en plus de la ligne : orange un pas avant de devenir rouges.
      // Elles sont prises une case sur deux dans chaque sens, donc jamais voisines, et jamais à côté de la ligne.
      name: 'Pluie', period: (n) => n + 1,
      at: (f, r, k) => {
        if (f === k) return RED;
        const q = Math.floor(k / 2);
        if ((f + q) % 2 || (r + q) % 2 || Math.abs(f - 2 * q) < 2 || Math.abs(f - 2 * q - 1) < 2) return GREEN;
        return hash(f, r, q) < 0.4 ? (k % 2 ? RED : WARN) : GREEN;
      },
    },
  ];

  FLP.register({
    id: 'dalles',
    name: 'Saute-dalles',
    desc: 'Traversez le damier en sautant par-dessus les dalles rouges. Les motifs se compliquent ! Seul ou en équipe.',
    icon: '🟥',
    colors: ['#2f9e44', '#c92a2a'],
    surfaces: ['sol'],
    limbs: true, // seuls les pieds comptent
    create(w, h) {
      const S = Math.min(w, h);
      // dalles à peu près carrées, TILES dans la hauteur de l'image : 14 colonnes sur 8 rangées en 16:9
      const cols = Math.max(TILES, Math.round(w / (S / TILES))), rows = Math.max(3, Math.round(h / (w / cols)));
      const cw = w / cols, ch = h / rows, n = cols - 2;
      // Une dalle devient dangereuse un court instant après être devenue rouge (REACT, le temps de
      // réagir) et redevient verte dès que la ligne la quitte : la ligne ne fait qu'une dalle d'épaisseur.
      // Sans la reconnaissance de pose, une dalle qui change de couleur est vue par la caméra comme un
      // mouvement : on ignore alors ce qui s'y passe pendant le délai GRACE (le temps que la détection retombe).
      const REACT = 0.15, GRACE = 0.3 + FLP.settings.persist;
      let pose = false; // la reconnaissance de pose commande-t-elle le jeu ? (mis à jour à chaque image)
      const grace = () => (pose ? REACT : GRACE);
      const state = [], since = [];
      for (let i = 0; i < cols * rows; i++) {
        state.push(GREEN);
        since.push(0);
      }
      let level = 1, lives = LIVES, best = 0, dir = 1; // dir = 1 : le joueur va de gauche à droite
      let phase = 'ready', timer = 0, armed = false, count = COUNT, k = -1, stepT = 0, pat = PATTERNS[0];
      let left = false, inv = 0, pause = 0, time = 0, quiet = 0, globalChange = 0, mark = null, waiting = false;
      let dwell = 0, late = 0, lit = false, goalSeen = -9; // voir update
      const gone = new Map(); // pieds vus à l'arrivée : identifiant -> dernier instant où il y a été vu (voir scan)
      const front = [], rear = []; // par personne : son pied le plus avancé et son pied le plus en retard

      const startCol = () => (dir > 0 ? 0 : cols - 1), goalCol = () => (dir > 0 ? cols - 1 : 0);
      // Durée d'un pas de la ligne : 0,6 s au premier niveau, un peu moins à chaque niveau, jamais sous 0,4 s.
      const stepDur = () => Math.max(0.4, 0.6 - 0.027 * (level - 1));

      function setCells() {
        const p = phase === 'run' && k >= 0 ? pat : null;
        for (let c = 0; c < cols; c++)
          for (let r = 0; r < rows; r++) {
            // les colonnes de départ et d'arrivée restent toujours vertes
            const f = dir > 0 ? cols - 2 - c : c - 1;
            const v = p && c > 0 && c < cols - 1 ? p.at(f, r, k, n, rows) : GREEN;
            const i = c * rows + r;
            if (state[i] !== v) {
              state[i] = v;
              since[i] = time;
            }
          }
      }

      function ready() {
        phase = 'ready';
        timer = 0;
        armed = false;
        count = COUNT;
        k = -1;
        waiting = lit = false;
        dwell = late = 0;
        goalSeen = -9;
        gone.clear();
        // au-delà des dix motifs, on tire au sort parmi les plus difficiles
        pat = level <= PATTERNS.length ? PATTERNS[level - 1] : PATTERNS[2 + Math.floor(FLP.rand(PATTERNS.length - 2))];
        globalChange = time;
        setCells();
      }

      function reset() {
        level = 1;
        lives = LIVES;
        dir = 1;
        inv = 0;
        ready();
      }

      function hurt(c, r) {
        lives--;
        inv = INVULN;
        mark = { c, r, t: 1.2 };
        FLP.sound.play(160, 0.3, 'sawtooth', 0.2, 0.5);
        if (lives <= 0) {
          best = Math.max(best, level - 1);
          phase = 'over';
          pause = PAUSE;
          globalChange = time;
        }
      }

      function arrived() {
        level++;
        dir = -dir;
        FLP.sound.play(660, 0.2, 'triangle', 0.18, 1.5);
        FLP.sound.play(880, 0.3, 'triangle', 0.12, 1.2);
        ready();
      }

      // Parcourt les cellules de détection actives : compte les pieds sur le rouge, à l'arrivée, au départ,
      // et ceux qui sont encore ailleurs qu'à l'arrivée (`others` : les coéquipiers pas encore arrivés).
      function scan(motion) {
        const out = { red: 0, rc: 0, rr: 0, goal: 0, start: 0, moving: 0, others: 0, byPose: false, startFeet: 0, wayFeet: 0, in: 0, out: 0 };
        // Avec la reconnaissance de pose, le départ et l'arrivée se jugent sur la position exacte de chaque
        // pied suivi, posé ou non, et non sur les cellules allumées autour de lui : ce disque déborde sur la
        // colonne voisine et il est coupé au bord de l'image.
        //  - Un pied sorti de l'image par le bord de départ ou d'arrivée compte encore (BEYOND) : on dépasse
        //    souvent la ligne. Ceux qui sortent par le haut ou le bas sont des spectateurs.
        //  - L'arrivée se juge par personne : un joueur est arrivé quand son pied le plus avancé est sur la
        //    colonne d'arrivée et que l'autre ne traîne pas loin derrière (TRAIL). Exiger les deux pieds en
        //    plein sur la colonne refusait le joueur arrêté à cheval sur son bord.
        //  - Au bord de l'image, le modèle perd souvent le joueur de vue (il sort du champ de la caméra) : un
        //    pied disparu alors qu'il était à l'arrivée y reste compté un court instant (KEEP).
        if (pose) {
          const far = BEYOND / cols, G = cols - 1 - NEAR;
          front.length = rear.length = 0;
          let live = 0;
          for (const t of motion.tracked) {
            if (t.y < -0.05 || t.y > 1.05 || t.x < -far || t.x > 1 + far) continue;
            live++;
            const d = (dir > 0 ? t.x : 1 - t.x) * cols; // distance au bord de départ, en dalles
            if (d < START) out.startFeet++;
            if (d < G) out.wayFeet++;
            if (d >= G) gone.set(t.id, time);
            else gone.delete(t.id);
            const p = t.who | 0;
            if (front[p] === undefined || d > front[p]) front[p] = d;
            if (rear[p] === undefined || d < rear[p]) rear[p] = d;
          }
          for (let p = 0; p < front.length; p++) {
            if (front[p] === undefined) continue;
            if (front[p] >= G && rear[p] >= G - TRAIL) out.in++;
            else out.out++;
          }
          // pieds perdus de vue à l'arrivée : comptés tant qu'aucune personne vue n'y est déjà
          for (const [id, t0] of gone) {
            if (time - t0 > KEEP) gone.delete(id);
            else if (t0 < time && !out.in) out.in = 1;
          }
          out.byPose = live > 0 || out.in > 0;
        }
        const feet = motion.computeFeet();
        // Avec la reconnaissance de pose, un pied est sur le rouge si son point exact s'y trouve, et s'il
        // est posé : le disque de cellules qui l'entoure déborde sur les dalles voisines, et l'on ne
        // pourrait pas se poser juste à côté d'une ligne.
        const exact = pose && motion.points.feet.length > 0;
        if (exact) {
          const pts = motion.points.feet, down = motion.planted;
          for (let j = 0; j < down.length; j++) {
            if (!down[j]) continue; // pied en l'air : il passe par-dessus
            const c = Math.min(cols - 1, Math.floor(pts[2 * j] * cols)), r = Math.min(rows - 1, Math.floor(pts[2 * j + 1] * rows));
            const i = c * rows + r;
            if (state[i] === RED && time - since[i] > grace()) {
              out.red = 2;
              out.rc = c;
              out.rr = r;
            }
          }
        }
        const g = motion.grid, gw = motion.gw, gh = motion.gh;
        const gc = goalCol(), sc = startCol();
        for (let y = 0; y < gh; y++)
          for (let x = 0; x < gw; x++) {
            if (g[y * gw + x] < 0.5) continue;
            out.moving++;
            const fx = ((x + 0.5) / gw) * cols, fy = ((y + 0.5) / gh) * rows;
            const c = Math.min(cols - 1, Math.floor(fx)), r = Math.min(rows - 1, Math.floor(fy));
            const ux = fx - c, uy = fy - r; // position dans la dalle, de 0 à 1
            if (c === sc) out.start++;
            const i = c * rows + r;
            // Pied encore en chemin, posé ou en l'air. Sans la reconnaissance de pose, une dalle qui
            // change de couleur passe pour un mouvement : on ne compte alors que le cœur des dalles stables.
            if (c !== gc && (motion.limbPose || (time - since[i] > grace() && ux > 0.2 && ux < 0.8 && uy > 0.2 && uy < 0.8)))
              out.others++;
            if (!feet[y * gw + x]) continue; // haut du corps, pied en l'air : ignoré
            // on ne compte que le cœur des dalles : un changement de couleur déborde un peu sur ses voisines
            if (!exact && state[i] === RED && time - since[i] > grace() && ux > 0.2 && ux < 0.8 && uy > 0.2 && uy < 0.8) {
              out.red++;
              out.rc = c;
              out.rr = r;
            }
            if (c === gc && (gc ? ux > 0.3 : ux < 0.7)) out.goal++;
          }
        return out;
      }

      function outlined(ctx, text, x, y) {
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
      }

      reset();

      return {
        update(dt, motion) {
          time += dt;
          pose = !!motion.limbPose;
          if (inv > 0) inv -= dt;
          if (mark && (mark.t -= dt) <= 0) mark = null;
          if (phase === 'over') {
            pause -= dt;
            if (pause <= 0) reset();
            return;
          }
          const s = scan(motion);
          // personne depuis longtemps : on revient au niveau 1 pour les prochains joueurs
          quiet = s.moving ? 0 : quiet + dt;
          if (quiet > 40 && (level > 1 || lives < LIVES)) return reset();

          if (phase === 'ready') {
            timer += dt;
            // le compte à rebours démarre dès que quelqu'un est sur la colonne de départ
            if (!armed && ((s.byPose ? s.startFeet > 0 : s.start >= 2) || timer > WAIT)) armed = true;
            if (!armed) return;
            const before = Math.ceil(count);
            count -= dt;
            if (count > 0) {
              if (Math.ceil(count) < before) FLP.sound.play(440, 0.1, 'square', 0.08);
              return;
            }
            phase = 'run';
            left = false;
            timer = 0;
            k = 0;
            stepT = 0;
            setCells();
            FLP.sound.play(880, 0.2, 'square', 0.1);
            return;
          }

          timer += dt;
          stepT += dt;
          if (stepT >= stepDur()) {
            stepT = 0;
            // deux pas de répit, puis le motif recommence tant que personne n'est arrivé
            if (++k > pat.period(n, rows)) k = -2;
            setCells();
            if (k >= 0) FLP.sound.play(220, 0.05, 'square', 0.04);
          }
          // Sans la reconnaissance de pose, la caméra ne voit que ce qui bouge : le joueur qui saute
          // par-dessus la ligne passe pour un pied sur le rouge, et celui qui reste immobile dessus
          // n'est pas vu. On ne retire alors aucune vie (un message le signale), plutôt que d'en
          // retirer à tort.
          if (pose && s.red >= 2 && inv <= 0) return hurt(s.rc, s.rr);
          // L'arrivée ne compte que si l'on a vu quelqu'un en chemin après le signal (au départ ou sur le
          // damier) : traverser pendant le compte à rebours et attendre de l'autre côté ne marche pas.
          if (s.byPose ? s.wayFeet > 0 : s.start >= 2 || s.others >= 2) left = true;
          // À plusieurs, on attend que plus personne ne soit en chemin (ni resté au départ).
          let some, others;
          if (s.byPose) {
            // au moins un joueur à l'arrivée et aucun ailleurs, pendant DWELL sans interruption
            some = s.in > 0;
            others = s.out > 0;
          } else {
            // Sans la reconnaissance de pose, seul un pied qui bouge est vu : le joueur qui s'arrête à
            // l'arrivée disparaît. On retient donc un instant qu'un pied y a été vu (RECENT).
            if (s.goal >= 2) goalSeen = time;
            some = time - goalSeen < RECENT;
            others = s.others >= 2;
          }
          const ok = left && timer > 1;
          lit = some;
          dwell = some && !others ? dwell + dt : 0;
          late = some && others ? late + dt : 0;
          waiting = ok && late > (s.byPose ? LATE : 0);
          if (ok && dwell > 0 && dwell >= (s.byPose ? DWELL : 0)) arrived();
        },
        draw(ctx) {
          ctx.fillStyle = '#0b2b14';
          ctx.fillRect(0, 0, w, h);
          const gap = Math.max(2, S * 0.006);
          for (let c = 0; c < cols; c++)
            for (let r = 0; r < rows; r++) {
              const v = state[c * rows + r];
              // la colonne d'arrivée s'éclaire dès qu'un pied y est vu : on sait que l'arrivée est bien prise en compte
              const here = lit && phase === 'run' && c === goalCol();
              ctx.fillStyle = v === RED ? '#e03131' : v === WARN ? '#f08c00' : here ? '#69db7c' : (c + r) % 2 ? '#2f9e44' : '#2b9140';
              ctx.fillRect(c * cw + gap, r * ch + gap, cw - 2 * gap, ch - 2 * gap);
            }
          // arrivée : bande à damier sur le bord ; départ : bande blanche
          if (phase !== 'over') {
            const gx = dir > 0 ? w - cw * 0.22 : 0, q = cw * 0.11;
            for (let j = 0; j * q < h; j++)
              for (let i = 0; i < 2; i++) {
                ctx.fillStyle = (i + j) % 2 ? '#f8f9fa' : '#212529';
                ctx.fillRect(gx + i * q, j * q, q, q);
              }
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            ctx.fillRect(dir > 0 ? 0 : w - cw * 0.08, 0, cw * 0.08, h);
          }
          if (mark) {
            ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, mark.t)})`;
            ctx.lineWidth = cw * 0.1;
            ctx.lineCap = 'round';
            const x = (mark.c + 0.5) * cw, y = (mark.r + 0.5) * ch, e = Math.min(cw, ch) * 0.25;
            ctx.beginPath();
            ctx.moveTo(x - e, y - e);
            ctx.lineTo(x + e, y + e);
            ctx.moveTo(x + e, y - e);
            ctx.lineTo(x - e, y + e);
            ctx.stroke();
          }

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          ctx.fillStyle = '#fff';
          if (phase === 'over') {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#fff';
            ctx.font = `800 ${Math.round(S * 0.1)}px system-ui, sans-serif`;
            ctx.fillText(`${level - 1} traversée${level > 2 ? 's' : ''}`, w / 2, h * 0.42);
            ctx.font = `600 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.fillText(`Record : ${best}  ·  Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.58);
            return;
          }
          if (phase === 'ready') {
            ctx.lineWidth = S * 0.012;
            ctx.font = `800 ${Math.round(S * 0.075)}px system-ui, sans-serif`;
            outlined(ctx, `Niveau ${level} · ${pat.name}`, w / 2, h * 0.3);
            ctx.font = `800 ${Math.round(S * 0.2)}px system-ui, sans-serif`;
            if (armed) outlined(ctx, String(Math.max(1, Math.ceil(count))), w / 2, h * 0.53);
            else outlined(ctx, dir > 0 ? '→' : '←', w / 2, h * 0.53);
            ctx.font = `700 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            ctx.lineWidth = S * 0.008;
            const from = dir > 0 ? 'gauche' : 'droit', to = dir > 0 ? 'droite' : 'gauche';
            outlined(ctx, armed ? `Traversez vers la ${to} sans toucher le rouge` : `Placez-vous sur le bord ${from}`, w / 2, h * 0.75);
          }
          if (!pose) {
            ctx.lineWidth = S * 0.007;
            ctx.font = `700 ${Math.round(S * 0.035)}px system-ui, sans-serif`;
            outlined(ctx, 'Pieds non reconnus par la caméra : le rouge ne coûte pas de vie', w / 2, h * 0.93);
          }
          if (waiting) {
            ctx.lineWidth = S * 0.008;
            ctx.font = `700 ${Math.round(S * 0.045)}px system-ui, sans-serif`;
            outlined(ctx, 'Tout le monde doit arriver !', w / 2, h * 0.12);
          }
          // niveau et vies, dans la colonne de départ (jamais rouge)
          const x = (startCol() + 0.5) * cw, fs = Math.min(cw * 0.26, S * 0.05);
          ctx.lineWidth = fs * 0.2;
          ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
          outlined(ctx, `Niv. ${level}`, x, fs * 1.1);
          const blink = inv > 0 && Math.floor(time * 5) % 2;
          for (let i = 0; i < LIVES; i++) {
            ctx.fillStyle = i < lives && !blink ? '#ff8787' : 'rgba(255,255,255,0.3)';
            outlined(ctx, '♥', x + (i - 1) * fs * 1.05, fs * 2.5);
          }
        },
      };
    },
  });
})();
