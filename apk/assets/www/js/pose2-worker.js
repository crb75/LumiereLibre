// Calcul du second modèle de pose (voir pose2.js), écrit pour tourner dans un fil d'exécution séparé :
// l'analyse d'une image prend 0,1 à 0,2 s, et dans le fil d'affichage elle faisait saccader les jeux
// (mesuré : 28 images par seconde au lieu de 60). Le fil reçoit une image réduite de la caméra et renvoie
// les squelettes trouvés.
//
// Le même fichier sert de secours dans la page, si le fil ne peut pas être créé : chargé par une balise
// <script>, il ne fait que définir FLPPose2Core.
(function () {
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

  let ort = null, session = null, inName = '', outName = '';
  let cv = null, ctx = null, input = null;

  const core = (self.FLPPose2Core = {
    gpu: false,

    // o.ort : la bibliothèque ; o.model : adresse ou contenu du modèle ; o.gpu : essayer la carte graphique
    async init(o) {
      ort = o.ort;
      if (o.gpu) {
        try {
          session = await ort.InferenceSession.create(o.model, { executionProviders: ['webgpu'] });
          this.gpu = true;
        } catch (e) {
          session = null; // pas de carte graphique utilisable : calcul sur le processeur
          this.gpuError = String((e && e.message) || e);
        }
      }
      if (!session) {
        try {
          session = await ort.InferenceSession.create(o.model, { executionProviders: ['wasm'] });
        } catch (e) {
          throw new Error(String((e && e.message) || e) + (this.gpuError ? ' ; carte graphique : ' + this.gpuError : ''));
        }
      }
      inName = session.inputNames[0];
      outName = session.outputNames[0];
    },

    // Analyse une image déjà réduite (dw × dh : vidéo, canevas ou image en mémoire) et renvoie les
    // squelettes, sous la forme de ceux de MediaPipe : 33 points { x, y, visibility }, x et y de 0 à 1.
    async analyse(source, dw, dh) {
      const W = Math.ceil(dw / 32) * 32, H = Math.ceil(dh / 32) * 32, A = W * H;
      if (!cv) {
        cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : document.createElement('canvas');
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
        return lm;
      });
    },
  });

  if (typeof document !== 'undefined') return; // chargé dans la page : secours, voir pose2.js

  // ---- dans le fil d'exécution ----
  // Il ne charge rien lui-même (certaines applications, comme celle d'Android, ne servent les fichiers
  // qu'à la page) : la page lit la bibliothèque et le modèle, et les lui confie.
  onmessage = async (e) => {
    const d = e.data;
    try {
      if (d.type === 'init') {
        // la bibliothèque déclare `ort` en mode strict : la variable ne sort pas d'un eval, on la fait rendre
        const lib = new Function(d.ortJs + '\nreturn ort;')();
        lib.env.wasm.wasmPaths = { mjs: d.mjsUrl, wasm: d.wasmUrl };
        lib.env.wasm.numThreads = 1;
        lib.env.logLevel = 'error';
        await core.init({ ort: lib, model: new Uint8Array(d.model), gpu: d.gpu && !!self.navigator.gpu });
        // première analyse à blanc : c'est elle qui prépare le calcul, bien plus longue que les suivantes
        await core.analyse(new OffscreenCanvas(64, 32), 64, 32);
        postMessage({ type: 'ready', gpu: core.gpu });
      } else if (d.type === 'frame') {
        const t0 = performance.now();
        let list;
        try {
          list = await core.analyse(d.bitmap, d.w, d.h);
        } finally {
          d.bitmap.close();
        }
        postMessage({ type: 'result', id: d.id, list, ms: performance.now() - t0 });
      }
    } catch (err) {
      postMessage({ type: d.type === 'init' ? 'failed' : 'error', id: d.id, message: String((err && err.message) || err) });
    }
  };
})();
