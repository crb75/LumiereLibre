// Second modèle de reconnaissance de pose, pour les joueurs que la caméra ne voit pas en entier.
//
// MediaPipe (voir motion.js) cherche d'abord un tronc, puis place les membres : un joueur dont les épaules
// sortent du champ n'est presque jamais trouvé. Mesuré sur des photos coupées de plus en plus bas, il ne
// situe plus aucune cheville une fois l'image coupée aux hanches. Ce second modèle (YOLO11n-pose,
// d'Ultralytics, exécuté par ONNX Runtime Web : voir vendor/yolo et vendor/onnxruntime) repère chaque
// personne d'un seul coup, même réduite à ses jambes ou à son buste : sur les mêmes photos, il situe les
// chevilles aussi souvent avec les genoux seuls qu'avec le corps entier.
//
// Il est plus lent que MediaPipe et ne donne ni le talon, ni la pointe du pied, ni la hauteur des pieds :
// motion.js ne s'en sert donc que pour les joueurs que MediaPipe ne situe pas (voir _partial).
//
// Les squelettes sont rendus sous la forme de ceux de MediaPipe (33 points { x, y, visibility } dans
// l'image caméra, 0..1), pour suivre le même chemin dans motion.js et dans l'aperçu des réglages.
(function () {
  const FLP = window.FLP;
  const DIR = 'vendor/onnxruntime/', MODEL = 'vendor/yolo/yolo11n-pose.onnx';
  // Plus grand côté de l'image présentée au modèle (l'autre suit le format de la caméra, arrondi à 32).
  // Sur les photos d'essai, les chevilles sont aussi bien situées à 320 qu'à 640, pour un calcul bien
  // plus court. Sans carte graphique utilisable, on réduit encore : le calcul fige l'affichage.
  const SIDE_GPU = 448, SIDE_CPU = 320;
  const BOX = 0.3; // confiance minimale pour retenir une personne
  const IOU = 0.6; // deux boîtes qui se recouvrent davantage sont la même personne
  // Points du modèle (17, ordre COCO : nez, yeux, oreilles, épaules, coudes, poignets, hanches, genoux,
  // chevilles) -> numéros des mêmes points chez MediaPipe.
  const MAP = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  // Le modèle note ses points moins généreusement que MediaPipe : une cheville bien vue obtient 0,5 à
  // 0,9. On relève un peu la note pour la comparer aux mêmes seuils (VIS_NEW, VIS_KEEP de motion.js).
  const GAIN = 1.2;
  // Le modèle ne donne ni le talon ni la pointe du pied. Or la cheville est à une dizaine de centimètres
  // du sol : vue de biais, elle se projette au sol plus loin que le pied. On place donc le pied dans le
  // prolongement du tibia, à un cinquième de sa longueur sous la cheville. De même, la main est placée
  // dans le prolongement de l'avant-bras, à trois dixièmes de sa longueur au-delà du poignet.
  const FOOT = 0.2, HAND = 0.3;

  let ort = null, session = null, side = SIDE_GPU, inName = '', outName = '';
  let cv = null, ctx = null, input = null;

  function script(src) {
    return new Promise((ok, ko) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = ok;
      el.onerror = () => ko(new Error('fichiers introuvables dans ' + DIR));
      document.head.appendChild(el);
    });
  }

  // Analyse une image (vidéo ou canevas, de taille sw × sh) et renvoie les personnes trouvées.
  async function run(source, sw, sh) {
    const k = side / Math.max(sw, sh), dw = Math.max(1, Math.round(sw * k)), dh = Math.max(1, Math.round(sh * k));
    const W = Math.ceil(dw / 32) * 32, H = Math.ceil(dh / 32) * 32, A = W * H;
    if (!cv) {
      cv = document.createElement('canvas');
      ctx = cv.getContext('2d', { willReadFrequently: true });
    }
    if (cv.width !== W || cv.height !== H || !input) {
      cv.width = W;
      cv.height = H;
      input = new Float32Array(3 * A);
    }
    ctx.fillStyle = 'rgb(114,114,114)'; // bandes de remplissage, du gris attendu par le modèle
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(source, 0, 0, dw, dh);
    const px = ctx.getImageData(0, 0, W, H).data;
    for (let i = 0, j = 0; i < A; i++, j += 4) {
      input[i] = px[j] / 255;
      input[i + A] = px[j + 1] / 255;
      input[i + 2 * A] = px[j + 2] / 255;
    }
    const res = await session.run({ [inName]: new ort.Tensor('float32', input, [1, 3, H, W]) });
    const out = res[outName], d = out.data, n = out.dims[2];
    if (out.dims[1] !== 56) throw new Error('modèle inattendu');
    // sortie : pour chacune des n positions, boîte (centre, largeur, hauteur), confiance, puis 17 × (x, y, note)
    const found = [];
    for (let i = 0; i < n; i++) {
      const s = d[4 * n + i];
      if (s >= BOX) found.push({ i, s, x0: d[i] - d[2 * n + i] / 2, x1: d[i] + d[2 * n + i] / 2, y0: d[n + i] - d[3 * n + i] / 2, y1: d[n + i] + d[3 * n + i] / 2 });
    }
    found.sort((a, b) => b.s - a.s);
    const keep = [];
    for (const q of found) {
      let dup = false;
      for (const o of keep) {
        const ix = Math.min(o.x1, q.x1) - Math.max(o.x0, q.x0), iy = Math.min(o.y1, q.y1) - Math.max(o.y0, q.y0);
        if (ix > 0 && iy > 0 && ix * iy > IOU * ((o.x1 - o.x0) * (o.y1 - o.y0) + (q.x1 - q.x0) * (q.y1 - q.y0) - ix * iy)) dup = true;
      }
      if (!dup && keep.length < 8) keep.push(q);
    }
    return keep.map((q) => {
      const lm = [];
      for (let j = 0; j < 33; j++) lm.push({ x: NaN, y: NaN, visibility: 0 });
      for (let j = 0; j < 17; j++) {
        const p = lm[MAP[j]];
        p.x = d[(5 + 3 * j) * n + q.i] / dw;
        p.y = d[(6 + 3 * j) * n + q.i] / dh;
        p.visibility = Math.min(1, d[(7 + 3 * j) * n + q.i] * GAIN);
      }
      // points que le modèle ne donne pas : le pied (talon et pointe confondus) et la main (auriculaire et index)
      const beyond = (ids, from, to, k) => {
        const a = lm[from], b = lm[to], v = Math.min(a.visibility, b.visibility);
        for (const id of ids) {
          lm[id].x = b.x + (b.x - a.x) * k;
          lm[id].y = b.y + (b.y - a.y) * k;
          lm[id].visibility = v;
        }
      };
      beyond([29, 31], 25, 27, FOOT);
      beyond([30, 32], 26, 28, FOOT);
      beyond([17, 19], 13, 15, HAND);
      beyond([18, 20], 14, 16, HAND);
      lm.partial = true; // vient du second modèle (voir motion.js)
      lm.score = q.s;
      return lm;
    });
  }

  const P = (FLP.pose2 = {
    status: 'off', // off | loading | ok | error
    error: '',
    gpu: false, // le calcul se fait-il sur la carte graphique ?
    ms: 0, // durée de la dernière analyse
    busy: false,

    async load() {
      if (this.status !== 'off') return;
      this.status = 'loading';
      try {
        await script(DIR + 'ort.webgpu.min.js');
        ort = window.ort;
        ort.env.wasm.wasmPaths = new URL(DIR, location.href).href;
        ort.env.wasm.numThreads = 1; // plusieurs fils demandent une page « isolée », ce qu'un serveur ordinaire ne fournit pas
        ort.env.logLevel = 'error';
        const model = new URL(MODEL, location.href).href;
        if (navigator.gpu) {
          try {
            session = await ort.InferenceSession.create(model, { executionProviders: ['webgpu'] });
            this.gpu = true;
          } catch (e) {
            session = null; // pas de carte graphique utilisable : calcul sur le processeur
          }
        }
        if (!session) {
          session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
          side = SIDE_CPU;
        }
        inName = session.inputNames[0];
        outName = session.outputNames[0];
        // première analyse à blanc : c'est elle qui prépare le calcul, et elle est bien plus longue que les suivantes
        const blank = document.createElement('canvas');
        blank.width = 64;
        blank.height = 36;
        blank.getContext('2d').fillRect(0, 0, 64, 36);
        await run(blank, 64, 36);
        this.status = 'ok';
      } catch (e) {
        session = null;
        this.error = e && e.message ? e.message : String(e);
        this.status = 'error';
        console.warn('Second modèle de pose indisponible :', e);
      }
    },

    // Analyse l'image courante de la vidéo. Renvoie la liste des squelettes, ou null si l'analyse n'a
    // pas pu se faire. Une seule analyse à la fois.
    async analyse(video) {
      if (!session || this.busy || !video.videoWidth || !video.videoHeight) return null;
      this.busy = true;
      const t0 = performance.now();
      try {
        const list = await run(video, video.videoWidth, video.videoHeight);
        this.ms = performance.now() - t0;
        return list;
      } catch (e) {
        session = null;
        this.error = e && e.message ? e.message : String(e);
        this.status = 'error';
        console.warn('Second modèle de pose interrompu :', e);
        return null;
      } finally {
        this.busy = false;
      }
    },
  });
})();
