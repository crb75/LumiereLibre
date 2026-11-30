# Lumière Libre

Projection interactive libre et gratuite : un vidéoprojecteur, une webcam, un navigateur.
Les effets projetés au sol (ou au mur) réagissent aux mouvements des personnes.

Aucune installation, aucune dépendance, aucun compte : tout tourne en local dans le navigateur.

## Lancer

- **macOS** : double-cliquez sur `start.command` (la première fois : clic droit → Ouvrir).
- **Autre** : `python3 -m http.server 8765` dans ce dossier, puis ouvrez <http://localhost:8765>.

Il faut passer par `localhost` (ou https) : les navigateurs refusent la caméra sur une page ouverte en `file://`.
Chrome ou Edge recommandés.

## Installation matérielle

1. Branchez le vidéoprojecteur et pointez-le vers le sol ou le mur.
2. Placez la webcam près du projecteur, de façon à ce qu'elle voie toute l'image projetée.
3. Ouvrez la page sur l'écran du projecteur, passez en plein écran (`F`).
4. Ouvrez **Caméra & calibration** (`C`), cochez **Afficher la mire**, puis faites glisser les poignées 1 à 4
   sur les quatre coins numérotés visibles dans l'aperçu caméra.
5. Cochez **Afficher la détection** et réglez la **sensibilité** : seuls les joueurs doivent apparaître en vert.

Si les mouvements sont inversés (rétro-projection, caméra en face), utilisez les options **Miroir**.

## Raccourcis

| Touche | Action |
| --- | --- |
| `M` / `Échap` | Menu |
| `C` | Caméra & calibration |
| `F` | Plein écran |
| `S` | Basculer sol / mur |
| `D` | Afficher la détection |
| `←` `→` | Effet précédent / suivant |

La souris et le tactile simulent un mouvement : pratique pour tester sans caméra.

## Effets

Eau vive, Feuilles d'automne, Bulles, Peinture de lumière, Chasse aux étoiles, Tape-taupes, Foot de lumière,
Air hockey, Raquettes de lumière, Curling,
Briques de lumière, Le chat et le sapin,
Patinoire (sol et mur), Étang aux poissons et Le sol est de la lave, Saute-dalles (sol uniquement).

## Sol ou mur

Le sélecteur **Projection sur : Sol / Mur** (menu, réglages ou touche `S`) change trois choses :

- les effets proposés : ceux pensés pour être vus du dessus ne sont listés qu'au sol ;
- le comportement de certains effets : au mur, les bulles montent et les feuilles bousculées tombent ;
- la calibration : coins, sensibilité, rémanence et miroirs sont mémorisés séparément pour chaque surface.

## Jeux qui ne suivent que les mains

Dans Tape-taupes, Foot de lumière, Air hockey, Raquettes de lumière, Curling, Briques de lumière, Le chat
et le sapin et Patinoire, seules les mains (en pratique : la main et le bras) commandent le jeu. Le reste du
corps est ignoré, pour qu'un joueur qui marche ou se penche ne déclenche rien.

La caméra ne voit que ce qui bouge ; le tri se fait donc par silhouette en mouvement :

- un joueur immobile qui tend ou agite le bras : tout ce qui bouge est pris en compte ;
- un joueur dont tout le corps bouge : seul ce qui dépasse nettement sur les côtés, au-dessus des jambes,
  est retenu, c'est-à-dire un bras tendu. Bras le long du corps, rien n'est détecté.

Le plus fiable est donc de rester en place et de jouer bras tendu. Deux limites : une jambe qui bouge seule,
le reste du corps étant immobile, est prise pour un bras ; et un bras levé droit au-dessus de la tête pendant
que l'on marche n'est pas reconnu. Cela suppose une caméra tenue à l'endroit. Avec l'affichage de la
détection (`D`), les cellules retenues comme mains apparaissent en bleu clair, le reste en vert.

## Tape-taupes

Des taupes sortent de leurs trous pendant 45 secondes : il faut les taper (du pied au sol, de la main au mur)
avant qu'elles ne replongent. Une taupe vaut 1 point, une taupe dorée, plus rare et plus furtive, en vaut 3.
La partie accélère : les taupes restent de moins en moins longtemps et sortent jusqu'à trois à la fois.
Une taupe ne peut être tapée qu'une fois complètement sortie, ce qui évite qu'un joueur déjà en mouvement
sur le trou marque sans l'avoir vue.

## Foot de lumière

Deux équipes, les Bleus et les Orange, se disputent un ballon lumineux. Chaque équipe défend le but de sa
couleur, placé sur un petit côté de l'image. On pousse le ballon en bougeant juste à côté de lui : il part
à l'opposé du mouvement. Il rebondit sur les bords et ralentit tout seul. Après un but, le ballon revient
au centre et palpite un instant avant d'être de nouveau jouable. La première équipe à 5 buts gagne le match.

## Air hockey

Deux camps, les Rouges et les Bleus, chacun dans sa moitié de table avec un maillet lumineux. Le maillet
suit le joueur qui bouge dans sa moitié : s'ils sont plusieurs, il reste avec celui qu'il suit déjà, et
rejoint un autre joueur quand le premier s'immobilise. Il ne franchit pas la ligne médiane. Le palet glisse
presque sans frottement, rebondit sur les bandes et part d'autant plus vite que le maillet le frappe fort.
Après un but, l'engagement revient au camp qui a encaissé. La première équipe à 7 buts gagne la partie.
Les mouvements tout près du palet sont ignorés, pour que le maillet ne soit pas attiré par le palet projeté.

## Raquettes de lumière

Deux camps, les Verts et les Roses, chacun avec une raquette qui glisse le long de son petit côté de l'image.
La raquette suit le joueur qui bouge dans son camp (le tiers de l'image de son côté) ; s'ils sont plusieurs,
elle reste avec celui qu'elle suit déjà. La balle rebondit sur les grands côtés et repart d'autant plus en
biais qu'elle touche la raquette près de son extrémité. Elle accélère un peu à chaque renvoi. Une balle qui
passe derrière une raquette donne un point à l'adversaire, puis repart du centre vers le camp qui vient de
perdre le point. La première équipe à 7 points gagne. Un camp resté vide 5 secondes est joué par
l'ordinateur (sa raquette pâlit) : on peut donc jouer seul. Comme à l'air hockey, les mouvements tout près
de la balle sont ignorés.

## Curling

Un duel pour deux joueurs, le rouge et le jaune, qui lancent chacun 4 pierres par manche, à tour de rôle,
vers la maison (la cible) située à l'autre bout de la piste. La zone de lancer prend la couleur du joueur
dont c'est le tour : on s'y place pour choisir la ligne, la pierre se met en face du joueur, puis part toute seule après un compte
à rebours de 3 secondes (au bout de 6 secondes sans personne, elle part quand même). Tous les lancers ont à
peu près la même force, trop faible pour atteindre la maison : il faut **balayer**, c'est-à-dire bouger dans
la zone claire juste devant la pierre. Elle glisse alors plus loin, et dévie doucement du côté où l'on
balaie. Balayer sans s'arrêter l'emmène au-delà du centre : tout l'art est de s'arrêter à temps. Les pierres
se percutent et se chassent ; celle qui touche un bord ou dépasse le fond de la piste est retirée.
Quand les 8 pierres sont jouées, le joueur dont une pierre est la plus proche du centre marque un point par
pierre mieux placée que la meilleure pierre adverse (ces pierres sont entourées d'un cercle blanc pendant
le jeu). Le joueur qui marque commence la manche suivante, l'autre a donc la dernière pierre. La partie se
joue en 3 manches.

## Briques de lumière

Des briques de quatre cases tombent dans un puits de 8 colonnes : une ligne entièrement remplie disparaît.
Le puits n'est pas sensible au mouvement. On joue sur quatre grandes dalles placées autour : **Gauche** et
**Droite** déplacent la brique d'une colonne (et répètent tant qu'on continue de bouger dessus), **Tourner**
la fait pivoter, **Lâcher** la fait tomber d'un coup à l'endroit indiqué par son contour. Pour lâcher une
seconde brique, il faut d'abord s'immobiliser ou quitter la dalle. On peut se répartir les dalles à plusieurs.
Une, deux, trois ou quatre lignes d'un coup valent 100, 300, 500 ou 800 points, multipliés par le niveau ;
le niveau monte toutes les 5 lignes et les briques tombent plus vite. La partie s'arrête quand la pile
atteint le haut du puits.

## Le chat et le sapin

Un chat se promène dans le sapin de Noël et donne des coups de patte aux boules, qui tombent. En bas, deux
souris portent un panier : il suit le joueur qui bouge dans le bas de l'image (les 40 % inférieurs) et doit
se trouver sous la boule quand elle arrive. Les boules rouges valent 1 point, les bleues 3, les violettes 5
et les dorées, les plus rares, 10. Une boule qui touche le sol se casse et coûte une vie ; la partie
s'arrête à la troisième boule cassée. Plus le panier se remplit, plus le chat est rapide et pressé, et plus
les boules tombent vite. Les mouvements tout près d'une boule qui tombe sont ignorés.

## Patinoire

La glace défile sans fin vers la gauche. Un patineur à bonnet jaune, entouré d'un cercle jaune, suit le
joueur partout sur l'image : c'est lui qu'il faut garder à l'abri. Tout arrive par la droite, à une hauteur
tirée au hasard :

- les **patineurs**, qui filent à peu près droit ;
- la **surfaceuse**, lente mais très encombrante ;
- les **pingouins**, qui glissent sur le ventre presque deux fois plus vite que le reste ;
- les **hockeyeurs**, qui lèvent parfois leur crosse puis tirent un palet rapide vers le joueur ;
- les **patineuses artistiques**, qui avancent en grandes boucles sur toute la hauteur de la piste.

Le score est la durée tenue sans choc. La vitesse augmente régulièrement (elle double en 50 secondes, jusqu'à
deux fois et demie celle du départ) et les obstacles se rapprochent. Au premier choc, le patineur tombe,
la durée est affichée avec le record, et l'on repart de zéro au bout de 5 secondes. Les mouvements vus sur
les obstacles eux-mêmes sont ignorés, pour que le patineur ne soit pas attiré par ce qui est projeté.

## Le sol est de la lave

Une manche alterne une phase calme (compte à rebours, de nouvelles pierres émergent) et 12 secondes de lave.
Poser le pied hors des pierres coûte une vie (3 vies). Seuls les pieds comptent : pour chaque silhouette
détectée, le jeu ne retient que sa partie la plus basse dans l'image caméra, là où le corps touche le sol.
Le buste ou un bras qui dépasse au-dessus de la lave ne brûle donc pas. Cela suppose une caméra tenue à
l'endroit ; avec l'affichage de la détection (`D`), les pieds reconnus apparaissent en rouge. Chaque manche réussie fait monter le niveau :
pierres moins nombreuses et plus petites, puis, dès le niveau 2, des pierres qui clignotent avant de couler.
La détection repose sur le mouvement : rester parfaitement immobile dans la lave n'est pas pénalisé.

## Saute-dalles

Le sol est un damier de dalles vertes. On se place sur le bord gauche (bande blanche) : après un compte à
rebours de 3 secondes, une ligne de dalles rouges part du bord droit et traverse l'image, une colonne à la
fois. Il faut rejoindre le bord droit (bande à damier) en sautant par-dessus, sans poser le pied sur du
rouge. Une fois arrivé, on repart dans l'autre sens : la ligne vient alors de la gauche. Les colonnes de
départ et d'arrivée ne deviennent jamais rouges. Il faut partir après le signal : une traversée faite
pendant le compte à rebours ne compte pas. Tant que personne n'est arrivé, le motif recommence.

Chaque traversée fait monter d'un niveau, avec un motif plus compliqué et un rythme un peu plus rapide :
une ligne, deux lignes, une ligne épaisse de deux dalles, une diagonale, un chevron, une ligne croisée par
une autre qui descend, deux lignes en tenaille, un damier qui clignote, puis une pluie de dalles isolées
(orange un temps avant de virer au rouge). Au-delà du niveau 10, les motifs sont tirés au sort.

Poser le pied sur du rouge coûte une vie (3 vies), suivie de 2 secondes d'immunité. Comme pour la lave,
seuls les pieds comptent et la détection repose sur le mouvement. Une dalle qui change de couleur est vue
par la caméra comme un mouvement : elle n'est donc dangereuse qu'un instant après être devenue rouge, délai
qui s'allonge avec le réglage de rémanence. En contrepartie, la dalle que la ligne vient de quitter reste
rouge pendant ce même délai : on ne peut pas passer en marchant juste derrière la ligne.

## Limites connues

La détection compare deux images successives d'une webcam ordinaire. La caméra voit donc aussi l'image projetée :
un effet très animé peut se déclencher tout seul. Pour limiter cela :

- baissez la sensibilité jusqu'à ce que l'écran de détection reste vide sans personne ;
- gardez un peu de lumière ambiante (la projection paraît moins contrastée à la caméra) ;
- désactivez l'exposition automatique de la webcam si elle le permet ;
- idéalement, utilisez une caméra infrarouge (avec éclairage IR) : elle ne voit pas la projection.

## Ajouter un effet

Créez `js/effects/mon-effet.js`, ajoutez la balise `<script>` correspondante dans `index.html` :

```js
FLP.register({
  id: 'mon-effet', name: 'Mon effet', desc: 'Description', icon: '✨', colors: ['#444', '#111'],
  // surfaces: ['sol'],           // facultatif : réserver l'effet au sol ou au mur
  // hands: true,                // facultatif : ne recevoir que les mouvements des mains
  create(w, h, { surface }) {   // surface vaut 'sol' ou 'mur'
    return {
      update(dt, motion) {
        // motion.sample(nx, ny)   -> activité 0..1 à une position normalisée
        // motion.forEachHit(fn)   -> fn(nx, ny) pour chaque cellule en mouvement sur cette image
        // motion.gradient(nx, ny, out) -> direction de la zone la plus active
      },
      draw(ctx, w, h) { /* dessin Canvas 2D */ },
    };
  },
});
```
