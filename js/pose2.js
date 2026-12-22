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
// Le calcul lui-même est dans pose2-worker.js, et se fait dans un fil d'exécution séparé pour ne pas
// figer l'affichage. Si ce fil ne peut pas être créé, il se fait dans la page, comme avant.
(function () {
  const FLP = window.FLP;
  const DIR = 'vendor/onnxruntime/', MODEL = 'vendor/yolo/yolo11n-pose.onnx', CORE = 'js/pose2-worker.js';
  // Plus grand côté de l'image présentée au modèle (l'autre suit le format de la caméra). Sur les photos
  // d'essai, les chevilles sont aussi bien situées à 320 qu'à 640, pour un calcul bien plus court. Sans
  // carte graphique utilisable, on réduit encore.
  const SIDE_GPU = 448, SIDE_CPU = 320;

  let worker = null, core = null, side = SIDE_GPU, seq = 0;
  const waiting = new Map(); // analyses confiées au fil : numéro -> fonction qui reçoit la réponse

  const url = (p) => new URL(p, location.href).href;
  const fetched = (p, kind) => fetch(url(p)).then((r) => {
    if (!r.ok) throw new Error('fichier introuvable : ' + p);
    return r[kind]();
  });
  function script(src) {
    return new Promise((ok, ko) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = ok;
      el.onerror = () => ko(new Error('fichier introuvable : ' + src));
      document.head.appendChild(el);
    });
  }

  // Crée le fil d'exécution et lui confie la bibliothèque et le modèle, que la page lit pour lui.
  async function startWorker() {
    if (!window.Worker || !window.createImageBitmap) throw new Error('fil d’exécution indisponible');
    const [ortJs, mjs, wasm, model] = await Promise.all([fetched(DIR + 'ort.webgpu.min.js', 'text'), fetched(DIR + 'ort-wasm-simd-threaded.jsep.mjs', 'text'),
      fetched(DIR + 'ort-wasm-simd-threaded.jsep.wasm', 'arrayBuffer'), fetched(MODEL, 'arrayBuffer')]);
    // les deux fichiers que la bibliothèque charge elle-même lui sont donnés par des adresses internes à la page
    const mjsUrl = URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' }));
    const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    const w = new Worker(url(CORE));
    const gpu = await new Promise((ok, ko) => {
      const late = setTimeout(() => ko(new Error('le fil d’exécution ne répond pas')), 60000);
      w.onerror = (e) => ko(new Error(e.message || 'fil d’exécution en erreur'));
      w.onmessage = (e) => {
        clearTimeout(late);
        if (e.data.type === 'ready') ok(e.data.gpu);
        else ko(new Error(e.data.message));
      };
      w.postMessage({ type: 'init', ortJs, mjsUrl, wasmUrl, model, gpu: !!navigator.gpu }, [model]);
    }).catch((e) => {
      w.terminate();
      throw e;
    });
    w.onmessage = (e) => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (done) done(e.data);
    };
    w.onerror = (e) => {
      for (const done of waiting.values()) done({ type: 'error', message: e.message || 'fil d’exécution en erreur' });
      waiting.clear();
    };
    worker = w;
    return gpu;
  }

  // Secours : le calcul dans la page (il fige alors l'affichage pendant chaque analyse).
  async function startHere() {
    await script(DIR + 'ort.webgpu.min.js');
    await script(CORE);
    const ort = window.ort;
    ort.env.wasm.wasmPaths = url(DIR);
    ort.env.wasm.numThreads = 1; // plusieurs fils demandent une page « isolée », ce qu'un serveur ordinaire ne fournit pas
    ort.env.logLevel = 'error';
    core = window.FLPPose2Core;
    await core.init({ ort, model: url(MODEL), gpu: !!navigator.gpu });
    const blank = document.createElement('canvas');
    blank.width = 64;
    blank.height = 32;
    blank.getContext('2d').fillRect(0, 0, 64, 32);
    await core.analyse(blank, 64, 32); // première analyse à blanc, bien plus longue que les suivantes
    return core.gpu;
  }

  FLP.pose2 = {
    status: 'off', // off | loading | ok | error
    error: '',
    gpu: false, // le calcul se fait-il sur la carte graphique ?
    apart: false, // se fait-il dans un fil d'exécution séparé ?
    why: '', // sinon, pourquoi le fil n'a pas pu être créé
    ms: 0, // durée de la dernière analyse
    busy: false,

    async load() {
      if (this.status !== 'off') return;
      this.status = 'loading';
      try {
        try {
          this.gpu = await startWorker();
          this.apart = true;
        } catch (e) {
          this.why = e && e.message ? e.message : String(e);
          console.warn('Second modèle de pose : calcul dans la page (' + this.why + ')');
          this.gpu = await startHere();
        }
        side = this.gpu ? SIDE_GPU : SIDE_CPU;
        this.status = 'ok';
      } catch (e) {
        this.fail(e);
      }
    },

    fail(e) {
      if (worker) worker.terminate();
      worker = core = null;
      this.error = e && e.message ? e.message : String(e);
      this.status = 'error';
      console.warn('Second modèle de pose indisponible :', e);
    },

    // Analyse l'image courante de la vidéo. Renvoie la liste des squelettes (33 points { x, y, visibility }
    // dans l'image caméra, comme ceux de MediaPipe, marqués `partial`), ou null si l'analyse n'a pas pu se
    // faire. Une seule analyse à la fois.
    async analyse(video) {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (this.status !== 'ok' || this.busy || !vw || !vh) return null;
      this.busy = true;
      const t0 = performance.now();
      try {
        const k = side / Math.max(vw, vh), dw = Math.max(1, Math.round(vw * k)), dh = Math.max(1, Math.round(vh * k));
        let list;
        if (worker) {
          const bitmap = await createImageBitmap(video, { resizeWidth: dw, resizeHeight: dh, resizeQuality: 'low' });
          const id = ++seq;
          const res = await new Promise((done) => {
            waiting.set(id, done);
            worker.postMessage({ type: 'frame', id, bitmap, w: dw, h: dh }, [bitmap]);
          });
          if (res.type !== 'result') throw new Error(res.message);
          list = res.list;
        } else {
          list = await core.analyse(video, dw, dh);
        }
        for (const lm of list) lm.partial = true; // vient du second modèle (voir motion.js)
        this.ms = performance.now() - t0;
        return list;
      } catch (e) {
        this.fail(e);
        return null;
      } finally {
        this.busy = false;
      }
    },
  };
})();
