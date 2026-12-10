// Raquettes de lumière : une balle, deux raquettes sur les petits côtés de l'image.
// Chaque raquette glisse le long de sa ligne et suit le joueur qui bouge dans son camp.
// Une balle qui passe derrière une raquette donne un point à l'adversaire. Premier à WIN points.
(function () {
  const FLP = window.FLP;
  const WIN = 7, PAUSE = 8, SERVE = 1.5, POINT_SHOW = 2;
  const IDLE = 5; // secondes sans mouvement dans un camp avant que sa raquette joue toute seule
  const MAX_ANGLE = 0.95; // angle de renvoi (rad) quand la balle touche le bout de la raquette
  const TEAMS = [
    { name: 'Verts', color: '#69db7c', rgb: '105,219,124' },
    { name: 'Roses', color: '#f783ac', rgb: '247,131,172' },
  ];

  FLP.register({
    id: 'raquettes',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Raquettes de lumière',
    desc: `Votre raquette vous suit : renvoyez la balle sans la laisser passer. Premier à ${WIN} !`,
    icon: '🏓',
    colors: ['#69db7c', '#0b1026'],
    create(w, h) {
      const S = Math.min(w, h);
      // Repère du terrain : a le long du grand côté (d'un camp à l'autre), c en travers.
      const horiz = w >= h;
      const L = horiz ? w : h, W = horiz ? h : w;
      const X = (a, c) => (horiz ? a : c), Y = (a, c) => (horiz ? c : a);
      const M = S * 0.03; // épaisseur des bandes latérales
      const RB = S * 0.03; // rayon de la balle
      const HP = W * 0.13, TP = S * 0.03; // demi-longueur et épaisseur d'une raquette
      const PA = S * 0.07; // distance entre une raquette et son petit côté
      const V0 = S * 0.55, VMAX = S * 1.4, PADDLE_VMAX = S * 2, AUTO_V = S * 0.55;
      const ZONE = L * 0.32; // profondeur du camp dans laquelle les mouvements guident la raquette
      const SIGMA2 = (S * 0.25) ** 2; // portée dans laquelle une raquette « s'accroche » à son joueur
      const IGNORE2 = (RB * 2.6) ** 2; // la caméra voit bouger la balle projetée : on ignore ce qui l'entoure

      const ball = { a: L / 2, c: W / 2, va: 0, vc: 0, speed: V0 };
      const paddles = [0, 1].map((t) => ({
        a: t ? L - PA : PA, c: W / 2, tc: W / 2, sc: 0, sw: 0, n: 0, idle: 0, glow: 0, flash: 0, trace: FLP.trace(),
      }));
      let selfBlind = true;
      const trail = [], P = [];
      const score = [0, 0];
      let hold = SERVE, toward = Math.random() < 0.5 ? 0 : 1, pointT = 0, lastPoint = -1;
      let pause = 0, winner = -1, time = 0;

      // La balle est remise au centre, puis part vers le camp `team` à la fin de l'attente.
      function serve(team, wait) {
        ball.a = L / 2;
        ball.c = W / 2;
        ball.va = ball.vc = 0;
        ball.speed = V0;
        toward = team;
        trail.length = 0;
        hold = wait;
      }

      function launch() {
        const an = FLP.rand(-0.45, 0.45);
        ball.va = (toward ? 1 : -1) * Math.cos(an) * ball.speed;
        ball.vc = Math.sin(an) * ball.speed;
      }

      function sparks(a, c, rgb, n, speed) {
        for (let j = 0; j < n; j++) {
          const an = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, speed);
          P.push({ a, c, va: Math.cos(an) * sp, vc: Math.sin(an) * sp, life: 1, rgb });
        }
      }

      function point(team) {
        score[team]++;
        lastPoint = team;
        pointT = POINT_SHOW;
        sparks(ball.a, ball.c, TEAMS[team].rgb, 40, 0.7);
        FLP.sound.play(660, 0.25, 'triangle', 0.2, 1.5);
        if (score[team] >= WIN) {
          winner = team;
          pause = PAUSE;
          serve(1 - team, SERVE);
        } else serve(1 - team, POINT_SHOW); // la balle repart vers le camp qui vient de perdre le point
      }

      // Chaque raquette vise le barycentre des mouvements de son camp, pondéré vers sa position
      // actuelle : elle reste ainsi avec le joueur qu'elle suit déjà plutôt que de flotter entre plusieurs.
      function onHit(nx, ny) {
        const x = nx * w, y = ny * h;
        const a = horiz ? x : y, c = horiz ? y : x;
        if ((a - ball.a) ** 2 + (c - ball.c) ** 2 < IGNORE2) return;
        const p = a < ZONE ? paddles[0] : a > L - ZONE ? paddles[1] : null;
        if (!p) return;
        // la raquette qui bouge est vue par la caméra : on ignore son propre reflet (voir FLP.trace)
        if (selfBlind && p.trace.covers(a, c, TP * 2, HP * 1.15)) return;
        const k = Math.exp(-((c - p.c) ** 2) / SIGMA2) + 0.02;
        p.sc += c * k;
        p.sw += k;
        p.n++;
      }

      function movePaddles(dt, motion) {
        for (const p of paddles) {
          p.sc = p.sw = p.n = 0;
          p.trace.add(p.a, p.c, time);
        }
        selfBlind = !motion.limbPose;
        motion.forEachHit(onHit);
        paddles.forEach((p, t) => {
          let lim = PADDLE_VMAX * dt;
          if (p.n >= 2) {
            p.tc = p.sc / p.sw;
            p.idle = 0;
          } else p.idle += dt;
          const auto = p.idle > IDLE;
          if (auto) {
            // camp vide : la raquette suit la balle quand elle approche, sans être imbattable
            const coming = t ? ball.va > 0 : ball.va < 0;
            p.tc = coming ? ball.c : W / 2;
            lim = AUTO_V * dt;
          }
          p.glow += ((auto ? 0 : 1) - p.glow) * Math.min(1, dt * 3);
          p.flash = Math.max(0, p.flash - dt * 4);
          const d = FLP.clamp((p.tc - p.c) * Math.min(1, dt * 12), -lim, lim);
          p.c = FLP.clamp(p.c + d, M + HP, W - M - HP);
        });
      }

      // Renvoi : la balle doit franchir la face de la raquette pendant cette image, à sa hauteur.
      function bounce(t, prevA) {
        const p = paddles[t], dir = t ? -1 : 1;
        const face = p.a + dir * (TP / 2 + RB);
        if (ball.va * dir >= 0 || (prevA - face) * dir < 0 || (ball.a - face) * dir >= 0) return;
        const rel = (ball.c - p.c) / (HP + RB);
        if (Math.abs(rel) > 1) return;
        ball.speed = Math.min(VMAX, ball.speed * 1.06);
        const an = rel * MAX_ANGLE;
        ball.a = face;
        ball.va = dir * Math.cos(an) * ball.speed;
        ball.vc = Math.sin(an) * ball.speed;
        p.flash = 1;
        sparks(face, ball.c, TEAMS[t].rgb, 8, 0.3);
        FLP.sound.play(t ? 520 : 440, 0.07, 'square', 0.12);
      }

      return {
        update(dt, motion) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.6;
            p.a += p.va * dt;
            p.c += p.vc * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (pointT > 0) pointT -= dt;
          movePaddles(dt, motion);
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score[0] = score[1] = 0;
              winner = -1;
            }
            return;
          }
          if (hold > 0) {
            hold -= dt;
            if (hold <= 0) launch();
            return;
          }

          const prevA = ball.a;
          ball.a += ball.va * dt;
          ball.c += ball.vc * dt;
          if (ball.c < M + RB) {
            ball.c = M + RB;
            ball.vc = Math.abs(ball.vc);
            FLP.sound.play(300, 0.04, 'square', 0.06);
          } else if (ball.c > W - M - RB) {
            ball.c = W - M - RB;
            ball.vc = -Math.abs(ball.vc);
            FLP.sound.play(300, 0.04, 'square', 0.06);
          }
          bounce(0, prevA);
          bounce(1, prevA);
          if (ball.a < -RB) return point(1);
          if (ball.a > L + RB) return point(0);
          trail.push(ball.a, ball.c);
          if (trail.length > 24) trail.splice(0, 2);
        },
        draw(ctx) {
          const rect = (a, c, la, lc) => (horiz ? ctx.rect(a, c, la, lc) : ctx.rect(c, a, lc, la));
          ctx.fillStyle = '#070b1f';
          ctx.fillRect(0, 0, w, h);
          // scores en filigrane
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(S * 0.3)}px system-ui, sans-serif`;
          for (let t = 0; t < 2; t++) {
            ctx.fillStyle = `rgba(${TEAMS[t].rgb},0.2)`;
            const a = L * (t ? 0.72 : 0.28);
            ctx.fillText(String(score[t]), X(a, W / 2), Y(a, W / 2));
          }
          // bandes latérales et ligne médiane en pointillés
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.beginPath();
          rect(0, 0, L, M * 0.6);
          rect(0, W - M * 0.6, L, M * 0.6);
          const dash = (W - 2 * M) / 15;
          for (let i = 0; i < 15; i += 2) rect(L / 2 - M * 0.2, M + i * dash, M * 0.4, dash);
          ctx.fill();

          for (let i = 0; i < trail.length; i += 2) {
            const k = (i + 2) / (trail.length + 2);
            ctx.fillStyle = `rgba(255,255,255,${0.12 * k})`;
            ctx.beginPath();
            ctx.arc(X(trail[i], trail[i + 1]), Y(trail[i], trail[i + 1]), RB * k, 0, FLP.TAU);
            ctx.fill();
          }
          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(X(p.a, p.c), Y(p.a, p.c), S * 0.009 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }

          // raquettes : plus pâles quand elles jouent toutes seules
          for (let t = 0; t < 2; t++) {
            const p = paddles[t];
            ctx.shadowColor = TEAMS[t].color;
            ctx.shadowBlur = S * (0.015 + 0.03 * p.glow + 0.04 * p.flash);
            ctx.fillStyle = p.flash > 0.5 ? '#fff' : `rgba(${TEAMS[t].rgb},${0.45 + 0.55 * p.glow})`;
            ctx.beginPath();
            rect(p.a - TP / 2, p.c - HP, TP, 2 * HP);
            ctx.fill();
          }

          // balle (elle palpite tant qu'elle n'est pas en jeu)
          const r = RB * (hold > 0 || pause > 0 ? 0.85 + 0.12 * Math.sin(time * 8) : 1);
          ctx.shadowColor = '#fff';
          ctx.shadowBlur = S * 0.035;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(X(ball.a, ball.c), Y(ball.a, ball.c), r, 0, FLP.TAU);
          ctx.fill();
          ctx.shadowBlur = 0;

          if (pause > 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = TEAMS[winner].color;
            ctx.font = `800 ${Math.round(S * 0.11)}px system-ui, sans-serif`;
            ctx.fillText(`Victoire des ${TEAMS[winner].name} !`, w / 2, h * 0.42);
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.font = `800 ${Math.round(S * 0.09)}px system-ui, sans-serif`;
            ctx.fillText(`${score[0]} – ${score[1]}`, w / 2, h * 0.56);
            ctx.font = `600 ${Math.round(S * 0.04)}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillText(`Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.68);
          } else if (pointT > 0) {
            ctx.fillStyle = TEAMS[lastPoint].color;
            ctx.font = `800 ${Math.round(S * 0.1)}px system-ui, sans-serif`;
            ctx.fillText(`Point pour les ${TEAMS[lastPoint].name} !`, w / 2, h * 0.25);
          }
        },
      };
    },
  });
})();
