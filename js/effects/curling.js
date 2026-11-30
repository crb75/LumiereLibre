// Curling : deux joueurs lancent leurs pierres à tour de rôle vers la maison (la cible).
// On se place dans la zone de lancer pour choisir la ligne, la pierre part toute seule, puis on
// balaie devant elle : elle glisse plus loin et dévie du côté balayé. À la fin de la manche,
// le joueur le plus proche du centre marque un point par pierre mieux placée que la meilleure adverse.
(function () {
  const FLP = window.FLP;
  const STONES = 4, ENDS = 3; // pierres par joueur et par manche, nombre de manches
  const WAIT = 6, COUNT = 3; // attente maximale d'un lanceur, puis compte à rebours avant le départ
  const END_SHOW = 7, PAUSE = 9;
  const TEAMS = [
    { name: 'rouge', color: '#ff6b6b', rgb: '255,107,107' },
    { name: 'jaune', color: '#ffd43b', rgb: '255,212,59' },
  ];

  FLP.register({
    id: 'curling',
    limbs: true, // on joue avec les mains au mur, avec les pieds au sol
    name: 'Curling',
    desc: `Duel à deux joueurs, chacun son tour : lancez la pierre, balayez devant elle pour l'amener au centre de la cible.`,
    icon: '🥌',
    colors: ['#74c0fc', '#123a63'],
    create(w, h) {
      const S = Math.min(w, h);
      // Repère de la piste : a le long du grand côté (du lancer vers la maison), c en travers.
      const horiz = w >= h;
      const L = horiz ? w : h, W = horiz ? h : w;
      const X = (a, c) => (horiz ? a : c), Y = (a, c) => (horiz ? c : a);
      const M = S * 0.025; // bord de la piste
      const RS = S * 0.036; // rayon d'une pierre
      const RH = W * 0.3; // rayon de la maison
      const TA = L - W * 0.47, TC = W / 2; // centre de la maison
      const A0 = L * 0.1, DZ = L * 0.22; // position de départ de la pierre, fin de la zone de lancer
      const D = TA - A0;
      // Sans balayage, la pierre s'arrête juste avant la maison ; balayée tout du long, elle
      // dépasse le centre d'un demi-rayon. Le frottement balayé est calculé pour cela.
      const D0 = D - RH - RS * 3;
      const V0 = S * 0.26, MU = (V0 * V0) / (2 * D0);
      const SWEEP_GAIN = 1 - D0 / (D + RH * 0.5);
      const SWL = S * 0.32, SWW = S * 0.17; // zone de balayage : longueur devant la pierre, demi-largeur
      const STEER = S * 0.02; // accélération latérale maximale due au balayage
      const IGNORE2 = (RS * 2.2) ** 2; // la caméra voit la pierre projetée : on ignore ce qui l'entoure
      const CMIN = W * 0.22, CMAX = W * 0.78; // largeur dans laquelle on peut placer la pierre au départ

      const stones = [], P = [];
      const score = [0, 0];
      let end = 1, first = Math.random() < 0.5 ? 0 : 1, turn = 0;
      let phase = 'aim', cur = null, timer = 0, armed = false, count = COUNT, settle = 0;
      let sweep = 0, sweepSide = 0, sn = 0, sc = 0, an = 0, ac = 0, aw = 0;
      let result = null, pause = 0, winner = -1, time = 0, banner = 0, clack = 0;

      const team = () => (first + turn) % 2;
      // pierres qu'il reste à lancer au joueur t (celle qui glisse est déjà comptée comme lancée)
      const left = (t) =>
        STONES - (t === first ? Math.ceil(turn / 2) : Math.floor(turn / 2)) - (phase === 'slide' && team() === t ? 1 : 0);

      function newStone() {
        cur = { a: A0, c: TC, va: 0, vc: 0, team: team(), tc: TC, spin: 0 };
        stones.push(cur);
        phase = 'aim';
        timer = 0;
        armed = false;
        count = COUNT;
        banner = 2.5;
        sweep = 0;
      }

      function sparks(a, c, rgb, n, speed) {
        for (let j = 0; j < n; j++) {
          const an2 = FLP.rand(FLP.TAU), sp = S * FLP.rand(0.05, speed);
          P.push({ a, c, va: Math.cos(an2) * sp, vc: Math.sin(an2) * sp, life: 1, rgb });
        }
      }

      const dist = (s) => Math.hypot(s.a - TA, s.c - TC);
      const inHouse = (s) => dist(s) < RH + RS;

      // Pierres qui comptent : celles du joueur le plus proche du centre, tant qu'aucune
      // pierre adverse n'est mieux placée.
      function counting() {
        const sorted = stones.filter((s) => s !== cur || phase !== 'aim').filter(inHouse).sort((p, q) => dist(p) - dist(q));
        const out = [];
        for (const s of sorted) {
          if (s.team !== sorted[0].team) break;
          out.push(s);
        }
        return out;
      }

      function endTurn() {
        // une pierre restée dans la zone de lancer gênerait les suivantes
        for (let i = stones.length - 1; i >= 0; i--) if (stones[i].a < DZ + RS) remove(i);
        cur = null;
        turn++;
        if (turn < STONES * 2) return newStone();
        const win = counting();
        result = { team: win.length ? win[0].team : -1, pts: win.length, stones: win };
        if (win.length) score[result.team] += win.length;
        phase = 'endShow';
        timer = END_SHOW;
        FLP.sound.play(win.length ? 660 : 330, 0.4, 'triangle', 0.18, win.length ? 1.5 : 0.8);
      }

      function nextEnd() {
        stones.length = 0;
        turn = 0;
        // le joueur qui vient de marquer commence la manche suivante : l'autre aura la dernière pierre
        if (result.team >= 0) first = result.team;
        result = null;
        if (end >= ENDS) {
          winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
          phase = 'over';
          pause = PAUSE;
          cur = null;
          return;
        }
        end++;
        newStone();
      }

      function remove(i) {
        const s = stones[i];
        sparks(s.a, s.c, TEAMS[s.team].rgb, 14, 0.3);
        stones.splice(i, 1);
      }

      function onHit(nx, ny) {
        const x = nx * w, y = ny * h;
        const a = horiz ? x : y, c = horiz ? y : x;
        if (!cur) return;
        const da = a - cur.a, dc = c - cur.c;
        if (da * da + dc * dc < IGNORE2) return;
        if (phase === 'aim') {
          if (a > DZ) return;
          const k = Math.exp(-(dc * dc) / (S * 0.25) ** 2) + 0.02;
          ac += c * k;
          aw += k;
          an++;
        } else if (da > 0 && da < SWL && Math.abs(dc) < SWW) {
          sn++;
          sc += dc;
        }
      }

      function physics(dt) {
        let moving = false;
        for (const s of stones) {
          const sp = Math.hypot(s.va, s.vc);
          if (sp <= 0) continue;
          let mu = MU;
          if (s === cur) {
            mu *= 1 - SWEEP_GAIN * sweep;
            s.vc += sweepSide * sweep * STEER * dt;
          }
          const dec = mu * dt;
          if (sp <= dec) s.va = s.vc = 0;
          else {
            s.va *= 1 - dec / sp;
            s.vc *= 1 - dec / sp;
            moving = true;
          }
          s.a += s.va * dt;
          s.c += s.vc * dt;
          s.spin += (sp / RS) * dt * 0.15;
        }
        // chocs entre pierres : masses égales, on échange les vitesses le long de la ligne des centres
        for (let i = 0; i < stones.length; i++)
          for (let j = i + 1; j < stones.length; j++) {
            const p = stones[i], q = stones[j];
            let na = q.a - p.a, nc = q.c - p.c;
            const d = Math.hypot(na, nc);
            if (d >= 2 * RS || d < 1e-6) continue;
            na /= d;
            nc /= d;
            const push = (2 * RS - d) / 2;
            p.a -= na * push;
            p.c -= nc * push;
            q.a += na * push;
            q.c += nc * push;
            const rel = (q.va - p.va) * na + (q.vc - p.vc) * nc;
            if (rel >= 0) continue;
            const imp = -rel * 0.95;
            p.va -= imp * na;
            p.vc -= imp * nc;
            q.va += imp * na;
            q.vc += imp * nc;
            moving = true;
            if (clack <= 0) {
              clack = 0.08;
              FLP.sound.play(1100, 0.06, 'square', Math.min(0.2, 0.04 + -rel / S), 0.6);
              sparks((p.a + q.a) / 2, (p.c + q.c) / 2, '255,255,255', 6, 0.2);
            }
          }
        // une pierre qui touche un bord ou dépasse le fond est retirée du jeu
        for (let i = stones.length - 1; i >= 0; i--) {
          const s = stones[i];
          if (s.c < M + RS || s.c > W - M - RS || s.a > L - M - RS || s.a < -RS) {
            if (s === cur) cur = null;
            remove(i);
            FLP.sound.play(200, 0.15, 'sine', 0.1, 0.5);
          }
        }
        return moving;
      }

      function drawStone(ctx, s, mark) {
        const x = X(s.a, s.c), y = Y(s.a, s.c), t = TEAMS[s.team];
        if (mark) {
          ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.3 * Math.sin(time * 3)})`;
          ctx.lineWidth = RS * 0.14;
          ctx.beginPath();
          ctx.arc(x, y, RS * 1.3, 0, FLP.TAU);
          ctx.stroke();
        }
        ctx.fillStyle = '#868e96';
        ctx.beginPath();
        ctx.arc(x, y, RS, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = '#dee2e6';
        ctx.beginPath();
        ctx.arc(x, y, RS * 0.84, 0, FLP.TAU);
        ctx.fill();
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.arc(x, y, RS * 0.62, 0, FLP.TAU);
        ctx.fill();
        // poignée
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = RS * 0.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(s.spin) * RS * 0.36, y - Math.sin(s.spin) * RS * 0.36);
        ctx.lineTo(x + Math.cos(s.spin) * RS * 0.36, y + Math.sin(s.spin) * RS * 0.36);
        ctx.stroke();
      }

      newStone();

      return {
        update(dt, motion) {
          time += dt;
          clack -= dt;
          if (banner > 0) banner -= dt;
          for (let i = P.length - 1; i >= 0; i--) {
            const p = P[i];
            p.life -= dt * 1.8;
            p.a += p.va * dt;
            p.c += p.vc * dt;
            if (p.life <= 0) P.splice(i, 1);
          }
          if (phase === 'over') {
            pause -= dt;
            if (pause <= 0) {
              score[0] = score[1] = 0;
              end = 1;
              winner = -1;
              first = 1 - first;
              newStone();
            }
            return;
          }
          if (phase === 'endShow') {
            timer -= dt;
            if (timer <= 0) nextEnd();
            return;
          }
          sn = sc = an = ac = aw = 0;
          motion.forEachHit(onHit);

          if (phase === 'aim') {
            // la pierre se place en face du joueur présent dans la zone de lancer
            if (an >= 2) {
              cur.tc = FLP.clamp(ac / aw, CMIN, CMAX);
              armed = true;
            }
            cur.c += (cur.tc - cur.c) * Math.min(1, dt * 8);
            timer += dt;
            if (!armed && timer > WAIT) armed = true; // personne : la pierre part quand même
            if (!armed) return;
            const before = Math.ceil(count);
            count -= dt;
            if (count > 0) {
              if (Math.ceil(count) < before) FLP.sound.play(500, 0.08, 'sine', 0.1);
              return;
            }
            // petite variation de force d'un lancer à l'autre
            cur.va = Math.sqrt(2 * MU * (D0 + FLP.rand(-RS, RS)));
            phase = 'slide';
            settle = 0;
            FLP.sound.play(240, 0.3, 'sine', 0.12, 0.6);
            return;
          }

          // glisse : le balayage n'agit que sur la pierre qui vient d'être lancée
          const target = cur && Math.hypot(cur.va, cur.vc) > 0 ? Math.min(1, sn / 4) : 0;
          sweep += (target - sweep) * Math.min(1, dt * 6);
          if (sn) sweepSide += (FLP.clamp(sc / sn / SWW, -1, 1) - sweepSide) * Math.min(1, dt * 6);
          if (physics(dt)) settle = 0;
          else if ((settle += dt) > 0.7) endTurn();
        },
        draw(ctx) {
          const rect = (a, c, la, lc) => (horiz ? ctx.rect(a, c, la, lc) : ctx.rect(c, a, lc, la));
          const line = (a0, c0, a1, c1) => {
            ctx.moveTo(X(a0, c0), Y(a0, c0));
            ctx.lineTo(X(a1, c1), Y(a1, c1));
          };
          const tx = X(TA, TC), ty = Y(TA, TC);
          ctx.fillStyle = '#081a30';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#123a63';
          ctx.beginPath();
          rect(M, M, L - 2 * M, W - 2 * M);
          ctx.fill();

          // zone de lancer, aux couleurs du joueur qui joue
          if (phase === 'aim') {
            ctx.fillStyle = `rgba(${TEAMS[cur.team].rgb},0.16)`;
            ctx.beginPath();
            rect(M, M, DZ - M, W - 2 * M);
            ctx.fill();
          }
          // maison
          for (const [r, col] of [[1, 'rgba(77,171,247,0.55)'], [0.68, '#123a63'], [0.4, 'rgba(255,107,107,0.5)'], [0.13, '#123a63']]) {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(tx, ty, RH * r, 0, FLP.TAU);
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = Math.max(1.5, S * 0.004);
          ctx.beginPath();
          rect(M, M, L - 2 * M, W - 2 * M);
          line(M, TC, L - M, TC);
          line(TA, M, TA, W - M);
          line(DZ, M, DZ, W - M);
          ctx.stroke();

          // zone de balayage devant la pierre qui glisse
          const sliding = phase === 'slide' && cur && Math.hypot(cur.va, cur.vc) > 0;
          if (sliding) {
            ctx.fillStyle = `rgba(255,255,255,${0.07 + 0.16 * sweep})`;
            ctx.beginPath();
            rect(cur.a + RS * 1.6, cur.c - SWW, SWL - RS * 1.6, 2 * SWW);
            ctx.fill();
          }

          for (const p of P) {
            ctx.fillStyle = `rgba(${p.rgb},${Math.max(0, p.life)})`;
            ctx.beginPath();
            ctx.arc(X(p.a, p.c), Y(p.a, p.c), S * 0.007 * p.life + 1, 0, FLP.TAU);
            ctx.fill();
          }
          const marked = phase === 'endShow' ? result.stones : counting();
          for (const s of stones) drawStone(ctx, s, marked.includes(s));

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (phase === 'aim') {
            // compte à rebours autour de la pierre
            const x = X(cur.a, cur.c), y = Y(cur.a, cur.c);
            ctx.strokeStyle = TEAMS[cur.team].color;
            ctx.lineWidth = RS * 0.22;
            ctx.beginPath();
            ctx.arc(x, y, RS * 1.6, -Math.PI / 2, -Math.PI / 2 + FLP.TAU * (armed ? count / COUNT : 1));
            ctx.stroke();
            if (armed) {
              ctx.fillStyle = '#fff';
              ctx.font = `800 ${Math.round(RS * 1.5)}px system-ui, sans-serif`;
              ctx.fillText(String(Math.max(1, Math.ceil(count))), X(cur.a + RS * 3.2, cur.c), Y(cur.a + RS * 3.2, cur.c));
            }
          }

          // tableau : manche, scores, pierres restantes
          const m = S * 0.045, fs = S * 0.042;
          ctx.textAlign = 'left';
          ctx.font = `700 ${Math.round(fs * 0.8)}px system-ui, sans-serif`;
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillText(`Manche ${end}/${ENDS}`, m, m + fs * 0.4);
          ctx.font = `800 ${Math.round(fs)}px system-ui, sans-serif`;
          for (let t = 0; t < 2; t++) {
            const y = m + fs * (1.6 + t * 1.25);
            ctx.fillStyle = TEAMS[t].color;
            ctx.fillText(String(score[t]), m, y);
            const n = phase === 'endShow' || phase === 'over' ? 0 : left(t);
            for (let i = 0; i < n; i++) {
              ctx.beginPath();
              ctx.arc(m + fs * (1.3 + i * 0.75), y, fs * 0.28, 0, FLP.TAU);
              ctx.fill();
            }
          }

          ctx.textAlign = 'center';
          const big = `800 ${Math.round(S * 0.085)}px system-ui, sans-serif`, small = `600 ${Math.round(S * 0.04)}px system-ui, sans-serif`;
          if (phase === 'over') {
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = winner < 0 ? '#fff' : TEAMS[winner].color;
            ctx.font = big;
            ctx.fillText(winner < 0 ? 'Égalité !' : `Victoire du joueur ${TEAMS[winner].name} !`, w / 2, h * 0.42);
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.fillText(`${score[0]} – ${score[1]}`, w / 2, h * 0.56);
            ctx.font = small;
            ctx.fillStyle = 'rgba(255,255,255,0.7)';
            ctx.fillText(`Nouvelle partie dans ${Math.ceil(pause)} s`, w / 2, h * 0.68);
          } else if (phase === 'endShow') {
            ctx.font = big;
            ctx.fillStyle = result.team < 0 ? '#fff' : TEAMS[result.team].color;
            const msg = result.team < 0 ? 'Manche nulle' : `${result.pts} point${result.pts > 1 ? 's' : ''} pour le joueur ${TEAMS[result.team].name}`;
            ctx.fillText(msg, w / 2, h * 0.14);
          } else if (phase === 'aim' && banner > 0) {
            ctx.globalAlpha = Math.min(1, banner);
            ctx.font = big;
            ctx.fillStyle = TEAMS[cur.team].color;
            ctx.fillText(`Au joueur ${TEAMS[cur.team].name} !`, w / 2, h * 0.14);
            ctx.font = small;
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.fillText('Placez-vous dans la zone de lancer, puis balayez', w / 2, h * 0.14 + S * 0.075);
            ctx.globalAlpha = 1;
          } else if (sliding) {
            ctx.font = small;
            ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.4 * sweep})`;
            ctx.fillText('Balayez devant la pierre !', w / 2, h * 0.1);
          }
        },
      };
    },
  });
})();
