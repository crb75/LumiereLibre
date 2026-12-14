// Propre à l'application Android (voir perf.js) : la reconnaissance de pose, hors du fil d'affichage.
// Ce fil d'exécution fait tourner MediaPipe et le modèle du projet (assets/www/vendor/mediapipe,
// inchangés), reçoit les images de la caméra une à une et renvoie les squelettes trouvés.
var landmarker = null;

onmessage = function (e) {
  var d = e.data;
  if (d.type === 'init') {
    init(d).then(
      function (delegate) { postMessage({ type: 'ready', delegate: delegate }); },
      function (err) { postMessage({ type: 'failed', message: String((err && err.message) || err) }); }
    );
  } else if (d.type === 'frame') {
    var t0 = performance.now(), list = null, message = '';
    try {
      list = landmarker.detectForVideo(d.bitmap, d.t).landmarks || [];
    } catch (err) {
      message = String((err && err.message) || err);
    }
    d.bitmap.close();
    if (list) postMessage({ type: 'result', landmarks: list, ms: performance.now() - t0 });
    else postMessage({ type: 'error', message: message });
  }
};

// Dans cette application, un fil d'exécution ne peut rien charger lui-même : les fichiers ne sont servis
// qu'à la page. C'est donc la page qui lit MediaPipe et le modèle, et les lui transmet (d.files).
async function init(d) {
  var files = d.files;
  self.importScripts = function () { (0, eval)(files.loader); }; // MediaPipe charge ainsi son module WebAssembly
  self.fetch = function () {
    return Promise.resolve(new Response(files.wasm, { headers: { 'Content-Type': 'application/wasm' } }));
  };
  (0, eval)(files.bundle);
  var V = self.Vision;
  var set = { wasmLoaderPath: 'vision_wasm_internal.js', wasmBinaryPath: 'vision_wasm_internal.wasm' };
  var make = function (delegate) {
    var o = Object.assign({}, d.options);
    o.baseOptions = { modelAssetBuffer: new Uint8Array(files.model), delegate: delegate };
    return V.PoseLandmarker.createFromOptions(set, o);
  };
  if (d.delegate) {
    landmarker = await make(d.delegate);
    return d.delegate;
  }
  try {
    landmarker = await make('GPU');
    return 'GPU';
  } catch (err) {
    landmarker = await make('CPU'); // pas d'accélération graphique : plus lent, mais ça marche
    return 'CPU';
  }
}
