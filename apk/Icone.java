import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.File;
import java.util.ArrayDeque;
import javax.imageio.ImageIO;

/**
 * Fabrique les images de l'icône et de la bannière Android à partir de ../img/icone-apk.png (un carré arrondi sur fond noir).
 *
 *   java Icone.java            (dans ce dossier, avec le JDK qui sert à build.sh)
 *
 * - res/mipmap-xxxhdpi/ic_launcher_foreground.png : le dessin de l'icône adaptative (Android 8 et plus).
 *   Le lanceur n'en montre que les deux tiers du milieu, découpés à sa forme (rond, carré arrondi…) :
 *   le dessin remplit donc exactement ces deux tiers, et ses couleurs sont prolongées autour.
 * - res/mipmap-xxxhdpi/ic_launcher.png : l'icône d'Android 7, le carré arrondi sur fond transparent.
 * - res/drawable-xhdpi/banner.png : la bannière de l'écran d'accueil Android TV (320 x 180 dp), l'icône
 *   à gauche et le nom à droite.
 */
public class Icone {
  static final int ADAPTATIF = 432;   // 108 dp en xxxhdpi
  static final int CLASSIQUE = 192;   // 48 dp en xxxhdpi
  static final int LISERE = 22;       // bord lumineux du dessin, laissé hors de la partie visible
  static final int SEUIL_NOIR = 0x30;

  public static void main(String[] args) throws Exception {
    File dossier = new File(System.getProperty("user.dir"));
    BufferedImage src = ImageIO.read(new File(dossier, args.length > 0 ? args[0] : "../img/icone-apk.png"));
    int w = src.getWidth(), h = src.getHeight();
    int[] px = src.getRGB(0, 0, w, h, null, 0, w);

    // Le fond : tout ce qui est noir et relié au bord de l'image.
    boolean[] fond = new boolean[w * h];
    ArrayDeque<Integer> file = new ArrayDeque<>();
    for (int x = 0; x < w; x++) { file.add(x); file.add((h - 1) * w + x); }
    for (int y = 0; y < h; y++) { file.add(y * w); file.add(y * w + w - 1); }
    while (!file.isEmpty()) {
      int i = file.poll();
      if (fond[i] || !noir(px[i])) continue;
      fond[i] = true;
      int x = i % w, y = i / w;
      if (x > 0) file.add(i - 1);
      if (x < w - 1) file.add(i + 1);
      if (y > 0) file.add(i - w);
      if (y < h - 1) file.add(i + w);
    }
    int x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (int i = 0; i < w * h; i++) {
      if (fond[i]) continue;
      x0 = Math.min(x0, i % w); x1 = Math.max(x1, i % w);
      y0 = Math.min(y0, i / w); y1 = Math.max(y1, i / w);
    }
    double cx = (x0 + x1) / 2.0, cy = (y0 + y1) / 2.0;
    double cote = Math.max(x1 - x0, y1 - y0) + 1;

    // Icône classique : le dessin entier, le fond rendu transparent.
    BufferedImage decoupe = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
    for (int i = 0; i < w * h; i++) decoupe.setRGB(i % w, i / w, fond[i] ? 0 : px[i] | 0xff000000);
    int m = (int) Math.ceil(cote / 2);
    BufferedImage carre = decoupe.getSubimage((int) Math.round(cx) - m, (int) Math.round(cy) - m, 2 * m, 2 * m);
    ecrire(reduire(carre, CLASSIQUE, BufferedImage.TYPE_INT_ARGB), dossier, "mipmap-xxxhdpi/ic_launcher.png");
    ecrire(banniere(carre), dossier, "drawable-xhdpi/banner.png");

    // Icône adaptative : la partie visible (72 dp sur 108) couvre le dessin sans son liseré. Hors du
    // dessin, chaque point prend la couleur du dessin rencontrée en allant vers le centre.
    double visible = cote - 2 * LISERE;
    int grand = (int) Math.round(visible * 1.5);
    BufferedImage plein = new BufferedImage(grand, grand, BufferedImage.TYPE_INT_RGB);
    for (int y = 0; y < grand; y++) {
      for (int x = 0; x < grand; x++) {
        double sx = cx + x - grand / 2.0, sy = cy + y - grand / 2.0;
        double dx = cx - sx, dy = cy - sy, d = Math.hypot(dx, dy);
        if (d > 0) { dx /= d; dy /= d; }
        double t = 0;
        while (t < d && dehors(fond, w, h, sx + dx * t, sy + dy * t)) t += 1;
        if (t > 0) t = Math.min(d, t + LISERE * 2);   // passe le liseré lumineux
        plein.setRGB(x, y, px[(int) (sy + dy * t) * w + (int) (sx + dx * t)]);
      }
    }
    ecrire(reduire(plein, ADAPTATIF, BufferedImage.TYPE_INT_RGB), dossier, "mipmap-xxxhdpi/ic_launcher_foreground.png");
  }

  static boolean noir(int c) {
    return ((c >> 16) & 255) < SEUIL_NOIR && ((c >> 8) & 255) < SEUIL_NOIR && (c & 255) < SEUIL_NOIR;
  }

  static boolean dehors(boolean[] fond, int w, int h, double x, double y) {
    int ix = (int) x, iy = (int) y;
    return ix < 0 || iy < 0 || ix >= w || iy >= h || fond[iy * w + ix];
  }

  /** La bannière Android TV : 320 x 180 dp, soit 640 x 360 points en xhdpi. */
  static BufferedImage banniere(BufferedImage icone) {
    int l = 640, h = 360, marge = 36, cote = h - 2 * marge;
    BufferedImage b = new BufferedImage(l, h, BufferedImage.TYPE_INT_RGB);
    Graphics2D g = b.createGraphics();
    g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
    g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
    g.setPaint(new GradientPaint(0, 0, new Color(0x1F1B7A), l, h, new Color(0x0C0A33)));
    g.fillRect(0, 0, l, h);
    g.drawImage(reduire(icone, cote, BufferedImage.TYPE_INT_ARGB), marge, marge, null);

    // Le nom sur deux lignes, à la plus grande taille qui tient à droite de l'icône.
    String[] lignes = {"Lumière", "Libre"};
    int gauche = marge + cote + 28, place = l - gauche - marge, taille = 120;
    FontMetrics fm;
    do {
      g.setFont(new Font("Helvetica Neue", Font.BOLD, --taille));
      fm = g.getFontMetrics();
    } while (Math.max(fm.stringWidth(lignes[0]), fm.stringWidth(lignes[1])) > place);
    int interligne = Math.round(taille * 1.12f);
    int base = (h - interligne - fm.getAscent() + fm.getDescent()) / 2 + fm.getAscent() - fm.getDescent() / 2;
    g.setColor(Color.WHITE);
    g.drawString(lignes[0], gauche, base);
    g.setColor(new Color(0xFFE14D));
    g.drawString(lignes[1], gauche, base + interligne);
    g.dispose();
    return b;
  }

  /** Réduit par moitiés successives, pour un résultat net. */
  static BufferedImage reduire(BufferedImage im, int taille, int type) {
    while (im.getWidth() != taille) {
      int t = Math.max(taille, im.getWidth() / 2);
      BufferedImage r = new BufferedImage(t, t, type);
      Graphics2D g = r.createGraphics();
      g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
      g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
      g.drawImage(im, 0, 0, t, t, null);
      g.dispose();
      im = r;
    }
    return im;
  }

  static void ecrire(BufferedImage im, File dossier, String nom) throws Exception {
    File f = new File(dossier, "res/" + nom);
    f.getParentFile().mkdirs();
    ImageIO.write(im, "png", f);
    System.out.println(f.getPath() + " : " + im.getWidth() + " x " + im.getHeight() + ", " + f.length() / 1024 + " Ko");
  }
}
