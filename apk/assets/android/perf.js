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
