// Foot de lumière : deux équipes, un ballon lumineux. On le pousse en bougeant à côté de lui,
// il part à l'opposé du mouvement. Premier à WIN buts. Les buts sont sur les petits côtés de l'image.
(function () {
  const FLP = window.FLP;
  const WIN = 5, PAUSE = 8, KICKOFF = 1.5, GOAL_SHOW = 2.2;
  const TEAMS = [
    { name: 'Bleus', color: '#4dabf7', rgb: '77,171,247' },
    { name: 'Orange', color: '#ff922b', rgb: '255,146,43' },
  ];

  FLP.register({
    id: 'foot',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Foot de lumière',
    desc: `Deux équipes, un ballon : poussez-le dans le but adverse. Premier à ${WIN} !`,
    icon: '⚽',
    colors: ['#2b8a3e', '#0b3d1c'],
    create(w, h) {
      const S = Math.min(w, h);
      // Repère du terrain : a le long du grand côté (d'un but à l'autre), c en travers.
      const horiz = w >= h;
      const L = horiz ? w : h, W = horiz ? h : w;
      const X = (a, c) => (horiz ? a : c), Y = (a, c) => (horiz ? c : a);
      const M = S * 0.035; // marge entre le bord de l'image et les lignes du terrain
      const R = S * 0.055; // rayon du ballon
      const G = W * 0.23; // demi-largeur d'un but
      const KICK = S * 0.85, VMAX = S * 1.4;
      const DIRS = [];
      for (let i = 0; i < 16; i++) DIRS.push([Math.cos((i / 16) * FLP.TAU), Math.sin((i / 16) * FLP.TAU)]);

      const ball = { a: L / 2, c: W / 2, va: 0, vc: 0, spin: 0 };
      const trail = [], P = [];
      const score = [0, 0];
      let hold = KICKOFF, cooldown = 0, goalT = 0, lastGoal = -1, pause = 0, winner = -1, time = 0;

      function kickoff() {
        ball.a = L / 2;
        ball.c = W / 2;
        ball.va = ball.vc = 0;
        trail.length = 0;
        hold = KICKOFF;
      }

      function goal(team) {
        score[team]++;
        lastGoal = team;
        goalT = GOAL_SHOW;
        for (let j = 0; j < 40; j++) {
          const an = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.15, 0.7);
          P.push({ a: ball.a, c: ball.c, va: Math.cos(an) * sp, vc: Math.sin(an) * sp, life: 1, team });
        }
        FLP.sound.play(660, 0.25, 'triangle', 0.2, 1.5);
        if (score[team] >= WIN) {
          winner = team;
          pause = PAUSE;
          setTimeout(() => FLP.sound.play(880, 0.5, 'triangle', 0.2, 1.3), 250);
        }
        kickoff();
        hold = GOAL_SHOW;
      }

      // Somme l'activité autour du ballon et renvoie la poussée (dirigée à l'opposé du mouvement).
      const push = [0, 0, 0];
      function sense(motion) {
        let pa = 0, pc = 0, total = 0;
        for (const ring of [0.55, 1.15]) {
          for (const d of DIRS) {
            const a = ball.a + d[0] * R * ring, c = ball.c + d[1] * R * ring;
            const v = motion.sample(X(a, c) / w, Y(a, c) / h);
            if (v > 0.3) {
              pa -= d[0] * v;
              pc -= d[1] * v;
              total += v;
            }
          }
        }
        push[0] = pa;
        push[1] = pc;
        push[2] = total;
        return push;
      }

      return {
        update(dt, motion) {
          time += dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 0.9;
            p.a += p.va * dt;
            p.c += p.vc * dt;
            p.va *= 1 - dt;
            p.vc *= 1 - dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (goalT > 0) goalT -= dt;
          if (pause > 0) {
            pause -= dt;
            if (pause <= 0) {
              score[0] = score[1] = 0;
              winner = -1;
              kickoff();
            }
            return;
          }
          if (hold > 0) {
            hold -= dt;
            return;
          }

          cooldown -= dt;
          if (cooldown <= 0) {
            const p = sense(motion);
            if (p[2] > 1.2) {
              let n = Math.hypot(p[0], p[1]), da, dc;
              if (n > 0.6) {
                da = p[0] / n;
                dc = p[1] / n;
              } else {
                // mouvement tout autour (pied posé sur le ballon) : il s'échappe au hasard
                const an = FLP.rand(FLP.TAU);
                da = Math.cos(an);
                dc = Math.sin(an);
              }
              ball.va += da * KICK;
              ball.vc += dc * KICK;
              cooldown = 0.3;
              FLP.sound.play(180, 0.09, 'sine', 0.18, 0.5);
            }
          }
          const sp = Math.hypot(ball.va, ball.vc);
          if (sp > VMAX) {
            ball.va *= VMAX / sp;
            ball.vc *= VMAX / sp;
          }
          const fr = Math.exp(-0.55 * dt);
          ball.va *= fr;
          ball.vc *= fr;
          ball.a += ball.va * dt;
          ball.c += ball.vc * dt;
          ball.spin += (ball.va / R) * dt;

          // bords latéraux
          if (ball.c < M + R) {
            ball.c = M + R;
            ball.vc = Math.abs(ball.vc) * 0.9;
          } else if (ball.c > W - M - R) {
            ball.c = W - M - R;
            ball.vc = -Math.abs(ball.vc) * 0.9;
          }
          // lignes de but : but si le ballon passe entre les poteaux, rebond sinon
          const inGoal = Math.abs(ball.c - W / 2) < G;
          if (ball.a < M + R) {
            if (inGoal) return goal(1);
            ball.a = M + R;
            ball.va = Math.abs(ball.va) * 0.9;
          } else if (ball.a > L - M - R) {
            if (inGoal) return goal(0);
            ball.a = L - M - R;
            ball.va = -Math.abs(ball.va) * 0.9;
          }
          trail.push(ball.a, ball.c);
          if (trail.length > 24) trail.splice(0, 2);
        },
        draw(ctx) {
          const rect = (a, c, la, lc) => (horiz ? ctx.rect(a, c, la, lc) : ctx.rect(c, a, lc, la));
          ctx.fillStyle = '#0f4d24';
          ctx.fillRect(0, 0, w, h);
          // bandes de tonte
          ctx.fillStyle = 'rgba(255,255,255,0.035)';
          ctx.beginPath();
          for (let i = 0; i < 8; i += 2) rect(M + ((L - 2 * M) * i) / 8, M, (L - 2 * M) / 8, W - 2 * M);
          ctx.fill();
          // moitiés aux couleurs des équipes, scores en filigrane
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round(S * 0.32)}px system-ui, sans-serif`;
          for (let t = 0; t < 2; t++) {
            ctx.fillStyle = `rgba(${TEAMS[t].rgb},0.22)`;
            const a = L * (t ? 0.75 : 0.25);
            ctx.fillText(String(score[t]), X(a, W / 2), Y(a, W / 2));
          }
          // lignes
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = Math.max(2, S * 0.006);
          ctx.beginPath();
          rect(M, M, L - 2 * M, W - 2 * M);
          ctx.moveTo(X(L / 2, M), Y(L / 2, M));
          ctx.lineTo(X(L / 2, W - M), Y(L / 2, W - M));
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, S * 0.14, 0, FLP.TAU);
          ctx.stroke();
          // buts : chaque équipe défend le sien
          for (let t = 0; t < 2; t++) {
            const flash = goalT > 0 && lastGoal !== t ? 0.5 + 0.5 * Math.sin(time * 25) : 0;
            ctx.shadowColor = TEAMS[t].color;
            ctx.shadowBlur = S * (0.03 + 0.05 * flash);
            ctx.fillStyle = flash > 0.5 ? '#fff' : TEAMS[t].color;
            ctx.beginPath();
            rect(t ? L - M * 1.1 : 0, W / 2 - G, M * 1.1, 2 * G);
            ctx.fill();
          }
          ctx.shadowBlur = 0;

          for (let i = 0; i < trail.length; i += 2) {
            const k = (i + 2) / (trail.length + 2);
            ctx.fillStyle = `rgba(255,255,255,${0.12 * k})`;
            ctx.beginPath();
            ctx.arc(X(trail[i], trail[i + 1]), Y(trail[i], trail[i + 1]), R * k, 0, FLP.TAU);
            ctx.fill();
          }
          for (const p of P) {
            ctx.fillStyle = `rgba(${TEAMS[p.team].rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(X(p.a, p.c), Y(p.a, p.c), S * 0.012 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }

          // ballon (il palpite pendant l'engagement, tant qu'il n'est pas jouable)
          const bx = X(ball.a, ball.c), by = Y(ball.a, ball.c);
          const r = R * (hold > 0 || pause > 0 ? 0.85 + 0.1 * Math.sin(time * 8) : 1);
          ctx.shadowColor = '#fff';
          ctx.shadowBlur = S * 0.04;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, FLP.TAU);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#212529';
          ctx.beginPath();
          ctx.arc(bx, by, r * 0.28, 0, FLP.TAU);
          for (let i = 0; i < 5; i++) {
            const an = ball.spin + (i / 5) * FLP.TAU;
            const px = bx + Math.cos(an) * r * 0.72, py = by + Math.sin(an) * r * 0.72;
            ctx.moveTo(px + r * 0.17, py);
            ctx.arc(px, py, r * 0.17, 0, FLP.TAU);
          }
          ctx.fill();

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
            ctx.fillText(`Nouveau match dans ${Math.ceil(pause)} s`, w / 2, h * 0.68);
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
