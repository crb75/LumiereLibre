// Eau vive : surface d'eau simulée, chaque mouvement crée des ondes.
(function () {
  const FLP = window.FLP;
  FLP.register({
    id: 'eau',
    name: 'Eau vive',
    desc: 'Chaque pas fait naître des ondes à la surface.',
    icon: '💧',
    colors: ['#0b7fab', '#062c4f'],
    create(w, h) {
      const SW = 192, SH = Math.max(8, Math.round((192 * h) / w));
      let a = new Float32Array(SW * SH), b = new Float32Array(SW * SH);
      const cv = document.createElement('canvas');
      cv.width = SW;
      cv.height = SH;
      const c = cv.getContext('2d');
      const img = c.createImageData(SW, SH);
      const px = img.data;
      let acc = 0, idle = 0;

      function drop(nx, ny, amp, pull) {
        const x = Math.floor(nx * SW), y = Math.floor(ny * SH);
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 1 || yy < 1 || xx >= SW - 1 || yy >= SH - 1 || dx * dx + dy * dy > 2) continue;
            const i = yy * SW + xx;
            // on tire la surface (état courant ET précédent) vers l'amplitude voulue : déplacer
            // les deux tampons n'injecte pas de vitesse, donc un mouvement continu ne peut pas
            // faire diverger la simulation
            a[i] += (amp - a[i]) * pull;
            b[i] += (amp - b[i]) * pull;
          }
        }
      }

      function step() {
        for (let y = 1; y < SH - 1; y++) {
          for (let x = 1, i = y * SW + 1; x < SW - 1; x++, i++) {
            // équation d'onde, c² = 0,42 (sous la limite de stabilité 0,5)
            b[i] = (0.32 * a[i] + (a[i - 1] + a[i + 1] + a[i - SW] + a[i + SW]) * 0.42 - b[i]) * 0.98;
          }
        }
        const t = a;
        a = b;
        b = t;
      }

      return {
        update(dt, m) {
          let any = false;
          m.forEachHit((nx, ny) => {
            drop(nx, ny, 0.3, 0.3);
            any = true;
          });
          // quelques gouttes de pluie quand personne ne joue, pour attirer l'attention
          idle = any ? 0 : idle + dt;
          if (idle > 3 && Math.random() < dt * 1.5) drop(Math.random(), Math.random(), 0.9, 0.8);
          acc = Math.min(acc + dt, 0.05);
          while (acc >= 1 / 60) {
            step();
            acc -= 1 / 60;
          }
        },
        draw(ctx, W, H) {
          for (let y = 0; y < SH; y++) {
            const ny = y / SH;
            for (let x = 0; x < SW; x++) {
              const i = y * SW + x, o = i * 4;
              let L = 0, hgt = 0;
              if (x > 0 && y > 0 && x < SW - 1 && y < SH - 1) {
                // courbe douce : les reflets restent nuancés même sous un mouvement intense
                const s = (a[i - 1] - a[i + 1] + a[i - SW] - a[i + SW]) * 9;
                L = (s > 0 ? 110 : 50) * (s / (1 + Math.abs(s)));
                hgt = Math.min(30, Math.abs(a[i]) * 90);
              }
              px[o] = 6 + L + hgt * 0.4;
              px[o + 1] = 70 + 45 * ny + L + hgt;
              px[o + 2] = 125 + 55 * ny + L + hgt;
              px[o + 3] = 255;
            }
          }
          c.putImageData(img, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(cv, 1, 1, SW - 2, SH - 2, 0, 0, W, H);
        },
      };
    },
  });
})();
