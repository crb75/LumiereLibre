// Air hockey : chaque camp a un maillet qui suit le joueur en mouvement dans sa moitié de table.
// Le palet glisse presque sans frottement et rebondit sur les bandes. Premier à WIN buts.
// Les buts sont sur les petits côtés de l'image.
(function () {
  const FLP = window.FLP;
  const WIN = 7, PAUSE = 8, SERVE = 1.5, GOAL_SHOW = 2;
  const TEAMS = [
    { name: 'Rouges', color: '#ff6b6b', rgb: '255,107,107' },
    { name: 'Bleus', color: '#4dabf7', rgb: '77,171,247' },
  ];

  FLP.register({
    id: 'hockey',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Air hockey',
    desc: `Votre maillet vous suit : renvoyez le palet dans le but adverse. Premier à ${WIN} !`,
    icon: '🏒',
    colors: ['#3bc9db', '#0b1026'],
    create(w, h) {
      const S = Math.min(w, h);
      // Repère de la table : a le long du grand côté (d'un but à l'autre), c en travers.
      const horiz = w >= h;
      const L = horiz ? w : h, W = horiz ? h : w;
      const X = (a, c) => (horiz ? a : c), Y = (a, c) => (horiz ? c : a);
      const M = S * 0.035; // épaisseur des bandes
      const RP = S * 0.04, RM = S * 0.08; // rayons du palet et des maillets
      const G = W * 0.21; // demi-largeur d'un but
      const VMAX = S * 1.6, VMIN_HIT = S * 0.45, MALLET_VMAX = S * 2.2;
      const SIGMA2 = (S * 0.28) ** 2; // portée dans laquelle un maillet « s'accroche » à son joueur
      const IGNORE2 = (RP * 2.4) ** 2; // la caméra voit bouger le palet projeté : on ignore ce qui l'entoure

      const puck = { a: L / 2, c: W / 2, va: 0, vc: 0 };
      const mallets = [0, 1].map((t) => ({
        a: t ? L * 0.85 : L * 0.15, c: W / 2, va: 0, vc: 0, ta: t ? L * 0.85 : L * 0.15, tc: W / 2,
        min: t ? L / 2 + RM : M + RM, max: t ? L - M - RM : L / 2 - RM,
        sa: 0, sc: 0, sw: 0, n: 0, glow: 0, seen: [],
      }));
      const OWN2 = (RM * 1.15) ** 2; // zone autour d'un maillet où l'on ne voit que son propre reflet
      let selfBlind = true;
      const trail = [], P = [];
      const seen = []; // positions du palet sur la dernière demi-seconde : a, c, instant
      const score = [0, 0];
      let hold = SERVE, goalT = 0, lastGoal = -1, pause = 0, winner = -1, time = 0, bumpSound = 0;

      function serve(toTeam) {
        puck.a = toTeam < 0 ? L / 2 : L * (toTeam ? 0.68 : 0.32);
        puck.c = W / 2;
        puck.va = puck.vc = 0;
        trail.length = 0;
        hold = SERVE;
      }

      function sparks(a, c, rgb, n, speed) {
        for (let j = 0; j < n; j++) {
          const an = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.1, speed);
          P.push({ a, c, va: Math.cos(an) * sp, vc: Math.sin(an) * sp, life: 1, rgb });
        }
      }

      function goal(team) {
        score[team]++;
        lastGoal = team;
        goalT = GOAL_SHOW;
        sparks(puck.a, puck.c, TEAMS[team].rgb, 40, 0.7);
        FLP.sound.play(660, 0.25, 'triangle', 0.2, 1.5);
        if (score[team] >= WIN) {
          winner = team;
          pause = PAUSE;
          serve(-1);
        } else {
          serve(1 - team); // l'engagement revient à l'équipe qui a encaissé
          hold = GOAL_SHOW;
        }
      }

      function bump(vol) {
        if (bumpSound > 0) return;
        bumpSound = 0.06;
        FLP.sound.play(1400, 0.04, 'square', vol, 0.7);
      }

      // Chaque maillet vise le barycentre des mouvements de sa moitié, pondéré vers sa position
      // actuelle : il reste ainsi avec le joueur qu'il suit déjà plutôt que de flotter entre plusieurs.
      function onHit(nx, ny) {
        const x = nx * w, y = ny * h;
        const a = horiz ? x : y, c = horiz ? y : x;
        // La caméra voit le palet projeté avec un temps de retard : on ignore ce qui bouge autour
        // de lui, mais aussi le long du chemin qu'il vient de parcourir. Sans cela, c'est le palet
        // qui entraîne le maillet du camp qu'il traverse.
        for (let i = 0; i < seen.length; i += 3) if ((a - seen[i]) ** 2 + (c - seen[i + 1]) ** 2 < IGNORE2) return;
        const m = mallets[a < L / 2 ? 0 : 1];
        // Même chose pour le maillet : dès qu'il bouge, la caméra le voit bouger, et ce reflet tout
        // proche pesait bien plus lourd que le joueur plus loin. Le maillet restait alors collé sur
        // place au lieu de rejoindre le joueur. (Inutile avec la reconnaissance de pose, qui ne
        // voit pas la projection.)
        if (selfBlind) for (let i = 0; i < m.seen.length; i += 3) if ((a - m.seen[i]) ** 2 + (c - m.seen[i + 1]) ** 2 < OWN2) return;
        const k = Math.exp(-((a - m.a) ** 2 + (c - m.c) ** 2) / SIGMA2) + 0.02;
        m.sa += a * k;
        m.sc += c * k;
        m.sw += k;
        m.n++;
      }

      function moveMallets(dt, motion) {
        for (const m of mallets) m.sa = m.sc = m.sw = m.n = 0;
        seen.push(puck.a, puck.c, time);
        selfBlind = !motion.limbPose;
        for (const m of mallets) {
          m.seen.push(m.a, m.c, time);
          while (time - m.seen[2] > 0.5) m.seen.splice(0, 3);
        }
        while (time - seen[2] > 0.5) seen.splice(0, 3);
        motion.forEachHit(onHit);
        for (const m of mallets) {
          if (m.n >= 2) {
            m.ta = m.sa / m.sw;
            m.tc = m.sc / m.sw;
            m.glow = 1;
          } else m.glow = Math.max(0, m.glow - dt * 2);
          const k = Math.min(1, dt * 14);
          let da = (m.ta - m.a) * k, dc = (m.tc - m.c) * k;
          const d = Math.hypot(da, dc), lim = MALLET_VMAX * dt;
          if (d > lim) {
            da *= lim / d;
            dc *= lim / d;
          }
          const a0 = m.a, c0 = m.c;
          m.a = FLP.clamp(m.a + da, m.min, m.max);
          m.c = FLP.clamp(m.c + dc, M + RM, W - M - RM);
          if (dt > 0) {
            m.va = (m.a - a0) / dt;
            m.vc = (m.c - c0) / dt;
          }
        }
      }

      function collide(m) {
        let na = puck.a - m.a, nc = puck.c - m.c;
        let d = Math.hypot(na, nc);
        if (d >= RP + RM) return;
        if (d < 1e-3) {
          na = 1;
          nc = 0;
          d = 1;
        }
        na /= d;
        nc /= d;
        puck.a = m.a + na * (RP + RM);
        puck.c = m.c + nc * (RP + RM);
        const vn = (puck.va - m.va) * na + (puck.vc - m.vc) * nc;
        if (vn < 0) {
          puck.va -= 1.9 * vn * na;
          puck.vc -= 1.9 * vn * nc;
          // un coup de maillet donne toujours un minimum d'élan
          const out = puck.va * na + puck.vc * nc;
          if (out < VMIN_HIT) {
            puck.va += (VMIN_HIT - out) * na;
            puck.vc += (VMIN_HIT - out) * nc;
          }
          sparks(puck.a - na * RP, puck.c - nc * RP, '255,255,255', 6, 0.3);
          bump(0.12);
        }
      }

      return {
        update(dt, motion) {
          time += dt;
          bumpSound -= dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.6;
            p.a += p.va * dt;
            p.c += p.vc * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (goalT > 0) goalT -= dt;
          moveMallets(dt, motion);
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score[0] = score[1] = 0;
              winner = -1;
              serve(-1);
            }
            return;
          }
          if (hold > 0) {
            hold -= dt;
            // le palet n'est pas encore en jeu : les maillets ne peuvent pas le recouvrir
            for (const m of mallets) {
              const d = Math.hypot(m.a - puck.a, m.c - puck.c);
              if (d < RP + RM && d > 1e-3) {
                m.a = FLP.clamp(puck.a + ((m.a - puck.a) / d) * (RP + RM), m.min, m.max);
                m.c = FLP.clamp(puck.c + ((m.c - puck.c) / d) * (RP + RM), M + RM, W - M - RM);
              }
            }
            return;
          }

          for (const m of mallets) collide(m);
          const sp = Math.hypot(puck.va, puck.vc);
          if (sp > VMAX) {
            puck.va *= VMAX / sp;
            puck.vc *= VMAX / sp;
          }
          const fr = Math.exp(-0.12 * dt);
          puck.va *= fr;
          puck.vc *= fr;
          puck.a += puck.va * dt;
          puck.c += puck.vc * dt;

          // bandes latérales
          if (puck.c < M + RP) {
            puck.c = M + RP;
            puck.vc = Math.abs(puck.vc) * 0.95;
            bump(0.06);
          } else if (puck.c > W - M - RP) {
            puck.c = W - M - RP;
            puck.vc = -Math.abs(puck.vc) * 0.95;
            bump(0.06);
          }
          // petits côtés : but entre les poteaux, rebond sinon
          const inGoal = Math.abs(puck.c - W / 2) < G;
          if (puck.a < M + RP) {
            if (inGoal) return goal(1);
            puck.a = M + RP;
            puck.va = Math.abs(puck.va) * 0.95;
            bump(0.06);
          } else if (puck.a > L - M - RP) {
            if (inGoal) return goal(0);
            puck.a = L - M - RP;
            puck.va = -Math.abs(puck.va) * 0.95;
            bump(0.06);
          }
          trail.push(puck.a, puck.c);
          if (trail.length > 28) trail.splice(0, 2);
        },
        draw(ctx) {
          const rect = (a, c, la, lc) => (horiz ? ctx.rect(a, c, la, lc) : ctx.rect(c, a, lc, la));
          ctx.fillStyle = '#070b1f';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#0d1436';
          ctx.beginPath();
          rect(M, M, L - 2 * M, W - 2 * M);
          ctx.fill();
          // scores en filigrane
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(S * 0.3)}px system-ui, sans-serif`;
          for (let t = 0; t < 2; t++) {
            ctx.fillStyle = `rgba(${TEAMS[t].rgb},0.2)`;
            const a = L * (t ? 0.75 : 0.25);
            ctx.fillText(String(score[t]), X(a, W / 2), Y(a, W / 2));
          }
          // tracé de la table
          ctx.lineWidth = Math.max(2, S * 0.006);
          ctx.strokeStyle = 'rgba(102,217,232,0.7)';
          ctx.shadowColor = '#3bc9db';
          ctx.shadowBlur = S * 0.02;
          ctx.beginPath();
          rect(M, M, L - 2 * M, W - 2 * M);
          ctx.moveTo(X(L / 2, M), Y(L / 2, M));
          ctx.lineTo(X(L / 2, W - M), Y(L / 2, W - M));
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, S * 0.13, 0, FLP.TAU);
          ctx.stroke();
          // buts : chaque équipe défend le sien
          for (let t = 0; t < 2; t++) {
            const flash = goalT > 0 && lastGoal !== t ? 0.5 + 0.5 * Math.sin(time * 25) : 0;
            ctx.shadowColor = TEAMS[t].color;
            ctx.shadowBlur = S * (0.03 + 0.05 * flash);
            ctx.fillStyle = flash > 0.5 ? '#fff' : TEAMS[t].color;
            ctx.beginPath();
            rect(t ? L - M * 1.15 : 0, W / 2 - G, M * 1.15, 2 * G);
            ctx.fill();
          }
          ctx.shadowBlur = 0;

          for (let i = 0; i < trail.length; i += 2) {
            const k = (i + 2) / (trail.length + 2);
            ctx.fillStyle = `rgba(255,224,102,${0.14 * k})`;
            ctx.beginPath();
            ctx.arc(X(trail[i], trail[i + 1]), Y(trail[i], trail[i + 1]), RP * k, 0, FLP.TAU);
            ctx.fill();
          }
          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(X(p.a, p.c), Y(p.a, p.c), S * 0.009 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }

          // maillets : plus lumineux quand ils suivent quelqu'un
          for (let t = 0; t < 2; t++) {
            const m = mallets[t], x = X(m.a, m.c), y = Y(m.a, m.c);
            ctx.shadowColor = TEAMS[t].color;
            ctx.shadowBlur = S * (0.02 + 0.04 * m.glow);
            ctx.fillStyle = `rgba(${TEAMS[t].rgb},${0.3 + 0.25 * m.glow})`;
            ctx.strokeStyle = TEAMS[t].color;
            ctx.lineWidth = RM * 0.16;
            ctx.beginPath();
            ctx.arc(x, y, RM * 0.92, 0, FLP.TAU);
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = TEAMS[t].color;
            ctx.beginPath();
            ctx.arc(x, y, RM * 0.38, 0, FLP.TAU);
            ctx.fill();
          }

          // palet (il palpite tant qu'il n'est pas en jeu)
          const r = RP * (hold > 0 || pause > 0 ? 0.85 + 0.12 * Math.sin(time * 8) : 1);
          ctx.shadowColor = '#ffe066';
          ctx.shadowBlur = S * 0.04;
          ctx.fillStyle = '#ffe066';
          ctx.beginPath();
          ctx.arc(X(puck.a, puck.c), Y(puck.a, puck.c), r, 0, FLP.TAU);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = r * 0.14;
          ctx.beginPath();
          ctx.arc(X(puck.a, puck.c), Y(puck.a, puck.c), r * 0.6, 0, FLP.TAU);
          ctx.stroke();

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
          } else if (goalT > 0) {
            ctx.fillStyle = TEAMS[lastGoal].color;
            ctx.font = `800 ${Math.round(S * 0.16)}px system-ui, sans-serif`;
            ctx.fillText('BUT !', w / 2, h * 0.3);
          }
        },
      };
    },
  });
})();
