// Socle commun : espace de noms, réglages persistants, registre d'effets, sons.
(function () {
  const FLP = (window.FLP = {});

  FLP.TAU = Math.PI * 2;
  FLP.rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  FLP.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  const DEFAULTS = {
    deviceId: '',
    screenRatio: 'auto', // format de l'image projetée : 'auto' (tout l'écran), '16:9', '16:10' ou '4:3'
    camRatio: '16:9', // format demandé à la caméra : '16:9', '16:10' ou '4:3'
    quad: [[0, 0], [1, 0], [1, 1], [0, 1]], // coins de la zone projetée vus par la caméra (HG, HD, BD, BG)
    threshold: 28, // écart de luminosité (0-255) considéré comme un mouvement
    persist: 0.35, // durée (s) pendant laquelle une cellule reste active
    flipH: false,
    flipV: false,
    rotateMin: 0, // rotation automatique des effets (minutes, 0 = désactivée)
    sound: true,
    pose: true, // reconnaissance de pose pour suivre les mains et les pieds (sinon : tri du mouvement)
    split: false, // analyse de pose en deux moitiés d'image, pour mieux voir deux joueurs côte à côte
    partial: true, // second modèle de pose pour les joueurs que la caméra ne voit pas en entier (voir pose2.js)
    aim: false, // point rouge de visée sur chaque main ou pied suivi par la reconnaissance de pose
    surface: 'sol', // 'sol' ou 'mur'
    profiles: {}, // calibration mémorisée par surface
  };

  const KEY = 'freelumoplay.settings.v1';
  FLP.settings = Object.assign({}, DEFAULTS);
  try {
    Object.assign(FLP.settings, JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch (e) { /* stockage indisponible : on garde les valeurs par défaut */ }
  // copies indépendantes : les réglages ne doivent jamais modifier DEFAULTS
  FLP.settings.quad = FLP.settings.quad.map((p) => p.slice());
  FLP.settings.profiles = Object.assign({}, FLP.settings.profiles);
  if (FLP.settings.surface !== 'mur') FLP.settings.surface = 'sol';

  FLP.saveSettings = function () {
    try { localStorage.setItem(KEY, JSON.stringify(FLP.settings)); } catch (e) { /* ignoré */ }
  };
  FLP.defaultQuad = () => DEFAULTS.quad.map((p) => p.slice());

  // Registre des effets. Chaque effet : { id, name, desc, icon, colors:[a,b], surfaces?:['sol','mur'],
  // create(w, h, { surface }) -> { update(dt, motion), draw(ctx, w, h) } }. Sans `surfaces`, l'effet convient aux deux.
  // Avec `limbs: true`, update() ne reçoit que les mains (au mur) ou les pieds (au sol) : voir motion.limbs().
  FLP.effects = [];
  FLP.register = (effect) => FLP.effects.push(effect);

  // Trace d'un objet projeté qui suit un joueur (maillet, raquette, panier, patineur).
  // Sans reconnaissance de pose, la caméra voit cet objet bouger sur l'image, avec un peu de retard,
  // et ce "reflet" tout proche pèserait plus lourd que le joueur : l'objet se retiendrait lui-même.
  // La trace mémorise ses positions récentes ; tant qu'il vient de bouger, l'effet ignore ce qui est
  // vu là où il est passé. Immobile, il n'a pas de reflet : rien n'est ignoré, et il peut se
  // recaler exactement sur le joueur.
  FLP.trace = function (span = 0.4) {
    const p = []; // x, y, instant
    return {
      moving: false,
      add(x, y, t) {
        p.push(x, y, t);
        while (t - p[2] > span) p.splice(0, 3);
        this.moving = false;
        for (let i = 0; i < p.length && !this.moving; i += 3) this.moving = Math.abs(p[i] - x) > 2 || Math.abs(p[i + 1] - y) > 2;
      },
      // le point (x, y) est-il à moins de hw / hh d'une position récente ? (objet à l'arrêt : jamais)
      covers(x, y, hw, hh) {
        if (!this.moving) return false;
        for (let i = 0; i < p.length; i += 3) if (Math.abs(x - p[i]) < hw && Math.abs(y - p[i + 1]) < hh) return true;
        return false;
      },
    };
  };

  // Petits sons synthétiques (aucun fichier audio nécessaire).
  FLP.sound = {
    ctx: null,
    play(freq = 600, dur = 0.12, type = 'sine', vol = 0.15, slide = 1) {
      if (!FLP.settings.sound) return;
      try {
        const ac = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
        if (ac.state === 'suspended') ac.resume();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(ac.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (e) { /* audio indisponible */ }
    },
  };
})();
