// Application : boucle de rendu, menu, réglages, calibration.
(function () {
  const FLP = window.FLP, M = FLP.motion, S = FLP.settings;
  const $ = (id) => document.getElementById(id);

  const stage = $('stage');
  const ctx = stage.getContext('2d');
  let W = 0, H = 0;
  let index = 0, current = null;
  let menuOpen = true, settingsOpen = false, mire = false, debug = false;
  let mouse = false; // la souris simule-t-elle un mouvement ? (essai sans caméra ; jamais mémorisé)
  let rotateTimer = 0;

  // ---------- effets ----------
  const isAvail = (e) => !e.surfaces || e.surfaces.includes(S.surface);

  function startEffect(i, dir = 1) {
    const n = FLP.effects.length;
    index = ((i % n) + n) % n;
    // on saute les effets qui ne conviennent pas à la surface choisie
    for (let k = 0; k < n && !isAvail(FLP.effects[index]); k++) index = (index + dir + n) % n;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    current = FLP.effects[index].create(W, H, { surface: S.surface });
    rotateTimer = 0;
    document.querySelectorAll('.card').forEach((c, k) => {
      c.classList.toggle('active', k === index);
      c.classList.toggle('hidden', !isAvail(FLP.effects[k]));
    });
  }

  function resize() {
    // L'image projetée remplit l'écran, ou prend le format choisi (réglage screenRatio) : elle est
    // alors la plus grande possible, centrée, avec des bandes noires sur les côtés ou en haut et en bas.
    const sw = Math.max(320, window.innerWidth), sh = Math.max(200, window.innerHeight);
    const ratio = { '16:9': 16 / 9, '16:10': 1.6, '4:3': 4 / 3 }[S.screenRatio];
    W = ratio ? Math.round(Math.min(sw, sh * ratio)) : sw;
    H = ratio ? Math.round(Math.min(sh, sw / ratio)) : sh;
    stage.width = W;
    stage.height = H;
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';
    stage.style.left = Math.round((window.innerWidth - W) / 2) + 'px';
    stage.style.top = Math.round((window.innerHeight - H) / 2) + 'px';
    startEffect(index);
  }

  // ---------- surface de projection (sol / mur) ----------
  // Chaque surface garde sa propre calibration : on ne règle pas la caméra de la même façon.
  const CALIB = ['quad', 'threshold', 'persist', 'flipH', 'flipV'];
  const clone = (v) => JSON.parse(JSON.stringify(v));

  function showSurface() {
    document.querySelectorAll('[data-surface]').forEach((b) => {
      const on = b.dataset.surface === S.surface;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function setSurface(s) {
    if (s === S.surface) return;
    const keep = {};
    CALIB.forEach((k) => (keep[k] = clone(S[k])));
    S.profiles[S.surface] = keep;
    S.surface = s;
    const p = S.profiles[s];
    if (p) CALIB.forEach((k) => { if (p[k] !== undefined) S[k] = clone(p[k]); });
    M.rebuild();
    FLP.saveSettings();
    syncSettingsUI();
    showSurface();
    startEffect(index);
  }

  // ---------- menu ----------
  function buildMenu() {
    const cards = $('cards');
    FLP.effects.forEach((e, i) => {
      const b = document.createElement('button');
      b.className = 'card';
      b.style.background = `linear-gradient(145deg, ${e.colors[0]}, ${e.colors[1]})`;
      const icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = e.icon;
      const h = document.createElement('h3');
      h.textContent = e.name;
      const p = document.createElement('p');
      p.textContent = e.desc;
      b.append(icon, h, p);
      b.addEventListener('click', () => {
        startEffect(i);
        setMenu(false);
      });
      cards.appendChild(b);
    });
  }

  function setMenu(open) {
    menuOpen = open;
    $('menu').classList.toggle('hidden', !open);
    if (open) setSettings(false);
  }

  function setSettings(open) {
    settingsOpen = open;
    $('settings').classList.toggle('hidden', !open);
    if (open) {
      $('menu').classList.add('hidden');
      menuOpen = false;
      refreshCameras();
    } else {
      mire = false;
      $('chkMire').checked = false;
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }

  // ---------- caméra ----------
  function showCamStatus() {
    const el = $('camStatus');
    el.className = 'status ' + M.status;
    el.textContent = '';
    if (M.status === 'ok') el.textContent = '● Caméra active — pensez à calibrer la zone projetée.';
    else if (M.status === 'starting') el.textContent = 'Démarrage de la caméra…';
    else {
      el.textContent = (M.status === 'error' ? M.error : 'Caméra inactive.') + ' Pour tester sans caméra : le tactile, ou la souris (touche O).';
      const b = document.createElement('button');
      b.className = 'btn small';
      b.textContent = 'Activer la caméra';
      b.addEventListener('click', () => M.start());
      el.appendChild(b);
    }
  }

  async function refreshCameras() {
    const sel = $('selCam');
    const cams = await M.listCameras();
    const cur = M.currentDeviceId() || S.deviceId;
    sel.textContent = '';
    if (!cams.length) {
      const o = document.createElement('option');
      o.textContent = 'Aucune caméra détectée';
      o.value = '';
      sel.appendChild(o);
    }
    cams.forEach((c, i) => {
      const o = document.createElement('option');
      o.value = c.deviceId;
      o.textContent = c.label || `Caméra ${i + 1}`;
      if (c.deviceId === cur) o.selected = true;
      sel.appendChild(o);
    });
  }

  M.onStatus = () => {
    showCamStatus();
    if (M.status === 'ok' && settingsOpen) refreshCameras();
  };

  // ---------- réglages ----------
  function syncSettingsUI() {
    // curseur "sensibilité" : à droite = plus sensible = seuil plus bas
    $('rngThr').value = 96 - S.threshold;
    $('rngPersist').value = S.persist;
    $('chkFlipH').checked = S.flipH;
    $('chkFlipV').checked = S.flipV;
    $('chkSound').checked = S.sound;
    $('chkPose').checked = S.pose;
    $('chkAim').checked = S.aim;
    $('chkSplit').checked = S.split;
    $('chkPartial').checked = S.partial;
    $('selRotate').value = String(S.rotateMin);
    $('valThr').textContent = `(seuil ${S.threshold})`;
    $('valPersist').textContent = `(${Number(S.persist).toFixed(2)} s)`;
  }

  function bindSettings() {
    const thr = $('rngThr'), per = $('rngPersist');
    const showVals = syncSettingsUI;
    syncSettingsUI();
    showSurface();
    document.querySelectorAll('[data-surface]').forEach((b) => b.addEventListener('click', () => setSurface(b.dataset.surface)));

    thr.addEventListener('input', () => { S.threshold = 96 - Number(thr.value); showVals(); FLP.saveSettings(); });
    per.addEventListener('input', () => { S.persist = Number(per.value); showVals(); FLP.saveSettings(); });
    $('chkFlipH').addEventListener('change', (e) => { S.flipH = e.target.checked; M.rebuild(); FLP.saveSettings(); });
    $('chkFlipV').addEventListener('change', (e) => { S.flipV = e.target.checked; M.rebuild(); FLP.saveSettings(); });
    $('chkPose').addEventListener('change', (e) => { S.pose = e.target.checked; FLP.saveSettings(); });
    $('chkSplit').addEventListener('change', (e) => { S.split = e.target.checked; FLP.saveSettings(); });
    $('chkPartial').addEventListener('change', (e) => { S.partial = e.target.checked; FLP.saveSettings(); });
    $('chkAim').addEventListener('change', (e) => { S.aim = e.target.checked; FLP.saveSettings(); });
    $('chkSound').addEventListener('change', (e) => { S.sound = e.target.checked; FLP.saveSettings(); });
    $('selRotate').addEventListener('change', (e) => { S.rotateMin = Number(e.target.value); rotateTimer = 0; FLP.saveSettings(); });
    $('chkMire').addEventListener('change', (e) => { mire = e.target.checked; });
    $('chkDebug').addEventListener('change', (e) => { debug = e.target.checked; });
    $('chkMouse').addEventListener('change', (e) => { mouse = e.target.checked; });
    const showScreen = () => document.querySelectorAll('[data-screen]').forEach((b) => b.classList.toggle('on', b.dataset.screen === S.screenRatio));
    showScreen();
    document.querySelectorAll('[data-screen]').forEach((b) => b.addEventListener('click', () => {
      if (S.screenRatio === b.dataset.screen) return;
      S.screenRatio = b.dataset.screen;
      FLP.saveSettings();
      showScreen();
      resize(); // l'effet en cours redémarre à la nouvelle taille
    }));
    const showRatio = () => document.querySelectorAll('[data-ratio]').forEach((b) => b.classList.toggle('on', b.dataset.ratio === S.camRatio));
    showRatio();
    document.querySelectorAll('[data-ratio]').forEach((b) => b.addEventListener('click', () => {
      if (S.camRatio === b.dataset.ratio) return;
      S.camRatio = b.dataset.ratio;
      FLP.saveSettings();
      showRatio();
      M.start(); // la caméra redémarre dans le nouveau format
    }));
    $('selCam').addEventListener('change', (e) => { S.deviceId = e.target.value; FLP.saveSettings(); M.start(); });
    $('btnResetQuad').addEventListener('click', () => { S.quad = FLP.defaultQuad(); M.rebuild(); FLP.saveSettings(); });
    $('btnCloseSettings').addEventListener('click', () => setSettings(false));
    $('btnSettings').addEventListener('click', () => setSettings(true));
    $('hudSettings').addEventListener('click', () => setSettings(!settingsOpen));
    $('hudMenu').addEventListener('click', () => setMenu(true));
    $('btnFull').addEventListener('click', toggleFullscreen);
    $('hudFull').addEventListener('click', toggleFullscreen);
  }

  // ---------- aperçu caméra + poignées de calibration ----------
  const preview = $('preview');
  const pctx = preview.getContext('2d');
  let drag = -1;

  function previewPos(e) {
    const r = preview.getBoundingClientRect();
    return [FLP.clamp((e.clientX - r.left) / r.width, 0, 1), FLP.clamp((e.clientY - r.top) / r.height, 0, 1)];
  }
  preview.addEventListener('pointerdown', (e) => {
    const [x, y] = previewPos(e);
    let best = -1, bd = 0.02; // distance² maximale pour saisir une poignée
    S.quad.forEach((p, i) => {
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    drag = best;
    if (drag >= 0) preview.setPointerCapture(e.pointerId);
  });
  preview.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    S.quad[drag] = previewPos(e);
    M.rebuild();
  });
  const endDrag = () => {
    if (drag >= 0) FLP.saveSettings();
    drag = -1;
  };
  preview.addEventListener('pointerup', endDrag);
  preview.addEventListener('pointercancel', endDrag);

  function drawPreview() {
    const v = M.video;
    const ok = M.status === 'ok' && v.videoWidth > 0;
    if (ok) {
      const ph = Math.round((320 * v.videoHeight) / v.videoWidth);
      if (preview.height !== ph) preview.height = ph;
    }
    const pw = preview.width, ph = preview.height;
    if (ok) pctx.drawImage(v, 0, 0, pw, ph);
    else {
      pctx.fillStyle = '#111';
      pctx.fillRect(0, 0, pw, ph);
      pctx.fillStyle = '#aaa';
      pctx.font = '14px system-ui, sans-serif';
      pctx.textAlign = 'center';
      pctx.fillText('Caméra indisponible', pw / 2, ph / 2);
    }
    const q = S.quad;
    pctx.lineWidth = 2;
    pctx.strokeStyle = '#5ad1c0';
    pctx.fillStyle = 'rgba(90,209,192,0.15)';
    pctx.beginPath();
    q.forEach((p, i) => (i ? pctx.lineTo(p[0] * pw, p[1] * ph) : pctx.moveTo(p[0] * pw, p[1] * ph)));
    pctx.closePath();
    pctx.fill();
    pctx.stroke();
    pctx.font = '700 12px system-ui, sans-serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    q.forEach((p, i) => {
      const x = FLP.clamp(p[0] * pw, 10, pw - 10), y = FLP.clamp(p[1] * ph, 10, ph - 10);
      pctx.fillStyle = '#5ad1c0';
      pctx.beginPath();
      pctx.arc(x, y, 10, 0, FLP.TAU);
      pctx.fill();
      pctx.fillStyle = '#04201c';
      pctx.fillText(String(i + 1), x, y + 0.5);
    });
    // Aide au cadrage, au sol : un joueur debout sur l'image projetée dépasse au-dessus d'elle dans le champ
    // de la caméra, de toute sa taille. Le haut de l'image projetée doit donc laisser cette place au-dessus
    // de lui (ligne en pointillés), sinon les têtes sont coupées et le modèle ne reconnaît plus les joueurs.
    // La taille d'un joueur est mesurée sur ceux que le modèle a vus (2,9 fois la longueur du tronc, d'après
    // un enregistrement réel) ; avant d'en avoir vu un, on compte 60 % de la hauteur de l'aperçu.
    const top = Math.min(...q.map((p) => p[1])), bottom = Math.max(...q.map((p) => p[1]));
    const tall = M.torso ? FLP.clamp(2.9 * M.torso, 0.3, 0.9) : 0.6;
    const guide = Math.min(0.95, tall + 0.03);
    const tooHigh = S.pose && S.surface === 'sol' && top < guide - 0.03;
    if (tooHigh) {
      pctx.strokeStyle = '#ffa94d';
      pctx.setLineDash([6, 5]);
      pctx.beginPath();
      pctx.moveTo(0, guide * ph);
      pctx.lineTo(pw, guide * ph);
      pctx.stroke();
      pctx.setLineDash([]);
      pctx.font = '700 11px system-ui, sans-serif';
      pctx.textBaseline = 'bottom';
      pctx.lineWidth = 3;
      pctx.strokeStyle = 'rgba(0,0,0,0.8)';
      pctx.fillStyle = '#ffa94d';
      pctx.strokeText('image projetée : sous cette ligne', pw / 2, guide * ph - 3);
      pctx.fillText('image projetée : sous cette ligne', pw / 2, guide * ph - 3);
    }
    drawSkeletons(pw, ph);
    $('activity').textContent = M.status === 'ok' ? `Caméra : ${v.videoWidth} × ${v.videoHeight} · Activité : ${Math.round(M.activity * 100)} %` : '';
    const pose = { off: 'pas encore chargée', loading: 'chargement…', ok: `active, ${M.poseCount} personne${M.poseCount > 1 ? 's' : ''} en vue` + (M.track ? `, ${M.track === 'feet' ? 'pieds' : 'mains'} situés dans ${Math.round(M.poseSure * 100)} % des analyses` : '') + (M.poseHz ? `, analyse en ${Math.round(M.poseMs)} ms, ${Math.round(M.poseHz)} par seconde` : ''), error: `indisponible (${M.poseError})` }[M.poseStatus];
    $('poseStatus').textContent = S.pose ? `Reconnaissance de pose : ${pose}` : '';
    const P2 = FLP.pose2;
    const pose2 = { off: 'pas encore chargé', loading: 'chargement…', ok: `prêt, calcul sur ${P2.gpu ? 'la carte graphique' : 'le processeur (lent)'}${P2.apart ? '' : ', dans la page (l’affichage peut saccader)'}` + (P2.ms ? `, analyse en ${Math.round(P2.ms)} ms` : ''), error: `indisponible (${P2.error})` }[P2.status];
    $('pose2Status').textContent = S.pose && S.partial ? `Second modèle : ${pose2}` : '';
    let warn = '';
    if (tooHigh) {
      const pc = (v) => Math.round(v * 100) + ' %';
      const need = guide + (bottom - top); // hauteur d'aperçu qu'il faudrait : un joueur, plus l'image projetée
      warn = `⚠ Cadrage : un joueur debout occupe environ ${pc(tall)} de la hauteur de l'aperçu (${M.torso ? 'mesuré' : 'estimé : faites passer quelqu’un devant la caméra pendant un jeu pour le mesurer'}), et le haut de l'image projetée n'est qu'à ${pc(top)} du haut : les têtes sont hors champ${S.partial && FLP.pose2.status === 'ok' ? ' : ces joueurs sont suivis par le second modèle, plus lent et moins précis' : ' et les joueurs ne sont pas reconnus'}. `;
      warn += need > 0.97
        ? `L'image projetée occupe elle-même ${pc(bottom - top)} de la hauteur : les deux ne tiennent pas ensemble. Éloignez la caméra d'environ ${pc(need / 0.95 - 1)} (ou prenez un objectif plus grand-angle), puis inclinez-la pour que l'image projetée soit sous la ligne orange, son bord le plus proche tout en bas de l'aperçu.`
        : `Inclinez la caméra vers le haut jusqu'à ce que toute l'image projetée soit sous la ligne orange, son bord le plus proche tout en bas de l'aperçu.`;
      warn += ' Refaites ensuite la calibration des coins.';
    }
    // sur les côtés aussi : un joueur qui attend au bord de l'image, ou juste à côté, doit rester dans le champ
    const side = Math.min(...q.map((p) => Math.min(p[0], 1 - p[0])));
    if (S.pose && S.surface === 'sol' && side < 0.2) warn += `${warn ? ' ' : '⚠ Cadrage : '}Sur les côtés, l'image projetée arrive à ${Math.round(side * 100)} % du bord de l'aperçu : un joueur placé au bord de l'image, ou juste à côté, est coupé. Gardez 20 % de marge de chaque côté.`;
    $('frameWarn').textContent = warn;
  }

  // Squelettes vus par la reconnaissance de pose, sur l'aperçu caméra. La couleur dit la confiance du
  // modèle dans chaque point : vert = bien visible, orange = douteux, rouge = deviné.
  // Le modèle donne plusieurs points par main (poignet, base de l'index, de l'auriculaire, pouce) et
  // par pied (cheville, talon, pointe), de confiances inégales. On n'en montre qu'un, plus gros : la
  // position que le jeu retient (voir motion._detect), avec la confiance du meilleur de ses points.
  const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
  const ENDS = [[15, 17, 19], [16, 18, 20], [27, 29, 31], [28, 30, 32]];
  const visOf = (p) => (p.visibility === undefined ? 1 : p.visibility);
  const visColor = (v) => (v >= 0.6 ? '#39ff14' : v >= 0.3 ? '#ffa94d' : '#ff5c5c');
  function drawSkeletons(pw, ph) {
    if (!S.pose || !M.track || M.poseStatus !== 'ok') return;
    if (M.split) {
      // option « deux moitiés » : les deux bandes présentées au modèle, gauche en jaune, droite en violet
      pctx.lineWidth = 1;
      pctx.setLineDash([4, 4]);
      M.tiles.forEach((t, i) => {
        pctx.strokeStyle = i ? '#b197fc' : '#ffd43b';
        pctx.strokeRect(t.ax * pw + 1 + i, 1 + i, t.aw * pw - 2 - 2 * i, ph - 2 - 2 * i);
      });
      pctx.setLineDash([]);
    }
    pctx.font = '600 10px system-ui, sans-serif';
    pctx.textAlign = 'left';
    pctx.textBaseline = 'middle';
    for (const lm of M.skeletons) {
      pctx.lineWidth = 2;
      for (const [a, b] of BONES) {
        if (!lm[a] || !lm[b]) continue;
        pctx.strokeStyle = visColor(Math.min(visOf(lm[a]), visOf(lm[b])));
        pctx.beginPath();
        pctx.moveTo(lm[a].x * pw, lm[a].y * ph);
        pctx.lineTo(lm[b].x * pw, lm[b].y * ph);
        pctx.stroke();
      }
      for (const i of [0, 11, 12, 13, 14, 23, 24, 25, 26]) { // nez, épaules, coudes, hanches, genoux
        if (!lm[i]) continue;
        pctx.fillStyle = visColor(visOf(lm[i]));
        pctx.beginPath();
        pctx.arc(lm[i].x * pw, lm[i].y * ph, 2.5, 0, FLP.TAU);
        pctx.fill();
      }
      for (const ids of ENDS) {
        // même calcul que le jeu : moyenne des points assez visibles, pondérée par leur visibilité
        let x = 0, y = 0, n = 0, best = 0;
        for (const id of ids) {
          const v = lm[id] ? visOf(lm[id]) : 0;
          if (v > best) best = v;
          if (v < 0.3) continue;
          x += lm[id].x * v;
          y += lm[id].y * v;
          n += v;
        }
        if (n) (x /= n), (y /= n);
        else if (lm[ids[0]]) (x = lm[ids[0]].x), (y = lm[ids[0]].y); // trop peu visible : ignoré par le jeu
        else continue;
        x *= pw;
        y *= ph;
        pctx.fillStyle = visColor(best);
        pctx.strokeStyle = '#000';
        pctx.lineWidth = 1;
        pctx.beginPath();
        pctx.arc(x, y, 4.5, 0, FLP.TAU);
        pctx.fill();
        pctx.stroke();
        const text = Math.round(best * 100) + ' %';
        pctx.fillStyle = 'rgba(0,0,0,0.65)';
        pctx.fillRect(x + 7, y - 6, pctx.measureText(text).width + 4, 12);
        pctx.fillStyle = visColor(best);
        pctx.fillText(text, x + 9, y + 0.5);
      }
    }
  }

  // ---------- mire et visualisation de la détection ----------
  function drawMire() {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    const r = Math.min(W, H) * 0.07;
    const pts = [[0, 0], [W, 0], [W, H], [0, H]];
    ctx.font = `800 ${Math.round(r * 0.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    pts.forEach((p, i) => {
      const cx = p[0] ? W - r * 1.3 : r * 1.3, cy = p[1] ? H - r * 1.3 : r * 1.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, FLP.TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(String(i + 1), cx, cy);
    });
    ctx.strokeStyle = '#000';
    ctx.lineWidth = Math.max(6, r * 0.15);
    ctx.strokeRect(0, 0, W, H);
  }

  // Point de visée : un petit point rouge là où le jeu situe chaque main (ou pied) suivie.
  function drawAim() {
    if (!M.track || !M.limbPose) return;
    const pts = M.points[M.track], r = Math.max(4, Math.min(W, H) * 0.009);
    ctx.fillStyle = '#ff1a1a';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1.5, r * 0.3);
    for (let k = 0; k < pts.length; k += 2) {
      ctx.beginPath();
      ctx.arc(pts[k] * W, pts[k + 1] * H, r, 0, FLP.TAU);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawDebug() {
    const cw = W / M.gw, ch = H / M.gh, g = M.grid;
    ctx.fillStyle = '#39ff14';
    for (let y = 0; y < M.gh; y++) {
      for (let x = 0; x < M.gw; x++) {
        const v = g[y * M.gw + x];
        if (v <= 0 && !(M.track && M.limbMask[y * M.gw + x])) continue;
        // en rouge : les cellules retenues comme des pieds ; en bleu clair : comme des mains
        const limb = M.track && M.limbMask[y * M.gw + x];
        ctx.fillStyle = !limb ? '#39ff14' : M.track === 'feet' ? '#ff2d2d' : '#22d3ee';
        ctx.globalAlpha = limb ? 0.85 : v * 0.6;
        ctx.fillRect(x * cw, y * ch, cw + 1, ch + 1);
      }
    }
    ctx.globalAlpha = 1;
    // ce qui commande le jeu en cours, et d'où vient l'information
    if (M.track) {
      const what = M.track === 'feet' ? 'pieds' : 'mains';
      const why = !S.pose ? 'reconnaissance de pose désactivée'
        : M.poseStatus === 'loading' || M.poseStatus === 'off' ? 'modèle de pose en cours de chargement'
        : M.poseStatus === 'error' ? `modèle de pose indisponible (${M.poseError})`
        : `le modèle de pose ne situe pas assez souvent les ${what} : ${Math.round(M.poseSure * 100)} % des analyses`;
      const text = M.limbPose
        ? `Suivi des ${what} par reconnaissance de pose : ${M.poseCount} personne${M.poseCount > 1 ? 's' : ''}, ${Math.round(M.poseMs)} ms, ${Math.round(M.poseHz)} analyses/s`
        : `Suivi des ${what} par le mouvement seul (${why})`;
      const fs = Math.max(14, Math.round(Math.min(W, H) * 0.028));
      ctx.font = `600 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(0, H - fs * 1.7, ctx.measureText(text).width + fs, fs * 1.7);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, fs * 0.5, H - fs * 0.4);
    }
    // reconnaissance de pose : un cercle sur chaque main (ou pied) repérée
    if (M.track && M.limbPose) {
      const pts = M.points[M.track];
      ctx.lineWidth = 3;
      for (let k = 0; k < pts.length; k += 2) {
        // cercle jaune : pied posé au sol ; blanc : main, ou pied en mouvement ;
        // en pointillés : perdu de vue à la dernière analyse, prolongé sur sa lancée
        ctx.strokeStyle = M.planted[k >> 1] ? '#ffd43b' : '#fff';
        ctx.setLineDash(M.coasting[k >> 1] ? [8, 8] : []);
        ctx.beginPath();
        ctx.arc(pts[k] * W, pts[k + 1] * H, Math.min(W, H) * 0.03, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }

  // ---------- entrées ----------
  // Le tactile simule un mouvement (pour un essai sans caméra). La souris est ignorée, sauf si on l'a
  // demandé (touche O ou réglages) : posée sur l'image pendant un jeu, ou déplacée pour atteindre un
  // bouton, elle passait pour une main ou un pied.
  function pointerToMotion(e) {
    if (e.pointerType === 'mouse' && !mouse) return;
    const box = stage.getBoundingClientRect();
    M.pointer((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  }
  stage.addEventListener('pointermove', pointerToMotion);
  stage.addEventListener('pointerdown', pointerToMotion);

  // Enregistre dans un fichier le journal des dernières analyses de pose (une quinzaine de secondes),
  // pour examiner après coup un défaut de suivi. À faire juste après avoir vu le défaut.
  function saveJournal() {
    const data = {
      quand: new Date().toISOString(), deuxMoities: S.split, corpsCoupes: S.partial, secondModele: [FLP.pose2.status, FLP.pose2.gpu ? 'gpu' : 'cpu', FLP.pose2.apart ? 'fil séparé' : 'dans la page', Math.round(FLP.pose2.ms)], suivi: M.track, surface: S.surface, pose: M.poseStatus,
      camera: [M.video.videoWidth, M.video.videoHeight], ecran: [W, H], coins: S.quad, miroirs: [S.flipH, S.flipV], sensibilite: S.threshold, remanence: S.persist, effet: current ? FLP.effects[index].id : '',
      analyses: M.journal,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = 'lumiere-libre-pose.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  let hudTimer = 0;
  window.addEventListener('mousemove', () => {
    $('hud').classList.add('show');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => $('hud').classList.remove('show'), 2500);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape') return;
    const k = e.key.toLowerCase();
    if (k === 'm') setMenu(!menuOpen);
    else if (k === 'escape') {
      if (settingsOpen) setSettings(false);
      else setMenu(!menuOpen);
    } else if (k === 'c') setSettings(!settingsOpen);
    else if (k === 'f') toggleFullscreen();
    else if (k === 'd') { debug = !debug; $('chkDebug').checked = debug; }
    else if (k === 'o') { mouse = !mouse; $('chkMouse').checked = mouse; }
    else if (k === 'j') saveJournal();
    else if (k === 'p') { S.aim = !S.aim; $('chkAim').checked = S.aim; FLP.saveSettings(); }
    else if (k === 'arrowright') startEffect(index + 1);
    else if (k === 'arrowleft') startEffect(index - 1, -1);
    else if (k === 's') setSurface(S.surface === 'sol' ? 'mur' : 'sol');
  });

  // ---------- boucle ----------
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    // effets `limbs: true` : on ne suit que les mains (au mur) ou les pieds (au sol)
    M.track = current && !mire && FLP.effects[index].limbs ? (S.surface === 'sol' ? 'feet' : 'hands') : null;
    M.update(dt);
    if (mire) drawMire();
    else if (current) {
      current.update(dt, M.track ? M.limbs() : M);
      current.draw(ctx, W, H);
      if (S.aim) drawAim();
      if (debug) drawDebug();
      if (S.rotateMin > 0 && !menuOpen && !settingsOpen) {
        rotateTimer += dt;
        if (rotateTimer > S.rotateMin * 60) startEffect(index + 1);
      }
    }
    if (settingsOpen) drawPreview();
    requestAnimationFrame(frame);
  }

  buildMenu();
  bindSettings();
  resize();
  window.addEventListener('resize', resize);
  // démarrage direct sur un effet : index.html#etang (pratique pour une borne)
  const wanted = FLP.effects.findIndex((e) => e.id === decodeURIComponent(location.hash.slice(1)));
  if (wanted >= 0) {
    // un effet réservé à une surface impose cette surface
    if (!isAvail(FLP.effects[wanted])) setSurface(FLP.effects[wanted].surfaces[0]);
    startEffect(wanted);
    setMenu(false);
  }
  if (/[?&]debug=1/.test(location.search)) {
    debug = true;
    $('chkDebug').checked = true;
  }
  showCamStatus();
  M.start();
  requestAnimationFrame(frame);
})();
