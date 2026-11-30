// Moteur de détection : webcam -> grille de mouvement exprimée dans le repère de l'écran projeté.
// Principe : différence de luminosité entre deux images successives, échantillonnée à travers
// une homographie (les 4 coins de la zone projetée repérés dans l'image caméra).
(function () {
  const FLP = window.FLP;
  const S = FLP.settings;

  const GW = 80, GH = 45, N = GW * GH; // grille de détection (repère écran)
  const CW = 160, CH = 120; // image caméra réduite pour l'analyse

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
  const ptr = new Uint8Array(N); // cellules touchées par la souris / le tactile sur cette image

  // Reconnaissance de pose (MediaPipe, fourni dans vendor/mediapipe) : repère poignets et chevilles.
  const POSE_DIR = 'vendor/mediapipe/';
  const MAX_POSES = 4;
  // points du squelette utilisés pour chaque main et chaque pied (gauche, droite)
  const PARTS = {
    hands: [[15, 17, 19], [16, 18, 20]], // poignet, auriculaire, index
    feet: [[27, 29, 31], [28, 30, 32]], // cheville, talon, pointe
  };
  const inv = new Float64Array(9); // homographie inverse : image caméra -> écran
  const points = { hands: [], feet: [] }; // positions écran (0..1) issues de la dernière analyse
  const limbMask = new Uint8Array(N);
  const plantMask = new Uint8Array(N); // pieds posés au sol (voir _plant)
  const planted = []; // pour chaque pied de points.feet : est-il posé ?
  let tracks = []; // suivi des pieds d'une analyse à la suivante : { u, v, hist: [u, v, instant, ...] }
  const STILL = 8; // vitesse (cellules par seconde) sous laquelle un pied est considéré comme posé
  let landmarker = null, poseNext = 0, poseAge = 1e9;
  let unseen = 1e9; // temps écoulé depuis que le modèle a vu quelqu'un pour la dernière fois
  let limbKind = null;
  let limb = null; // vue "mains ou pieds" renvoyée par limbs()
  const pending = []; // points injectés par la souris / le tactile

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
        const videoC = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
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
      warm = 5;
    },

    // Injecte un point de "mouvement" (souris, tactile) en coordonnées normalisées 0..1.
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
    //  - Sans elle (désactivée, en cours de chargement, indisponible, ou si elle ne voit personne
    //    depuis plus d'une seconde), on se rabat sur le tri
    //    des silhouettes en mouvement : computeHands ou computeFeet.
    track: null, // 'hands' | 'feet' | null : fixé par l'application avant update()
    limbMask,
    limbPose: false, // la vue courante vient-elle de la reconnaissance de pose ?
    points,
    planted,
    poseStatus: 'off', // off | loading | ok | error
    poseCount: 0, // personnes vues par le modèle à la dernière analyse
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
            baseOptions: { modelAssetPath: POSE_DIR + 'pose_landmarker_lite.task', delegate },
            runningMode: 'VIDEO',
            numPoses: MAX_POSES,
            minPoseDetectionConfidence: 0.4,
            minPosePresenceConfidence: 0.4,
            minTrackingConfidence: 0.4,
          });
        try {
          landmarker = await make('GPU');
        } catch (e) {
          landmarker = await make('CPU'); // pas d'accélération graphique : plus lent, mais ça marche
        }
        this.poseStatus = 'ok';
      } catch (e) {
        this.poseError = e && e.message ? e.message : String(e);
        this.poseStatus = 'error';
        console.warn('Reconnaissance de pose indisponible :', e);
      }
      if (this.onStatus) this.onStatus(this.status);
    },

    // Analyse l'image caméra courante et range les mains et les pieds trouvés, en coordonnées écran.
    _detect() {
      const t0 = performance.now();
      let res;
      try {
        res = landmarker.detectForVideo(video, t0);
      } catch (e) {
        landmarker = null;
        this.poseError = e && e.message ? e.message : String(e);
        this.poseStatus = 'error';
        if (this.onStatus) this.onStatus(this.status);
        return;
      }
      for (const kind in PARTS) {
        const out = points[kind];
        out.length = 0;
        for (const lm of res.landmarks || []) {
          for (const ids of PARTS[kind]) {
            // moyenne des points visibles de la main (ou du pied)
            let x = 0, y = 0, n = 0;
            for (const id of ids) {
              const p = lm[id];
              if (!p || (p.visibility !== undefined && p.visibility < 0.5)) continue;
              x += p.x;
              y += p.y;
              n++;
            }
            if (!n) continue;
            x /= n;
            y /= n;
            const w = inv[6] * x + inv[7] * y + inv[8];
            if (Math.abs(w) < 1e-9) continue;
            let u = (inv[0] * x + inv[1] * y + inv[2]) / w, v = (inv[3] * x + inv[4] * y + inv[5]) / w;
            if (S.flipH) u = 1 - u;
            if (S.flipV) v = 1 - v;
            if (u >= 0 && u < 1 && v >= 0 && v < 1) out.push(u, v);
          }
        }
      }
      this._plant(t0 / 1000);
      poseAge = 0;
      this.poseCount = (res.landmarks || []).length;
      if (this.poseCount) unseen = 0;
      // on laisse souffler l'affichage : pas plus d'une analyse sur deux tiers du temps
      poseNext = t0 + Math.max(30, (performance.now() - t0) * 1.5);
    },

    // Distingue les pieds posés des pieds en l'air. La caméra ne voit pas la hauteur : un pied qui
    // enjambe un obstacle passe "au-dessus" de lui dans l'image comme s'il marchait dessus. Mais un
    // pied en l'air se déplace vite, alors qu'un pied d'appui ne bouge pas. On suit donc chaque pied
    // d'une analyse à la suivante, et on le dit posé s'il a très peu bougé depuis 0,12 s au moins.
    _plant(now) {
      const pts = points.feet, next = [];
      planted.length = 0;
      for (let k = 0; k < pts.length; k += 2) {
        const u = pts[k], v = pts[k + 1];
        let best = -1, bd = 10; // au-delà de 10 cellules, ce n'est plus le même pied
        for (let j = 0; j < tracks.length; j++) {
          if (!tracks[j]) continue;
          const d = Math.hypot((tracks[j].u - u) * GW, (tracks[j].v - v) * GH);
          if (d < bd) {
            bd = d;
            best = j;
          }
        }
        const hist = best >= 0 ? tracks[best].hist : [];
        if (best >= 0) tracks[best] = null;
        hist.push(u, v, now);
        while (hist.length > 3 && now - hist[5] >= 0.12) hist.splice(0, 3); // garde un seul point vieux de 0,12 s ou plus
        const age = now - hist[2];
        const speed = age >= 0.12 ? Math.hypot((u - hist[0]) * GW, (v - hist[1]) * GH) / age : Infinity;
        planted.push(speed < STILL);
        next.push({ u, v, hist });
      }
      tracks = next;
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
      if (S.pose && landmarker) {
        if (newFrame && performance.now() >= poseNext) this._detect();
        poseAge += dt;
        unseen += dt;
      }
      // Le modèle ne voit personne (caméra trop à la verticale, joueur trop petit ou trop sombre) :
      // plutôt que de rendre le jeu injouable, on revient au tri du mouvement.
      this.limbPose = !!(S.pose && landmarker && unseen < 1.5);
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
        lh[i] = ptr[i]; // la souris et le tactile restent utilisables pour les essais
        plantMask[i] = ptr[i];
        if (ptr[i]) lg[i] = 1;
      }
      // une main perdue de vue s'efface au bout d'un quart de seconde
      const pts = poseAge < 0.25 ? points[kind] : [];
      for (let k = 0; k < pts.length; k += 2) {
        const cx = pts[k] * GW, cy = pts[k + 1] * GH;
        for (let y = Math.max(0, Math.floor(cy - 2)); y <= cy + 2 && y < GH; y++) {
          for (let x = Math.max(0, Math.floor(cx - 2)); x <= cx + 2 && x < GW; x++) {
            if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > 4.5) continue;
            lg[y * GW + x] = 1;
            lh[y * GW + x] = 1;
            if (kind === 'feet' && planted[k >> 1]) plantMask[y * GW + x] = 1;
          }
        }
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
