// Peinture de lumière : le mouvement laisse des traînées colorées qui s'estompent.
(function () {
  const FLP = window.FLP;
  FLP.register({
    id: 'peinture',
    name: 'Peinture de lumière',
    desc: 'Dessinez avec votre corps, les couleurs suivent vos gestes.',
    icon: '🎨',
    colors: ['#e0318c', '#2b0f4a'],
    create(w, h) {
      const layer = document.createElement('canvas');
      layer.width = w;
      layer.height = h;
      const lc = layer.getContext('2d');
      lc.fillStyle = '#000';
      lc.fillRect(0, 0, w, h);

      // pinceaux pré-rendus (un par teinte) : bien plus rapide qu'un dégradé par point
      const HUES = 24, SP = 64;
      const sprites = [];
      for (let i = 0; i < HUES; i++) {
        const s = document.createElement('canvas');
        s.width = s.height = SP;
        const c = s.getContext('2d');
        const g = c.createRadialGradient(SP / 2, SP / 2, 0, SP / 2, SP / 2, SP / 2);
        const hue = (i * 360) / HUES;
        g.addColorStop(0, `hsla(${hue},100%,65%,0.55)`);
        g.addColorStop(0.5, `hsla(${hue},100%,50%,0.18)`);
        g.addColorStop(1, `hsla(${hue},100%,50%,0)`);
        c.fillStyle = g;
        c.fillRect(0, 0, SP, SP);
        sprites.push(s);
      }
      const R = (w / 80) * 3.2;
      let hue = 0, idle = 0, t = 0, fade = 0;

      function dab(x, y, hOff) {
        const i = ((Math.floor(((hue + hOff) % 360) / (360 / HUES)) % HUES) + HUES) % HUES;
        lc.drawImage(sprites[i], x - R, y - R, R * 2, R * 2);
      }

      return {
        update(dt, m) {
          t += dt;
          hue = (hue + dt * 35) % 360;
          fade += dt;
          if (fade > 1 / 30) {
            fade = 0;
            lc.globalCompositeOperation = 'source-over';
            lc.fillStyle = 'rgba(0,0,0,0.045)';
            lc.fillRect(0, 0, w, h);
          }
          lc.globalCompositeOperation = 'lighter';
          let any = false;
          m.forEachHit((nx, ny) => {
            dab(nx * w, ny * h, nx * 140 + ny * 60);
            any = true;
          });
          idle = any ? 0 : idle + dt;
          if (idle > 4) {
            // démonstration automatique quand personne ne joue
            for (let k = 0; k < 2; k++) {
              const a = t * (0.7 + k * 0.23) + k * 2;
              dab(w * (0.5 + 0.4 * Math.sin(a * 1.3)), h * (0.5 + 0.38 * Math.sin(a * 1.9 + k)), k * 120);
            }
          }
        },
        draw(ctx) {
          ctx.drawImage(layer, 0, 0);
        },
      };
    },
  });
})();
