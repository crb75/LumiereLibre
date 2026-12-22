// Moteur de détection : webcam -> grille de mouvement exprimée dans le repère de l'écran projeté.
// Principe : différence de luminosité entre deux images successives, échantillonnée à travers
// une homographie (les 4 coins de la zone projetée repérés dans l'image caméra).
(function () {
  const FLP = window.FLP;
  const S = FLP.settings;

  const GW = 80, GH = 45, N = GW * GH; // grille de détection (repère écran)
  const CW = 160; // image caméra réduite pour l'analyse
  let CH = 90; // sa hauteur suit le format de la caméra (voir start)

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0';

  const cam = document.createElement('canvas');
  cam.width = CW;
  cam.height = CH;
  const cctx = cam.getContext('2d', { willReadFrequently: true });

  const lut = new Int32Array(N); // cellule -> index du pixel caméra
  const camY = new Float32Array(N); // cellule -> hauteur dans l'image caméra (en pixels, 0 = haut)
  const camX = new Float32Array(N); // cellule -> abscisse dans l'image caméra (en pixels)
  const feet = new Uint8Array(N);
  const handMask = new Uint8Array(N);
  let bodyRef = 0; // hauteur (pixels caméra) de la plus grande silhouette vue récemment
  const label = new Uint8Array(N);
  const members = new Int32Array(N);
  const prev = new Float32Array(N);
  const raw = new Uint8Array(N);
  let warm = 5; // images à ignorer après un changement (référence invalide)
  let lastTime = -1;
  let stream = null;
  const ptr = new Uint8Array(N); // cellules touchées au doigt (ou à la souris, si elle est activée) sur cette image

  // Reconnaissance de pose (MediaPipe, fourni dans vendor/mediapipe) : repère poignets et chevilles.
  const POSE_DIR = 'vendor/mediapipe/';
  const MAX_POSES = 4;
  // points du squelette utilisés pour chaque main et chaque pied (gauche, droite)
  const PARTS = {
    hands: [[15, 17, 19], [16, 18, 20]], // poignet, auriculaire, index
    feet: [[27, 29, 31], [28, 30, 32]], // cheville, talon, pointe (la cheville compte peu : voir ANKLE)
  };
  const inv = new Float64Array(9); // homographie inverse : image caméra -> écran
  let invSign = 1; // signe du dénominateur de l'homographie inverse pour un point devant la caméra
  const points = { hands: [], feet: [] }; // positions écran (0..1) des mains et des pieds suivis, à l'instant
  const limbMask = new Uint8Array(N);
  const plantMask = new Uint8Array(N); // pieds posés au sol (voir _plant)
  const planted = []; // pour chaque point de points[track] : est-ce un pied posé ?
  // Mains ou pieds suivis par la reconnaissance de pose, un objet par membre : { id, x, y (écran, 0..1, peut
  // déborder un peu), vx, vy (écrans par seconde), side (0 : gauche de la personne, 1 : droite),
  // who (numéro de la personne à la dernière analyse : le même pour ses deux pieds), planted (pied posé) }.
  // Vide sans la reconnaissance de pose. Pour les jeux qui distinguent la main gauche de la droite.
  const tracked = [];
  const coasting = []; // pour chaque point de points[track] : est-il prolongé (pas vu à la dernière analyse) ?
  // Suivi de chaque main et de chaque pied d'une analyse à la suivante (voir _follow). Positions en cellules.
  // { x, y : position lissée ; dx, dy : dérivée lissée (filtre) ; vx, vy : vitesse ; t : dernier instant vu ;
  //   px, py, pt : dernière position peinte et son instant ; hist, lift, air, planted : pieds posés ;
  //   slow : vu en dernier par le second modèle (joueur coupé par le cadre), plus lent : voir p2Hold }
  const tracks = { hands: [], feet: [] };
  const cands = [], pairs = [];
  const STILL = 8; // vitesse (cellules par seconde) sous laquelle un pied est considéré comme posé
  // hauteur d'un pied au-dessus de l'autre (en longueurs de tronc, soit 10 cm et 6 cm environ pour un
  // adulte) au-delà de laquelle il est tenu pour levé, puis en deçà de laquelle il est de nouveau au sol
  const LIFT_ON = 0.2, LIFT_OFF = 0.12;
  // Poids de la cheville dans la position d'un pied. La cheville est à une dizaine de centimètres du sol :
  // vue de biais, elle se projette au sol plus loin de la caméra que le pied lui-même (jusqu'à une
  // demi-dalle de Saute-dalles). Le talon et la pointe, eux, touchent le sol : ce sont eux qui situent le pied.
  const ANKLE = 0.25;
  const VIS_NEW = 0.6, VIS_KEEP = 0.3; // visibilité pour apparaître, puis pour rester suivi (hystérésis)
  const GATE = 12; // au-delà de 12 cellules d'écart, ce n'est plus la même main
  const HOLD = 0.2; // durée (s) pendant laquelle une main perdue de vue reste suivie
  const SWAP = 40; // une main qui apparaît remplace un suivi perdu de vue à moins de 40 cellules
  const COAST = 0.12; // prolongation à vitesse constante : la vitesse s'éteint en 0,12 s environ
  const RADIUS2 = 4.5; // carré du rayon (cellules) du disque allumé par une main ou un pied
  // filtre « One Euro » : coupure basse au repos (anti-tremblement), relevée avec la vitesse (pas de retard)
  const MIN_CUT = 0.3, BETA = 0.05, D_CUT = 1;
  // vitesse (cellules par seconde) sous laquelle une main est tenue pour immobile : en dessous, ce qui
  // bouge est le tremblement de la mesure, qui ne doit ni relâcher le lissage ni prolonger la position
  const REST = 10;
  // la mesure tremble de moins de NOISE cellules autour de la vraie position : tant qu'elle reste à cette
  // distance de la position lissée, on ne la suit que mollement ; au-delà, le lissage se relâche (PULL)
  const NOISE = 2, PULL = 4;
  const alpha = (cut, dt) => 1 / (1 + 1 / (FLP.TAU * cut * dt));
  // ---- Option « deux moitiés » (réglage S.split, voir _detectSplit) ----
  // Le modèle repère mal une personne petite dans l'image, et encore plus mal la deuxième. Avec cette
  // option, l'image lui est présentée en deux moitiés, gauche et droite, qui se recouvrent largement :
  // chaque joueur y est vu plus grand, et chaque moitié a son propre modèle. x0, w : bande de l'image
  // caméra couverte (0..1), fixée par rebuild() autour de la zone projetée ; ax, aw : la même, arrondie
  // au pixel ; people : personnes vues à la dernière analyse.
  const TILE = 0.7; // largeur d'une moitié, en fraction de la bande utile
  const tiles = [0, 1].map(() => ({ x0: 0, w: 1, ax: 0, aw: 1, canvas: null, ctx: null, people: [] }));
  let tileMid = 0.5; // une personne à gauche de cette abscisse appartient à la moitié gauche, sinon à la droite
  let lander2 = null, makeLander = null, loading2 = false; // second modèle, chargé à la première utilisation

  // Range un squelette trouvé dans une moitié : points ramenés au repère de l'image entière, centre et
  // longueur du tronc, et boîte englobant la personne (elle sert à la masquer dans l'autre moitié et à
  // reconnaître deux squelettes de la même personne).
  function person(raw, ax, aw, aspect) {
    const lm = [];
    let score = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i].visibility === undefined ? 1 : raw[i].visibility, x = ax + raw[i].x * aw, y = raw[i].y;
      lm.push({ x, y, visibility: v });
      score += v;
      // la tête et le tronc toujours ; les bras et les jambes seulement là où on les voit
      if (v < VIS_KEEP && i > 12 && i !== 23 && i !== 24) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const px = (x1 - x0) * 0.08 + 0.01, py = (y1 - y0) * 0.08 + 0.01;
    const size = Math.hypot(((lm[11].x + lm[12].x - lm[23].x - lm[24].x) / 2) * aspect, (lm[11].y + lm[12].y - lm[23].y - lm[24].y) / 2);
    return {
      lm, score, size, x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py,
      cx: (lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4, cy: (lm[11].y + lm[12].y + lm[23].y + lm[24].y) / 4,
    };
  }

  // Hauteur de chaque pied d'une personne au-dessus de son autre pied, en longueurs de tronc (voir _plant).
  // Elle se lit sur le squelette en trois dimensions que donne le modèle (lm.world, en mètres, origine au
  // milieu des hanches) : la hauteur est mesurée le long du tronc, du bas vers le haut, et l'on prend le
  // point le plus bas du pied, talon ou pointe (un pied sur la pointe touche encore le sol).
  // Renvoie 0 pour les deux pieds si la mesure n'est pas fiable (un pied caché, tronc introuvable).
  const lifts = [0, 0];
  function footLift(lm) {
    const W = lm.world;
    lifts[0] = lifts[1] = 0;
    if (!W || W.length < 33) return lifts;
    for (const i of [27, 28]) if (lm[i].visibility !== undefined && lm[i].visibility < 0.5) return lifts;
    const hx = (W[23].x + W[24].x) / 2, hy = (W[23].y + W[24].y) / 2, hz = (W[23].z + W[24].z) / 2;
    const ux = (W[11].x + W[12].x) / 2 - hx, uy = (W[11].y + W[12].y) / 2 - hy, uz = (W[11].z + W[12].z) / 2 - hz;
    const T2 = ux * ux + uy * uy + uz * uz; // carré de la longueur du tronc
    if (!(T2 > 1e-4)) return lifts;
    const up = (i) => ((W[i].x - hx) * ux + (W[i].y - hy) * uy + (W[i].z - hz) * uz) / T2;
    const l = Math.min(up(29), up(31)), r = Math.min(up(30), up(32)), low = Math.min(l, r);
    lifts[0] = l - low;
    lifts[1] = r - low;
    return lifts;
  }

  // Longueur du tronc dans l'image caméra, des épaules aux hanches (en hauteurs d'image) : négative si le
  // squelette est à l'envers.
  const torsoLen = (lm) => (lm[23].y + lm[24].y - lm[11].y - lm[12].y) / 2;

  // ---- Joueurs coupés par le cadre (réglage S.partial, voir _partial et js/pose2.js) ----
  // MediaPipe ne trouve presque jamais un joueur dont les épaules sortent du champ. Un second modèle, plus
  // lent, situe alors ses pieds avec les jambes seules (ou ses mains avec le buste seul). Il ne sert que
  // pour les joueurs que MediaPipe ne situe pas : ses analyses arrivent à leur propre rythme, entre celles
  // de MediaPipe, et leurs suivis (marqués `slow`) restent en vie plus longtemps entre deux observations.
  let p2Asked = -9; // instant de la dernière analyse demandée au second modèle
  let p2Time = -9; // instant de sa dernière réponse
  let p2Hold = 0.5; // durée pendant laquelle un de ses suivis reste en vie sans être revu (suit sa cadence)
  let p2Gap = 0; // plus long écart récent entre deux de ses réponses
  let p2Empty = false; // sa dernière analyse n'a-t-elle vu personne ?
  let p2List = []; // les joueurs qu'il est seul à situer, à sa dernière réponse
  let mpList = []; // squelettes de la dernière analyse de MediaPipe
  let mpSeen = -9; // dernière analyse où MediaPipe a situé une main ou un pied du genre suivi
  // poignets ou chevilles situés par MediaPipe à sa dernière analyse, dans l'image caméra : x, y, rayon (en
  // hauteurs d'image) en deçà duquel un point du second modèle appartient au même joueur
  const mpEnds = [];
  const SLOW_MAX = 0.8; // plafond de p2Hold
  // Les deux modèles se partagent la carte graphique : une analyse du second retarde parfois celle de
  // MediaPipe de plus de HOLD, et ses suivis disparaissaient alors un instant (vu à l'essai). Ils restent
  // donc en vie un peu plus d'une fois et demie le plus long écart récent entre deux analyses.
  let mpGap = 0, mpHold = HOLD;
  const holdOf = (tr) => (tr.slow ? p2Hold : mpHold);
  let sureLast = -1; // dernière mise à jour de `sure`

  const journal = []; // voir _record
  let trackId = 0;
  let landmarker = null, poseNext = 0, poseLast = -1;
  // Fiabilité de la reconnaissance de pose : part des analyses récentes (moyenne glissante sur 0,7 s
  // environ) qui ont situé au moins une main ou un pied du genre suivi. La pose ne commande le jeu que
  // si elle est fiable (voir _limbs) : au-dessus de SURE_ON pour commencer, de SURE_OFF pour continuer.
  let sure = 0, poseOn = false;
  const SURE_ON = 0.6, SURE_OFF = 0.3;
  let limbKind = null;
  let limb = null; // vue "mains ou pieds" renvoyée par limbs()
  const pending = []; // points injectés par le tactile ou la souris

  const M = (FLP.motion = {
    gw: GW,
    gh: GH,
    grid: new Float32Array(N), // 1 = mouvement à l'instant, décroît ensuite vers 0
    hit: new Uint8Array(N), // 1 = mouvement détecté sur cette image précise
    video,
    status: 'idle', // idle | starting | ok | error
    error: '',
    activity: 0,
    onStatus: null,

    async start() {
      this.stop();
      this._setStatus('starting');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.error = 'Caméra inaccessible (ouvrez la page via http://localhost ou https).';
        return this._setStatus('error');
      }
      try {
        // Format de l'image, au choix (réglage camRatio) pour l'accorder à celui de l'écran projeté.
        // La plupart des webcams ont un capteur 16:9 : dans un autre format, l'image est rognée (sur
        // les côtés en 4:3 et en 16:10), par la caméra ou par le navigateur, et voit donc moins large.
        const ratio = { '16:10': 1.6, '4:3': 4 / 3 }[S.camRatio] || 16 / 9;
        const videoC = { width: { ideal: 1280 }, height: { ideal: Math.round(1280 / ratio) }, aspectRatio: { ideal: ratio }, frameRate: { ideal: 30 } };
        if (S.deviceId) videoC.deviceId = { exact: S.deviceId };
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: videoC, audio: false });
        } catch (e) {
          if (!S.deviceId) throw e;
          delete videoC.deviceId; // la caméra mémorisée n'existe plus : on prend celle par défaut
          stream = await navigator.mediaDevices.getUserMedia({ video: videoC, audio: false });
        }
        if (!video.isConnected) document.body.appendChild(video);
        video.srcObject = stream;
        await video.play();
        if (video.videoWidth > 0) {
          CH = FLP.clamp(Math.round((CW * video.videoHeight) / video.videoWidth), 60, 160);
          cam.height = CH;
          this.rebuild();
        }
        warm = 5;
        this._setStatus('ok');
      } catch (e) {
        this.error = e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé.' : 'Caméra indisponible : ' + (e && e.message ? e.message : e);
        this._setStatus('error');
      }
    },

    stop() {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
    },

    async listCameras() {
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        return all.filter((d) => d.kind === 'videoinput');
      } catch (e) {
        return [];
      }
    },

    currentDeviceId() {
      const t = stream && stream.getVideoTracks()[0];
      return t && t.getSettings ? t.getSettings().deviceId || '' : '';
    },

    _setStatus(s) {
      this.status = s;
      if (this.onStatus) this.onStatus(s);
    },

    // Recalcule la table cellule -> pixel caméra à partir des 4 coins calibrés.
    rebuild() {
      const q = S.quad;
      const x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1];
      const x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
      const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
      const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
      const den = dx1 * dy2 - dx2 * dy1;
      let g = 0, h = 0;
      if (Math.abs(den) > 1e-9) {
        g = (sx * dy2 - dx2 * sy) / den;
        h = (dx1 * sy - sx * dy1) / den;
      }
      const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0;
      const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          let u = (x + 0.5) / GW, v = (y + 0.5) / GH;
          if (S.flipH) u = 1 - u;
          if (S.flipV) v = 1 - v;
          const w = g * u + h * v + 1 || 1e-6;
          const cx = FLP.clamp(Math.round(((a * u + b * v + c) / w) * CW), 0, CW - 2);
          const cy = FLP.clamp(Math.round(((d * u + e * v + f) / w) * CH), 0, CH - 2);
          lut[y * GW + x] = (cy * CW + cx) * 4;
          camY[y * GW + x] = ((d * u + e * v + f) / w) * CH;
          camX[y * GW + x] = ((a * u + b * v + c) / w) * CW;
        }
      }
      // matrice adjointe de l'homographie : suffit pour revenir de la caméra vers l'écran
      inv.set([e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]);
      invSign = inv[0] * a + inv[1] * d + inv[2] * g < 0 ? -1 : 1; // signe du déterminant
      tracks.hands.length = tracks.feet.length = 0;
      // option « deux moitiés » : bande de l'image caméra présentée au modèle, soit la zone projetée
      // élargie de 30 % de chaque côté pour garder en entier un joueur qui se tient au bord
      let lo = Math.min(x0, x1, x2, x3), hi = Math.max(x0, x1, x2, x3);
      const pad = (hi - lo) * 0.3;
      lo = FLP.clamp(lo - pad, 0, 1);
      hi = FLP.clamp(hi + pad, 0, 1);
      if (hi - lo < 0.2) (lo = 0), (hi = 1);
      tiles[0].w = tiles[1].w = (hi - lo) * TILE;
      tiles[0].x0 = lo;
      tiles[1].x0 = hi - tiles[1].w;
      tileMid = (lo + hi) / 2;
      warm = 5;
    },

    // Injecte un point de "mouvement" (tactile, souris activée) en coordonnées normalisées 0..1.
    pointer(nx, ny) {
      pending.push(nx, ny);
    },

    update(dt) {
      const g = this.grid, hit = this.hit;
      this.feetFresh = false;
      this.handsFresh = false;
      hit.fill(0);
      ptr.fill(0);
      let newFrame = false;
      const dec = dt / Math.max(0.05, S.persist);
      for (let i = 0; i < N; i++) g[i] = g[i] > dec ? g[i] - dec : 0;

      if (stream && video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        newFrame = true;
        cctx.drawImage(video, 0, 0, CW, CH);
        const d = cctx.getImageData(0, 0, CW, CH).data;
        const thr = S.threshold;
        const row = CW * 4;
        let n = 0;
        for (let i = 0; i < N; i++) {
          const p = lut[i];
          // moyenne 2x2 pour atténuer le bruit du capteur
          const l =
            ((d[p] + d[p + 4] + d[p + row] + d[p + row + 4]) * 77 +
              (d[p + 1] + d[p + 5] + d[p + row + 1] + d[p + row + 5]) * 150 +
              (d[p + 2] + d[p + 6] + d[p + row + 2] + d[p + row + 6]) * 29) / 1024;
          const on = Math.abs(l - prev[i]) > thr ? 1 : 0;
          raw[i] = on;
          n += on;
          prev[i] = l;
        }
        this.activity = n / N;
        if (warm > 0) {
          warm--;
        } else if (n < N * 0.5) {
          // plus de la moitié de l'image qui change = variation d'éclairage globale, pas un joueur
          for (let y = 0; y < GH; y++) {
            for (let x = 0; x < GW; x++) {
              const i = y * GW + x;
              if (!raw[i]) continue;
              // on exige au moins 2 voisines actives pour éliminer les pixels isolés
              let c = 0;
              for (let yy = y > 0 ? y - 1 : y; yy <= y + 1 && yy < GH; yy++) {
                for (let xx = x > 0 ? x - 1 : x; xx <= x + 1 && xx < GW; xx++) c += raw[yy * GW + xx];
              }
              if (c >= 3) {
                hit[i] = 1;
                g[i] = 1;
              }
            }
          }
        }
      }

      for (let k = 0; k < pending.length; k += 2) {
        const px = Math.floor(pending[k] * GW), py = Math.floor(pending[k + 1] * GH);
        for (let yy = py - 1; yy <= py + 1; yy++) {
          for (let xx = px - 1; xx <= px + 1; xx++) {
            if (xx < 0 || yy < 0 || xx >= GW || yy >= GH) continue;
            hit[yy * GW + xx] = 1;
            g[yy * GW + xx] = 1;
            ptr[yy * GW + xx] = 1;
          }
        }
      }
      pending.length = 0;
      if (this.track) this._limbs(dt, newFrame);
    },

    // Isole les pieds : renvoie une grille où seules les cellules "au sol" valent 1.
    // Une caméra placée de biais voit tout le corps d'un joueur s'étaler sur le sol. On regroupe
    // donc les cellules actives en silhouettes, et on ne garde de chacune que sa partie la plus
    // basse dans l'image caméra : c'est là que le corps touche le sol (caméra tenue à l'endroit).
    computeFeet(minV = 0.5) {
      const g = this.grid;
      feet.fill(0);
      label.fill(0);
      for (let start = 0; start < N; start++) {
        if (label[start] || g[start] < minV) continue;
        let count = 0, head = 0, lo = camY[start], hi = lo;
        members[count++] = start;
        label[start] = 1;
        while (head < count) {
          const i = members[head++], x = i % GW, y = (i - x) / GW;
          if (camY[i] < lo) lo = camY[i];
          if (camY[i] > hi) hi = camY[i];
          // voisinage élargi (±2) : une silhouette morcelée reste un seul groupe
          for (let yy = Math.max(0, y - 2); yy <= y + 2 && yy < GH; yy++) {
            for (let xx = Math.max(0, x - 2); xx <= x + 2 && xx < GW; xx++) {
              const j = yy * GW + xx;
              if (!label[j] && g[j] >= minV) {
                label[j] = 1;
                members[count++] = j;
              }
            }
          }
        }
        if (count < 4) continue; // bruit isolé
        const band = Math.max(4, (hi - lo) * 0.25);
        for (let k = 0; k < count; k++) if (camY[members[k]] >= hi - band) feet[members[k]] = 1;
      }
      this.feetFresh = true;
      return feet;
    },
    feet,
    feetFresh: false,

    // Isole les mains : renvoie une grille où seules les cellules "main ou bras" valent 1.
    // La détection ne voit que ce qui bouge. On regroupe les cellules actives en silhouettes,
    // repérées dans l'image caméra (caméra tenue à l'endroit) :
    //  - une petite silhouette est un membre qui bouge seul, le reste du corps étant immobile :
    //    on la garde entière (c'est le cas d'un joueur planté qui tend le bras) ;
    //  - une grande silhouette est un corps entier en mouvement : on n'en garde que ce qui
    //    dépasse nettement sur les côtés, au-dessus des jambes, c'est-à-dire un bras tendu.
    // "Grande" s'entend par rapport à la plus grande silhouette vue récemment (bodyRef).
    computeHands(minV = 0.4) {
      const g = this.grid;
      handMask.fill(0);
      label.fill(0);
      bodyRef *= 0.9995;
      for (let start = 0; start < N; start++) {
        if (label[start] || g[start] < minV) continue;
        let count = 0, head = 0, lo = camY[start], hi = lo;
        members[count++] = start;
        label[start] = 1;
        while (head < count) {
          const i = members[head++], x = i % GW, y = (i - x) / GW;
          if (camY[i] < lo) lo = camY[i];
          if (camY[i] > hi) hi = camY[i];
          for (let yy = Math.max(0, y - 2); yy <= y + 2 && yy < GH; yy++) {
            for (let xx = Math.max(0, x - 2); xx <= x + 2 && xx < GW; xx++) {
              const j = yy * GW + xx;
              if (!label[j] && g[j] >= minV) {
                label[j] = 1;
                members[count++] = j;
              }
            }
          }
        }
        if (count < 4) continue; // bruit isolé
        const H = hi - lo;
        // un quart de l'image qui bouge d'un bloc : c'est la projection, pas un joueur
        if (count < N * 0.25 && H > bodyRef) bodyRef = H;
        if (H < Math.max(CH * 0.2, bodyRef * 0.6)) {
          for (let k = 0; k < count; k++) handMask[members[k]] = 1;
          continue;
        }
        // axe du corps : abscisse moyenne de la moitié basse (jambes et bassin), qu'un bras tendu ne décale pas
        let sx = 0, n = 0;
        for (let k = 0; k < count; k++) {
          if (camY[members[k]] >= lo + H * 0.5) {
            sx += camX[members[k]];
            n++;
          }
        }
        const axis = sx / n, reach = H * 0.22, legs = hi - H * 0.35;
        for (let k = 0; k < count; k++) {
          const i = members[k];
          if (camY[i] < legs && Math.abs(camX[i] - axis) > reach) handMask[i] = 1;
        }
      }
      this.handsFresh = true;
      return handMask;
    },
    handMask,
    handsFresh: false,

    // ---------- mains et pieds ----------
    // Les effets déclarés avec `limbs: true` ne reçoivent que les mains (projection au mur) ou les
    // pieds (projection au sol), à travers une vue qui a la même interface que la détection
    // complète (sample, forEachHit, gradient, grid, hit, computeFeet).
    //  - Avec la reconnaissance de pose, chaque main ou pied visible "allume" un petit disque à
    //    l'endroit de l'écran où la caméra le voit, qu'il bouge ou non.
    //  - Sans elle (désactivée, en cours de chargement, indisponible, ou si elle ne situe pas assez
    //    souvent une main ou un pied : voir SURE_ON), on se rabat sur le tri
    //    des silhouettes en mouvement : computeHands ou computeFeet.
    track: null, // 'hands' | 'feet' | null : fixé par l'application avant update()
    limbMask,
    limbPose: false, // la vue courante vient-elle de la reconnaissance de pose ?
    points,
    planted,
    coasting,
    tracked,
    journal,
    tiles,
    split: false, // la dernière analyse a-t-elle été faite en deux moitiés ?
    skeletons: [], // squelettes de la dernière analyse (33 points chacun, repère de l'image caméra, 0..1)
    poseMs: 0, // durée de la dernière analyse (ms)
    poseHz: 0, // cadence des analyses (par seconde, lissée)
    poseStatus: 'off', // off | loading | ok | error
    poseCount: 0, // personnes vues par le modèle à la dernière analyse
    torso: 0, // longueur du tronc d'un joueur dans l'image caméra (en hauteurs d'image, lissée ; 0 : pas encore vu)
    poseSure: 0, // part des analyses récentes qui ont situé une main ou un pied (0..1)
    poseError: '',

    async loadPose() {
      if (this.poseStatus !== 'off') return;
      this.poseStatus = 'loading';
      if (this.onStatus) this.onStatus(this.status);
      try {
        await new Promise((ok, ko) => {
          const el = document.createElement('script');
          el.src = POSE_DIR + 'vision_bundle.js';
          el.onload = ok;
          el.onerror = () => ko(new Error('fichiers introuvables dans ' + POSE_DIR));
          document.head.appendChild(el);
        });
        const V = window.Vision;
        const files = await V.FilesetResolver.forVisionTasks(POSE_DIR + 'wasm');
        const make = (delegate) =>
          V.PoseLandmarker.createFromOptions(files, {
            baseOptions: { modelAssetPath: POSE_DIR + 'pose_landmarker_full.task', delegate },
            runningMode: 'VIDEO',
            numPoses: MAX_POSES,
            minPoseDetectionConfidence: 0.4,
            // Seuils bas pour continuer à suivre, d'une analyse à la suivante, un joueur déjà trouvé dont la
            // tête sort du champ : à 0,4 il était perdu aussitôt, et il faut la tête pour le retrouver.
            minPosePresenceConfidence: 0.3,
            minTrackingConfidence: 0.3,
          });
        try {
          landmarker = await make('GPU');
          makeLander = () => make('GPU');
        } catch (e) {
          landmarker = await make('CPU'); // pas d'accélération graphique : plus lent, mais ça marche
          makeLander = () => make('CPU');
        }
        this.poseStatus = 'ok';
      } catch (e) {
        this.poseError = e && e.message ? e.message : String(e);
        this.poseStatus = 'error';
        console.warn('Reconnaissance de pose indisponible :', e);
      }
      if (this.onStatus) this.onStatus(this.status);
    },

    // Analyse l'image caméra courante et met à jour le suivi des mains et des pieds.
    _detect() {
      const t0 = performance.now(), now = t0 / 1000;
      const split = !!(S.split && lander2 && video.videoWidth && video.videoHeight);
      let list;
      try {
        if (split) list = this._detectSplit();
        else {
          const res = landmarker.detectForVideo(video, t0), world = res.worldLandmarks || [];
          list = res.landmarks || [];
          for (let i = 0; i < list.length; i++) list[i].world = world[i]; // squelette en trois dimensions
        }
      } catch (e) {
        landmarker = null;
        this.poseError = e && e.message ? e.message : String(e);
        this.poseStatus = 'error';
        if (this.onStatus) this.onStatus(this.status);
        return;
      }
      this.split = split;
      const extra = now - p2Time < p2Hold ? p2List.length : 0; // joueurs que seul le second modèle situe
      for (const kind in PARTS) {
        this._cands(list, kind, 0);
        if (kind === this.track) {
          mpEnds.length = 0;
          for (const c of cands) mpEnds.push(c.cx, c.cy, c.r);
          if (cands.length) mpSeen = now;
        }
        this._follow(tracks[kind], now, kind === 'feet', 2 * (list.length + (kind === this.track ? extra : 0)));
        if (kind === this.track) this._record(list, tracks[kind], now, 0);
      }
      // Longueur du tronc des joueurs bien vus, lissée : elle donne la taille d'un joueur dans l'image, pour
      // l'aide au cadrage des réglages.
      for (const lm of list) {
        const t = torsoLen(lm);
        if (t < 0.05 || Math.min(lm[11].visibility, lm[12].visibility, lm[23].visibility, lm[24].visibility) < 0.5) continue;
        this.torso = this.torso ? this.torso + 0.1 * (t - this.torso) : t;
      }
      mpList = list;
      this._publish(now);
      if (this.track) {
        let seen = 0;
        for (const tr of tracks[this.track]) if (tr.t === now) seen = 1;
        // Tant que le second modèle répond, une analyse de MediaPipe qui ne situe personne ne dit rien de
        // la fiabilité du suivi : c'est le cas normal d'un joueur coupé par le cadre, que l'autre modèle suit.
        const second = S.partial && FLP.pose2 && FLP.pose2.status === 'ok' && now - p2Time < 1.5;
        if (seen || !second) this._sure(seen, now);
      }
      const end = performance.now();
      this.poseMs = end - t0;
      if (poseLast >= 0 && now > poseLast) this.poseHz += (1 / (now - poseLast) - this.poseHz) * (this.poseHz ? 0.1 : 1);
      mpGap = poseLast >= 0 ? Math.max(Math.min(1, now - poseLast), mpGap * 0.95) : 0;
      mpHold = S.partial ? FLP.clamp(1.6 * mpGap, HOLD, 0.5) : HOLD;
      poseLast = now;
      // on laisse souffler l'affichage : pas plus d'une analyse sur deux tiers du temps
      poseNext = t0 + Math.max(30, (end - t0) * 1.5);
      // Quand c'est le second modèle qui suit les joueurs (coupés par le cadre) et que MediaPipe ne situe
      // plus personne depuis une seconde, ses analyses figent l'affichage pour rien : il ne repasse alors
      // que deux fois par seconde, pour reprendre la main dès qu'un joueur est de nouveau vu en entier.
      if (S.partial && now - mpSeen > 1 && now - p2Time < 1 && p2List.length) poseNext = Math.max(poseNext, t0 + 500);
    },

    // Positions des mains (ou des pieds) des squelettes `list`, dans le repère de l'écran : remplit cands.
    // `base` décale le numéro des personnes, pour que celles du second modèle ne se confondent pas avec
    // celles de MediaPipe.
    _cands(list, kind, base) {
      cands.length = 0;
      const aspect = video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
      let who = base - 1; // numéro de la personne dans cette analyse : il réunit ses deux pieds (ou ses deux mains)
      for (const lm of list) {
        who++;
        // Au sol, un joueur est debout : un squelette aux épaules plus basses que les hanches est une
        // erreur du modèle (un enregistrement réel en montrait sur les joueurs coupés par le bord du champ).
        // Le second modèle, lui, sert justement quand le tronc n'est pas visible : on vérifie alors, jambe
        // par jambe, que la cheville est sous le genou.
        if (kind === 'feet' && !lm.partial && torsoLen(lm) <= 0) continue;
        const lift = kind === 'feet' && !lm.partial ? footLift(lm) : lifts;
        if (lm.partial) lifts[0] = lifts[1] = 0; // ce modèle ne donne pas la hauteur des pieds
        // taille du joueur dans l'image, pour reconnaître le même joueur d'un modèle à l'autre (voir _partial)
        const r = 0.35 * Math.max(0.08, Math.abs(torsoLen(lm)) || 0);
        for (let side = 0; side < 2; side++) {
          const ids = PARTS[kind][side]; // 0 : membre gauche de la personne, 1 : membre droit
          if (kind === 'feet' && lm.partial) {
            const knee = lm[25 + side], ankle = lm[27 + side];
            if (knee.visibility >= VIS_KEEP && ankle.y <= knee.y) continue;
          }
          // moyenne des points de la main (ou du pied), pondérée par leur visibilité : un point qui
          // devient visible ou cesse de l'être ne fait pas sauter la position
          let x = 0, y = 0, n = 0, s = 0;
          for (const id of ids) {
            const p = lm[id];
            if (!p) continue;
            const vis = p.visibility === undefined ? 1 : p.visibility;
            if (vis < VIS_KEEP) continue;
            const wt = kind === 'feet' && id < 29 ? vis * ANKLE : vis;
            x += p.x * wt;
            y += p.y * wt;
            n += wt;
            if (vis > s) s = vis;
          }
          if (!n) continue;
          x /= n;
          y /= n;
          const w = (inv[6] * x + inv[7] * y + inv[8]) * invSign;
          if (w < 1e-9) continue; // au-delà de la ligne de fuite de la surface
          let u = (inv[0] * x + inv[1] * y + inv[2]) * invSign / w, v = (inv[3] * x + inv[4] * y + inv[5]) * invSign / w;
          if (S.flipH) u = 1 - u;
          if (S.flipV) v = 1 - v;
          // on suit aussi ce qui est un peu hors de l'image projetée : la main qui y entre a déjà sa vitesse
          if (u > -0.5 && u < 1.5 && v > -0.5 && v < 1.5)
            // cx, cy : la cheville ou le poignet lui-même, que les deux modèles donnent (le talon et la pointe, non)
            cands.push({ x: u * GW, y: v * GH, s, side, who, lift: kind === 'feet' ? lift[side] : 0, slow: !!lm.partial, cx: lm[ids[0]].x * aspect, cy: lm[ids[0]].y, r });
        }
      }
    },

    // Fiabilité du suivi : moyenne glissante (0,7 s environ) des analyses qui ont situé une main ou un pied.
    _sure(seen, now) {
      const gap = sureLast >= 0 ? Math.min(0.3, now - sureLast) : 0.15;
      sure += (1 - Math.exp(-gap / 0.7)) * (seen - sure);
      sureLast = now;
      this.poseSure = sure;
    },

    // Squelettes montrés dans l'aperçu des réglages : ceux de MediaPipe, et les joueurs que seul le second
    // modèle situe, tant que sa réponse est récente.
    _publish(now) {
      const more = now - p2Time < p2Hold ? p2List : [];
      this.skeletons = more.length ? mpList.concat(more) : mpList;
      this.poseCount = this.skeletons.length;
    },

    // Joueurs coupés par le cadre : fait tourner le second modèle (voir js/pose2.js) à côté de MediaPipe.
    //  - Si MediaPipe situe déjà des mains ou des pieds, le second modèle ne passe qu'une fois par
    //    seconde, pour un éventuel autre joueur coupé par le cadre : chacune de ses analyses retarde un
    //    peu celles de MediaPipe. Il passe aussi au ralenti tant qu'il ne voit personne. Sinon, il
    //    enchaîne les analyses.
    //  - Son analyse ne bloque pas l'affichage (sur carte graphique) : la réponse arrive plus tard, et
    //    elle est traitée à ce moment-là (voir _second).
    _partial(newFrame) {
      const P2 = FLP.pose2;
      if (!P2) return;
      if (P2.status === 'off') {
        P2.load().then(() => this.onStatus && this.onStatus(this.status));
        return;
      }
      if (P2.status !== 'ok' || P2.busy || !newFrame || !this.track) return;
      const now = performance.now() / 1000, kind = this.track;
      // jamais plus de huit analyses par seconde : au-delà, la carte graphique manque à l'affichage
      const wait = now - mpSeen < 0.3 ? 1 : p2Empty ? 0.3 : 0.12;
      if (now - p2Asked < wait) return;
      p2Asked = now;
      P2.analyse(video).then((list) => {
        if (list && kind === this.track && S.partial) this._second(list, kind);
      });
    },

    // Traite une réponse du second modèle : écarte les joueurs que MediaPipe situe déjà, et suit les autres.
    _second(list, kind) {
      const now = performance.now() / 1000;
      this._cands(list, kind, 100);
      // Un joueur situé par les deux modèles est laissé à MediaPipe, plus rapide et plus précis : on le
      // reconnaît à un poignet (ou une cheville) placé au même endroit de l'image par les deux.
      const same = new Set();
      if (now - mpSeen < 0.3) {
        for (const c of cands)
          for (let k = 0; k < mpEnds.length; k += 3)
            if (Math.hypot(c.cx - mpEnds[k], c.cy - mpEnds[k + 1]) < Math.max(c.r, mpEnds[k + 2])) same.add(c.who);
      }
      for (let i = cands.length - 1; i >= 0; i--) if (same.has(cands[i].who)) cands.splice(i, 1);
      const whos = new Set();
      for (const c of cands) whos.add(c.who);
      // ses suivis doivent tenir jusqu'à sa réponse suivante, même si elle tarde : un peu moins de deux
      // fois le plus long écart récent entre deux réponses
      p2Gap = now - p2Time < 1 ? Math.max(now - p2Time, p2Gap * 0.9) : 0;
      if (p2Gap) p2Hold = FLP.clamp(1.8 * p2Gap, 0.3, SLOW_MAX);
      p2Time = now;
      p2Empty = list.length === 0;
      p2List = list.filter((lm, i) => whos.has(100 + i));
      const trs = tracks[kind];
      this._follow(trs, now, kind === 'feet', 2 * (p2List.length + (now - poseLast < 0.3 ? mpList.length : 0)));
      this._publish(now);
      let seen = 0;
      for (const tr of trs) if (tr.t === now) seen = 1;
      // quand MediaPipe situe lui-même les joueurs, c'est lui qui dit si le suivi est fiable
      if (seen || now - mpSeen > 0.3) this._sure(seen, now);
      this._record(list, trs, now, 1);
    },

    // Charge le second modèle de l'option « deux moitiés ». Tant qu'il n'est pas prêt, l'image entière
    // continue d'être analysée par le premier.
    async _loadSplit() {
      loading2 = true;
      try {
        lander2 = await makeLander();
      } catch (e) {
        console.warn('Second modèle de pose indisponible :', e);
        S.split = false; // on n'insiste pas
      }
      loading2 = false;
    },

    // Option « deux moitiés » : analyse chaque moitié de l'image avec son modèle et renvoie les
    // squelettes trouvés, dans le repère de l'image entière.
    _detectSplit() {
      const vw = video.videoWidth, vh = video.videoHeight, aspect = vw / vh;
      for (let i = 0; i < 2; i++) {
        const T = tiles[i], sw = FLP.clamp(Math.round(T.w * vw), 2, vw), sx = FLP.clamp(Math.round(T.x0 * vw), 0, vw - sw);
        const k = Math.min(1, 960 / sw), cw = Math.round(sw * k), ch = Math.round(vh * k);
        if (!T.canvas) {
          T.canvas = document.createElement('canvas');
          T.ctx = T.canvas.getContext('2d');
        }
        if (T.canvas.width !== cw || T.canvas.height !== ch) {
          T.canvas.width = cw;
          T.canvas.height = ch;
        }
        T.ax = sx / vw;
        T.aw = sw / vw;
        T.ctx.drawImage(video, sx, 0, sw, vh, 0, 0, cw, ch);
        // Une personne visible dans les deux moitiés serait analysée deux fois, pour rien. On masque
        // donc (rectangle noir) celles que l'autre moitié voit déjà et qui lui appartiennent.
        T.ctx.fillStyle = '#000';
        for (const q of tiles[1 - i].people) {
          if ((q.cx < tileMid ? 0 : 1) === i) continue;
          T.ctx.fillRect(((q.x0 - T.ax) / T.aw) * cw, q.y0 * ch, ((q.x1 - q.x0) / T.aw) * cw, (q.y1 - q.y0) * ch);
        }
        const res = (i ? lander2 : landmarker).detectForVideo(T.canvas, performance.now());
        T.people.length = 0;
        const all = res.landmarks || [], world = res.worldLandmarks || [];
        for (let j = 0; j < all.length; j++) {
          if (all[j].length < 33) continue;
          const q = person(all[j], T.ax, T.aw, aspect);
          q.lm.world = world[j]; // squelette en trois dimensions
          T.people.push(q);
        }
      }
      // Une personne vue par les deux moitiés (pas encore masquée) n'est gardée qu'une fois, la mieux
      // vue : deux squelettes dont les troncs se superposent, ou dont l'un est presque entièrement
      // dans la boîte de l'autre, sont la même personne.
      const keep = [];
      for (const T of tiles) {
        for (const q of T.people) {
          let dup = -1;
          for (let j = 0; j < keep.length; j++) {
            const o = keep[j];
            const ix = Math.min(o.x1, q.x1) - Math.max(o.x0, q.x0), iy = Math.min(o.y1, q.y1) - Math.max(o.y0, q.y0);
            const small = Math.min((o.x1 - o.x0) * (o.y1 - o.y0), (q.x1 - q.x0) * (q.y1 - q.y0));
            const inside = ix > 0 && iy > 0 && ix * iy > 0.6 * small;
            if (inside || Math.hypot((o.cx - q.cx) * aspect, o.cy - q.cy) < 0.5 * Math.max(o.size, q.size, 0.05)) dup = j;
          }
          if (dup < 0) keep.push(q);
          else if (q.score > keep[dup].score) keep[dup] = q;
        }
      }
      return keep.map((q) => q.lm);
    },

    // Journal des dernières analyses, pour comprendre après coup un défaut de suivi (voir M.journal).
    // Par analyse : les squelettes vus (centre du tronc, poignets ou chevilles avec leur visibilité, dans
    // l'image caméra), les positions retenues (cellules, visibilité) et les suivis (identifiant, position,
    // vitesse, temps écoulé depuis qu'il a été vu : 0 = vu à cette analyse, hauteur du pied, pied posé ou non).
    // `second` : l'analyse vient-elle du second modèle (joueurs coupés par le cadre) ? Ses lignes portent
    // `y: 1`, sa durée d'analyse, et tous les squelettes qu'il a vus, y compris ceux laissés à MediaPipe.
    _record(list, trs, now, second) {
      const r = (v) => Math.round(v * 1000) / 1000;
      const ends = this.track === 'feet' ? [27, 28] : [15, 16];
      journal.push({
        t: r(now),
        y: second ? 1 : 0,
        ms: Math.round(second ? FLP.pose2.ms : performance.now() - now * 1000),
        split: this.split && !second ? tiles.map((T) => [r(T.ax), r(T.aw), T.people.length]) : 0,
        // ce qui commandait le jeu à cet instant : la pose (1) ou le mouvement seul (0), la fiabilité de la
        // pose (voir SURE_ON) et le nombre de cellules tenues pour des mains ou des pieds
        pose: this.limbPose ? 1 : 0,
        sure: r(sure),
        cells: limbMask.reduce((n, v) => n + v, 0),
        people: list.map((lm) => ({
          // longueur du tronc (en largeurs d'image pour x, hauteurs pour y) et visibilité moyenne des 33 points
          size: [r((lm[11].x + lm[12].x - lm[23].x - lm[24].x) / 2), r((lm[11].y + lm[12].y - lm[23].y - lm[24].y) / 2)],
          vis: r(lm.reduce((s, p) => s + (p.visibility === undefined ? 1 : p.visibility), 0) / lm.length),
          torso: [r((lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4), r((lm[11].y + lm[12].y + lm[23].y + lm[24].y) / 4)],
          ends: ends.map((i) => [r(lm[i].x), r(lm[i].y), r(lm[i].visibility === undefined ? 1 : lm[i].visibility)]),
        })),
        found: cands.map((c) => [r(c.x), r(c.y), r(c.s)]),
        tracks: trs.map((tr) => [tr.id, r(tr.x), r(tr.y), r(tr.vx), r(tr.vy), r(now - tr.t), r(tr.lift), tr.planted ? 1 : 0]),
      });
      if (journal.length > 600) journal.shift();
    },

    // Position d'un suivi `age` secondes après sa dernière observation : il continue sur sa lancée,
    // de moins en moins vite. Un pied posé ne bouge pas.
    _ahead(tr, age) {
      const go = FLP.clamp(Math.hypot(tr.vx, tr.vy) / REST - 1, 0, 1); // pas de lancée pour une main immobile
      return tr.planted ? 0 : go * COAST * (1 - Math.exp(-Math.max(0, age) / COAST));
    },

    // Rattache les positions trouvées par l'analyse (cands) aux mains ou pieds déjà suivis (list).
    //  - Chaque position va au suivi le plus proche (de sa position prévue ou de sa dernière position).
    //  - Hystérésis : il faut être bien visible pour créer un suivi, beaucoup moins pour le prolonger.
    //  - La position est lissée par un filtre « One Euro » : fort au repos, léger en mouvement rapide.
    //  - Un suivi sans position reste en vie HOLD secondes (voir _limbs), le temps d'être retrouvé.
    //  - Un suivi perdu de vue ne doit pas faire une main en trop : il cède sa place à la main qui
    //    apparaît près de lui, et il n'y a jamais plus de `cap` suivis (deux par personne en vue).
    //    Un enregistrement réel (touche J) montrait sans cela autant de points fantômes que de mains.
    _follow(list, now, isFeet, cap) {
      pairs.length = 0;
      for (let i = 0; i < list.length; i++) {
        const tr = list[i], k = this._ahead(tr, now - tr.t);
        const ex = tr.x + tr.vx * k, ey = tr.y + tr.vy * k;
        for (let j = 0; j < cands.length; j++) {
          const c = cands[j];
          const d = Math.min(Math.hypot(c.x - ex, c.y - ey), Math.hypot(c.x - tr.x, c.y - tr.y));
          if (d < GATE) pairs.push([d, i, j]);
        }
      }
      pairs.sort((p, q) => p[0] - q[0]);
      for (const [, i, j] of pairs) {
        const tr = list[i], c = cands[j];
        if (tr.t === now || c.used) continue;
        c.used = true;
        const dt = Math.max(1e-3, now - tr.t), ox = tr.x, oy = tr.y;
        const ad = alpha(D_CUT, dt);
        tr.dx += ad * ((c.x - ox) / dt - tr.dx);
        tr.dy += ad * ((c.y - oy) / dt - tr.dy);
        const gap = Math.hypot(c.x - ox, c.y - oy);
        const a = alpha(MIN_CUT + BETA * Math.max(0, Math.hypot(tr.dx, tr.dy) - REST) + PULL * Math.max(0, gap - NOISE), dt);
        tr.x += a * (c.x - ox);
        tr.y += a * (c.y - oy);
        tr.vx += 0.6 * ((tr.x - ox) / dt - tr.vx);
        tr.vy += 0.6 * ((tr.y - oy) / dt - tr.vy);
        tr.lift += 0.5 * (c.lift - tr.lift);
        tr.who = c.who;
        tr.slow = c.slow;
        tr.sd += 0.3 * (c.side - tr.sd); // côté lissé : une erreur passagère du modèle ne l'inverse pas
        tr.t = now;
      }
      for (let i = list.length - 1; i >= 0; i--) if (now - list[i].t > holdOf(list[i])) list.splice(i, 1);
      for (const c of cands) {
        if (c.used || c.s < VIS_NEW) continue;
        // une main ne peut pas être à deux endroits : la nouvelle remplace le suivi perdu le plus proche
        let lost = -1, ld = SWAP;
        for (let i = 0; i < list.length; i++) {
          if (list[i].t >= now) continue; // vu à cette analyse
          const d = Math.hypot(list[i].x - c.x, list[i].y - c.y);
          if (d < ld) {
            ld = d;
            lost = i;
          }
        }
        if (lost >= 0) list.splice(lost, 1);
        list.push({ x: c.x, y: c.y, dx: 0, dy: 0, vx: 0, vy: 0, t: now, px: 0, py: 0, pt: -1, hist: [], lift: c.lift, air: false, planted: false, id: ++trackId, sd: c.side, who: c.who, slow: c.slow });
      }
      // au-delà du plafond, on retire d'abord les suivis qui ne sont plus vus depuis le plus longtemps
      if (cap > 0 && list.length > cap) {
        list.sort((p, q) => q.t - p.t);
        list.length = cap;
      }
      if (isFeet) for (const tr of list) if (tr.t === now) this._plant(tr, now);
    },

    // Distingue les pieds posés des pieds en l'air. La caméra ne voit pas la hauteur : un pied qui
    // enjambe un obstacle passe "au-dessus" de lui dans l'image comme s'il marchait dessus. Deux indices :
    //  - un pied en l'air se déplace vite, alors qu'un pied d'appui ne bouge pas : il faut avoir très
    //    peu bougé depuis 0,12 s au moins ;
    //  - un pied levé est plus haut que l'autre sur le squelette en trois dimensions (voir footLift) :
    //    même lent ou immobile, un pied tenu en l'air ne touche pas le sol. Le seuil est plus bas pour
    //    redescendre que pour monter, afin que la mesure n'hésite pas entre les deux.
    // Dans un saut à pieds joints, les deux pieds sont à la même hauteur : seul le premier indice joue.
    _plant(tr, now) {
      const hist = tr.hist;
      hist.push(tr.x, tr.y, now);
      while (hist.length > 3 && now - hist[5] >= 0.12) hist.splice(0, 3); // garde un seul point vieux de 0,12 s ou plus
      const age = now - hist[2];
      tr.air = tr.lift > (tr.air ? LIFT_OFF : LIFT_ON);
      tr.planted = !tr.air && age >= 0.12 && Math.hypot(tr.x - hist[0], tr.y - hist[1]) / age < STILL;
    },

    // Allume les cellules à moins d'un rayon du segment (x0, y0)-(x1, y1), en cellules : le trajet
    // d'une main entre deux images, pour qu'un geste rapide ne saute pas par-dessus une cible.
    _paint(x0, y0, x1, y1, plant) {
      const lg = limb.grid, lh = limb.hit, r = 2.2;
      const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
      const ya = Math.max(0, Math.floor(Math.min(y0, y1) - r)), yb = Math.min(GH - 1, Math.ceil(Math.max(y0, y1) + r));
      const xa = Math.max(0, Math.floor(Math.min(x0, x1) - r)), xb = Math.min(GW - 1, Math.ceil(Math.max(x0, x1) + r));
      for (let y = ya; y <= yb; y++) {
        for (let x = xa; x <= xb; x++) {
          const qx = x + 0.5 - x0, qy = y + 0.5 - y0;
          const t = l2 > 0 ? FLP.clamp((qx * dx + qy * dy) / l2, 0, 1) : 0;
          if ((qx - t * dx) ** 2 + (qy - t * dy) ** 2 > RADIUS2) continue;
          lg[y * GW + x] = 1;
          lh[y * GW + x] = 1;
          if (plant) plantMask[y * GW + x] = 1;
        }
      }
    },

    _limbs(dt, newFrame) {
      const kind = this.track, g = this.grid, hit = this.hit;
      if (!limb) {
        limb = Object.create(this);
        limb.grid = new Float32Array(N);
        limb.hit = new Uint8Array(N);
        // La vue ne contient déjà que des pieds (ou des mains). Avec la reconnaissance de pose,
        // computeFeet() ne garde en plus que les pieds posés : ce sont eux qui "touchent" le sol.
        limb.computeFeet = () => (M.limbPose && limbKind === 'feet' ? plantMask : limbMask);
      }
      const lg = limb.grid, lh = limb.hit;
      if (kind !== limbKind) lg.fill(0); // on vient de passer des mains aux pieds, ou l'inverse
      limbKind = kind;
      if (S.pose && this.poseStatus === 'off') this.loadPose();
      if (S.pose && S.split && landmarker && !lander2 && !loading2) this._loadSplit();
      if (S.pose && landmarker) {
        if (newFrame && performance.now() >= poseNext) this._detect();
        if (S.partial) this._partial(newFrame);
      }
      // Le modèle ne voit personne, ou seulement de temps en temps (caméra trop à la verticale, joueur
      // trop petit, trop sombre, ou tête hors du champ) : plutôt que de rendre le jeu injouable, on
      // revient au tri du mouvement. Un enregistrement réel (touche J) montrait un joueur reconnu dans
      // 6 % des analyses : chaque apparition gardait la pose aux commandes 1,5 s, pendant lesquelles
      // plus aucun pied n'était suivi, et le jeu restait aveugle presque tout le temps.
      poseOn = sure > (poseOn ? SURE_OFF : SURE_ON);
      this.limbPose = !!(S.pose && landmarker && poseOn);
      tracked.length = 0;
      if (!this.limbPose) {
        const mask = kind === 'hands' ? this.computeHands() : this.computeFeet(0.4);
        for (let i = 0; i < N; i++) {
          limbMask[i] = mask[i];
          lg[i] = mask[i] ? g[i] : 0;
          lh[i] = mask[i] ? hit[i] : 0;
        }
        return;
      }
      const dec = dt / Math.max(0.05, S.persist);
      for (let i = 0; i < N; i++) {
        lg[i] = lg[i] > dec ? lg[i] - dec : 0;
        lh[i] = ptr[i]; // le tactile et la souris activée restent utilisables pour les essais
        plantMask[i] = ptr[i];
        if (ptr[i]) lg[i] = 1;
      }
      // Chaque main (ou pied) suivie allume un disque à sa position du moment : celle de la dernière
      // analyse, prolongée par sa vitesse (l'analyse est plus lente que l'affichage, et une main
      // perdue de vue un court instant continue sur sa lancée). Le disque balaie le trajet parcouru
      // depuis l'image précédente.
      const now = performance.now() / 1000, pts = points[kind];
      pts.length = planted.length = coasting.length = 0;
      for (const tr of tracks[kind]) {
        const age = now - tr.t;
        if (age > holdOf(tr)) continue;
        const k = this._ahead(tr, age), x = tr.x + tr.vx * k, y = tr.y + tr.vy * k;
        const fresh = now - tr.pt > 0.1; // pas peinte récemment : pas de trajet à balayer
        this._paint(fresh ? x : tr.px, fresh ? y : tr.py, x, y, kind === 'feet' && tr.planted);
        tr.px = x;
        tr.py = y;
        tr.pt = now;
        tracked.push({ id: tr.id, x: x / GW, y: y / GH, vx: tr.vx / GW, vy: tr.vy / GH, side: tr.sd > 0.5 ? 1 : 0, who: tr.who, planted: kind === 'feet' && tr.planted });
        if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
        pts.push(x / GW, y / GH);
        planted.push(kind === 'feet' && tr.planted);
        coasting.push(tr.t < (tr.slow ? p2Time : poseLast));
      }
      for (let i = 0; i < N; i++) limbMask[i] = lg[i] >= 0.5 ? 1 : 0;
    },

    // Vue "mains ou pieds" calculée par le dernier update() (track doit être fixé avant).
    limbs() {
      return limb || this;
    },

    // Niveau d'activité (0..1) à une position normalisée.
    sample(nx, ny) {
      if (nx < 0 || ny < 0 || nx >= 1 || ny >= 1) return 0;
      return this.grid[Math.floor(ny * GH) * GW + Math.floor(nx * GW)];
    },

    // Gradient de l'activité : pointe vers la zone la plus active.
    gradient(nx, ny, out) {
      const x = FLP.clamp(Math.floor(nx * GW), 1, GW - 2), y = FLP.clamp(Math.floor(ny * GH), 1, GH - 2);
      const i = y * GW + x, g = this.grid;
      out[0] = g[i + 1] - g[i - 1];
      out[1] = g[i + GW] - g[i - GW];
      return out;
    },

    // Appelle fn(nx, ny) pour chaque cellule touchée sur cette image.
    forEachHit(fn) {
      const hit = this.hit;
      for (let i = 0; i < N; i++) {
        if (hit[i]) fn(((i % GW) + 0.5) / GW, (Math.floor(i / GW) + 0.5) / GH);
      }
    },
  });

  M.rebuild();
})();
