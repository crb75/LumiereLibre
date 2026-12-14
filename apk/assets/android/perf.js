// Propre à l'application Android : rien ici ne modifie le projet d'origine (assets/www en reste la copie
// exacte). MainActivity exécute ce script dans la page, une fois celle-ci chargée.
//
// Dessiner un émoji en couleur comme du texte est lent dans la WebView d'Android, surtout tourné ou
// redimensionné, et La hotte du Père Noël en dessine une quinzaine par image (jouets, liste, hotte).
// Chaque émoji n'est donc dessiné comme du texte qu'une seule fois, dans une petite image gardée en
// mémoire ; ensuite, c'est cette image qui est recopiée, ce qui est bien plus rapide.
(function () {
  if (window.__flpEmojiCache || !window.CanvasRenderingContext2D) return;
  window.__flpEmojiCache = true;
  var proto = CanvasRenderingContext2D.prototype, fillText = proto.fillText;
  var PICTO;
  try {
    // un texte fait uniquement de pictogrammes (aucun caractère ordinaire : pas un score, pas un message)
    PICTO = new RegExp('^[^\\u0000-\\u024F]*\\p{Extended_Pictographic}[^\\u0000-\\u024F]*$', 'u');
  } catch (e) {
    return; // WebView trop ancienne : on garde le dessin normal
  }
  var SIZES = [48, 96, 192, 384]; // tailles des images gardées ; au-delà, dessin normal
  var cache = {}, count = 0;

  function sprite(text, before, family, style, size) {
    var key = before + size + '|' + family + '|' + style + '|' + text, s = cache[key];
    if (s) return s;
    if (count > 400) { cache = {}; count = 0; }
    var c = document.createElement('canvas'), g = c.getContext('2d'), font = before + size + 'px ' + family;
    g.font = font;
    var w = g.measureText(text).width;
    c.width = Math.ceil(w + size * 0.6);
    c.height = Math.ceil(size * 1.6);
    g = c.getContext('2d');
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = style;
    fillText.call(g, text, c.width / 2, c.height / 2);
    count++;
    return (cache[key] = { c: c, w: w });
  }

  proto.fillText = function (text, x, y, maxWidth) {
    var m, px, i, size, s, k, dx;
    if (maxWidth !== undefined || typeof text !== 'string' || text.length > 12 || this.textBaseline !== 'middle' ||
        typeof this.fillStyle !== 'string' || !PICTO.test(text) || !(m = /^(.*?)(\d+(?:\.\d+)?)px\s+(.*)$/.exec(this.font))) {
      return fillText.apply(this, arguments);
    }
    px = parseFloat(m[2]);
    for (i = 0; i < SIZES.length && SIZES[i] < px; i++);
    if (i === SIZES.length || px < 4) return fillText.apply(this, arguments);
    size = SIZES[i];
    s = sprite(text, m[1], m[3], this.fillStyle, size);
    k = px / size;
    dx = this.textAlign === 'center' ? 0 : this.textAlign === 'right' || this.textAlign === 'end' ? -s.w / 2 : s.w / 2;
    this.drawImage(s.c, x + (dx - s.c.width / 2) * k, y - (s.c.height / 2) * k, s.c.width * k, s.c.height * k);
  };
})();

// La reconnaissance de pose (MediaPipe) analyse une image de la caméra en plusieurs dizaines de
// millisecondes, parfois bien plus sur un appareil Android. Dans le projet, cette analyse se fait dans le
// fil d'affichage : pendant ce temps, l'image projetée se fige, et les jeux avancent par à-coups.
// Ici, l'analyse est confiée à un autre fil d'exécution (pose-worker.js). Le fil d'affichage lui envoie
// une image de la caméra, continue de dessiner, et ne met le suivi des mains et des pieds à jour que
// lorsque le résultat revient. Le code du projet n'est pas modifié : il reçoit, à la place du modèle,
// un objet qui lui rend le dernier résultat reçu.
// Si ce fil ne peut pas être créé, tout se passe comme dans le projet (analyse dans le fil d'affichage).
// L'option « deux moitiés » n'est pas proposée ici : elle demanderait deux analyses par image.
(function () {
  if (window.__flpPoseWorker || !window.Worker || !window.createImageBitmap) return;
  var info = (window.__flpPoseWorker = { sent: 0, received: 0, calls: 0 }); // compteurs, pour la mise au point
  var real = null, worker = null, state = 'none'; // none, ready, broken
  var video = null, busy = false, fresh = null, latest = [], lastMs = 0, lastT = 0, failure = '';

  // la vidéo de la caméra : le projet ne l'attache pas à la page, on la repère à son démarrage
  var play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (this instanceof HTMLVideoElement && this.srcObject) video = this;
    return play.apply(this, arguments);
  };

  var proxy = {
    detectForVideo: function () {
      if (state === 'broken') throw new Error(failure || 'reconnaissance de pose interrompue');
      return { landmarks: latest };
    },
    close: function () {},
  };

  function send() {
    if (!video || !video.videoWidth) return;
    busy = true;
    info.sent++;
    createImageBitmap(video).then(function (bitmap) {
      var t = Math.max(performance.now(), lastT + 1);
      lastT = t;
      worker.postMessage({ type: 'frame', bitmap: bitmap, t: t }, [bitmap]);
    }, function (e) { busy = false; info.error = String(e); });
  }

  // Le projet appelle _detect() à chaque nouvelle image de la caméra. On ne le laisse faire sa mise à
  // jour que lorsqu'un résultat neuf est arrivé ; sinon, on envoie une image si le modèle est libre.
  function hook() {
    var M = window.FLP && window.FLP.motion;
    if (!M || M.__flpHooked) return;
    M.__flpHooked = true;
    var detect = M._detect;
    M._detect = function () {
      info.calls++;
      if (state === 'ready') {
        if (!fresh) {
          if (!busy) send();
          return;
        }
        latest = fresh;
        fresh = null;
      }
      detect.call(this);
      if (state === 'ready') this.poseMs = lastMs; // durée réelle de l'analyse, pour l'affichage des réglages
    };
  }

  function create(options) {
    return new Promise(function (ok, ko) {
      var dir = new URL('vendor/mediapipe/', location.href).href;
      try {
        worker = new Worker(new URL('android/pose-worker.js', location.href).href);
      } catch (e) {
        return ko(e);
      }
      worker.onerror = function (e) {
        if (state === 'none') ko(new Error(e.message || 'fil de reconnaissance de pose indisponible'));
        else { state = 'broken'; failure = e.message || ''; fresh = null; }
      };
      worker.onmessage = function (e) {
        var d = e.data;
        if (d.type === 'ready') {
          state = 'ready';
          hook();
          ok(proxy);
        } else if (d.type === 'failed') ko(new Error(d.message));
        else if (d.type === 'result') {
          busy = false;
          info.received++;
          fresh = d.landmarks;
          lastMs = d.ms;
        } else if (d.type === 'error') {
          state = 'broken';
          failure = d.message;
        }
      };
      // la page lit les fichiers de MediaPipe et le modèle, puis les confie au fil d'analyse
      var text = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.text(); }); };
      var data = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }); };
      // mise au point : localStorage.flpPoseDelegate = 'CPU' impose le calcul sur le processeur
      var delegate = null;
      try { delegate = localStorage.getItem('flpPoseDelegate'); } catch (e) {}
      var model = options.baseOptions.modelAssetPath, o = Object.assign({}, options);
      delete o.baseOptions;
      Promise.all([text(dir + 'vision_bundle.js'), text(dir + 'wasm/vision_wasm_internal.js'),
        data(dir + 'wasm/vision_wasm_internal.wasm'), data(model)]).then(function (f) {
        worker.postMessage({ type: 'init', options: o, delegate: delegate, files: { bundle: f[0], loader: f[1], wasm: f[2], model: f[3] } }, [f[2], f[3]]);
      }, ko);
    });
  }

  // Le projet lit window.Vision après avoir chargé MediaPipe : on lui présente le même objet, sauf pour
  // la création du modèle de pose.
  var facade = null;
  Object.defineProperty(window, 'Vision', {
    configurable: true,
    get: function () { return facade; },
    set: function (v) {
      real = v;
      facade = Object.create(v);
      facade.PoseLandmarker = {
        createFromOptions: function (files, options) {
          if (worker && state === 'ready') return Promise.reject(new Error('une seule analyse à la fois dans cette application'));
          if (worker) return real.PoseLandmarker.createFromOptions(files, options); // le fil a échoué : comme dans le projet
          return create(options);
        },
      };
    },
  });
})();
