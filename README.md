# Lumière Libre

Projection interactive libre et gratuite : un vidéoprojecteur, une webcam, un navigateur.
Les effets projetés au sol (ou au mur) réagissent aux mouvements des personnes.

Aucune installation, aucun compte, aucune connexion : tout tourne en local dans le navigateur. Les
bibliothèques utilisées (reconnaissance de pose) sont fournies dans le dossier `vendor/`.

## Lancer

- **macOS** : double-cliquez sur `start.command` (la première fois : clic droit → Ouvrir).
- **Autre** : `python3 -m http.server 8765` dans ce dossier, puis ouvrez <http://localhost:8765>.

Il faut passer par `localhost` (ou https) : les navigateurs refusent la caméra sur une page ouverte en `file://`.
Chrome ou Edge recommandés.

## Android

Le dossier `apk/` contient `lumierelibre.apk` : tout le projet dans une application Android, pour une
tablette, un téléphone, un boîtier TV ou un vidéoprojecteur sous Android 7 ou plus récent. L'application
affiche la même page en plein écran, sans serveur ni connexion.

- **Installer** : copiez `apk/lumierelibre.apk` sur l'appareil et ouvrez-le, en autorisant l'installation
  d'applications de source inconnue ; ou, par USB, `adb install -r apk/lumierelibre.apk`. Au premier
  lancement, Android demande l'accès à la caméra.
- **Utiliser** : la touche **Retour** remplace `Échap` (menu, réglages), et deux appuis rapprochés quittent
  l'application. Sur un écran tactile, un appui fait apparaître les boutons Menu et Réglages pendant un effet.
- **Refabriquer l'APK** après une modification du projet : `apk/build.sh --sync`.

La caméra est celle de l'appareil, ou une webcam USB si l'appareil la gère. La reconnaissance de pose
demande un appareil assez puissant. Les détails sont dans [`apk/README.md`](apk/README.md).

## Installation matérielle

1. Branchez le vidéoprojecteur et pointez-le vers le sol ou le mur.
2. Placez la webcam près du projecteur, de façon à ce qu'elle voie toute l'image projetée. Pour les jeux au
   sol, elle doit aussi voir **les joueurs en entier, tête comprise**, où qu'ils se tiennent sur l'image :
   l'image projetée doit donc occuper le bas du champ de la caméra, son bord le plus proche tout en bas de
   l'aperçu, avec au-dessus la place d'un joueur debout, et 20 % de marge sur les côtés. Comptez que
   l'image projetée n'occupe guère plus d'un tiers de la hauteur de l'aperçu et la moitié de sa largeur.
   Sinon, le panneau de réglages le signale : il mesure la taille des joueurs que le modèle a vus, trace
   dans l'aperçu une ligne orange en pointillés sous laquelle doit se trouver toute l'image projetée, et
   dit s'il suffit d'incliner la caméra ou s'il faut l'éloigner, et de combien. Si ce cadrage est
   impossible, les joueurs coupés par le cadre sont suivis par un second modèle, plus lent et un peu moins
   précis (voir « Joueurs coupés par le cadre »).
3. Ouvrez la page sur l'écran du projecteur, passez en plein écran (`F`).
4. Ouvrez **Caméra & calibration** (`C`), cochez **Afficher la mire**, puis faites glisser les poignées 1 à 4
   sur les quatre coins numérotés visibles dans l'aperçu caméra.
5. Cochez **Afficher la détection** et réglez la **sensibilité** : seuls les joueurs doivent apparaître en vert.

Le **format de l'image projetée** se choisit dans ce panneau : tout l'écran (par défaut), 16:9, 16:10 ou
4:3. L'image est alors la plus grande possible dans ce format, centrée, avec des bandes noires. La mire suit
ce format : refaites la calibration des coins après un changement.

Le **format de la caméra** (16:9, 16:10 ou 4:3) se choisit dans le même panneau, pour l'accorder à celui de
l'écran projeté ; le format réellement obtenu s'affiche sous l'aperçu. La plupart des webcams ont un capteur
16:9 : les autres formats rognent les côtés de l'image. Après un changement de format, refaites la
calibration des coins.

Si les mouvements sont inversés (rétro-projection, caméra en face), utilisez les options **Miroir**.

## Raccourcis

| Touche | Action |
| --- | --- |
| `M` / `Échap` | Menu |
| `C` | Caméra & calibration |
| `F` | Plein écran |
| `S` | Basculer sol / mur |
| `D` | Afficher la détection |
| `P` | Afficher le point rouge de visée |
| `O` | Prendre la souris pour un mouvement (essai sans caméra) : marche / arrêt |
| `J` | Enregistrer le journal de la reconnaissance de pose (diagnostic) |
| `←` `→` | Effet précédent / suivant |

Sur un écran tactile, le doigt simule un mouvement : pratique pour tester sans caméra. La souris, elle,
n'est pas prise pour un mouvement, une main ou un pied, sauf si on le demande pour un essai : touche `O`,
ou case **Souris** des réglages. Ce choix n'est pas mémorisé : la souris est de nouveau ignorée au
prochain lancement.

## Effets

Eau vive, Feuilles d'automne, Bulles, Peinture de lumière, Chasse aux étoiles, Tape-taupes, Foot de lumière,
Air hockey, Raquettes de lumière, Curling,
Briques de lumière, Le chat et le sapin, La hotte du Père Noël,
Patinoire, La guirlande en panne (sol et mur), Le gnome et les ballons, Les gnomes et les ballons en duo (mur uniquement), Étang aux poissons et Le sol est de la lave, Saute-dalles, La montre, Traces dans la neige, Le traîneau du Père Noël, Les rennes égarés (sol uniquement).

## Sol ou mur

Le sélecteur **Projection sur : Sol / Mur** (menu, réglages ou touche `S`) change trois choses :

- les effets proposés : ceux pensés pour être vus du dessus ne sont listés qu'au sol ;
- le comportement de certains effets : au mur, les bulles montent et les feuilles bousculées tombent ;
- la calibration : coins, sensibilité, rémanence et miroirs sont mémorisés séparément pour chaque surface.

## Mains au mur, pieds au sol

Dans les jeux (Bulles, Chasse aux étoiles, Tape-taupes, Foot de lumière, Air hockey, Raquettes de lumière, Curling, Briques de lumière,
Le chat et le sapin, La hotte du Père Noël, Le gnome et les ballons, Patinoire, Le sol est de la lave, Saute-dalles, La montre,
La guirlande en panne, Le traîneau du Père Noël, Les rennes égarés), le reste du corps est ignoré : on joue
avec les **mains** quand on projette au mur, avec les **pieds** quand on projette au sol. Les effets
d'ambiance (eau, feuilles, peinture, étang, neige) réagissent toujours à tout le corps.

Pour cela, un modèle de **reconnaissance de pose** (MediaPipe, embarqué dans `vendor/mediapipe`) repère
dans l'image de la caméra les poignets et les chevilles de 4 personnes au plus. Chaque main ou pied visible
agit là où la caméra le voit sur l'image projetée, qu'il bouge ou non, et la projection elle-même ne peut
plus être prise pour un joueur. Le modèle se charge au premier jeu lancé (une vingtaine de Mo, lus sur le
disque) ; son état est indiqué dans **Caméra & calibration**, avec la durée et la cadence des analyses.
Pendant un jeu, l'aperçu caméra de ce panneau montre le squelette vu par le modèle : vert pour les points
bien visibles, orange pour les douteux, rouge pour ceux qu'il devine. Chaque main et chaque pied y est un
seul point, plus gros, placé là où le jeu le situe (pour un pied : entre le talon et la pointe, qui touchent
le sol, plutôt qu'à la cheville, que la caméra voit se projeter plus loin), avec son pourcentage de confiance (en rouge, le jeu
l'ignore). Avec l'affichage de la détection (`D`), un
cercle blanc entoure chaque main ou pied suivi (en pointillés s'il vient d'être perdu de vue), les cellules actives sont en bleu clair (mains) ou en
rouge (pieds), et une ligne en bas de l'image dit ce qui commande le jeu : la reconnaissance de pose (avec le
nombre de personnes vues) ou le mouvement seul (avec la raison).

Si un seul de deux joueurs est reconnu, l'option **Deux joueurs : analyser l'image en deux moitiés**
(réglages, à l'essai) présente l'image au modèle en deux moitiés, gauche et droite, qui se recouvrent
largement : chaque joueur y apparaît plus grand que dans l'image entière, et chaque moitié a son propre
modèle. Un joueur visible dans les deux moitiés n'est analysé que dans une seule. Dans l'aperçu caméra,
ces moitiés sont encadrées en pointillés (jaune à gauche, violet à droite). L'option est plus lente, et
moins bonne pour un joueur très près de la caméra, que les moitiés coupent.

### Joueurs coupés par le cadre

Le modèle de MediaPipe cherche d'abord un tronc, puis place les membres : un joueur dont les épaules
sortent du champ de la caméra n'est presque jamais reconnu. Essayé sur des photos coupées de plus en plus
bas, il ne situe plus aucune cheville une fois l'image coupée aux hanches.

L'option **Joueurs coupés par le cadre : les suivre avec un second modèle** (réglages, cochée par défaut)
fait donc tourner à côté de lui un second modèle, YOLO11n-pose (`vendor/yolo`, exécuté par ONNX Runtime
Web, `vendor/onnxruntime`), qui repère chaque personne d'un seul coup : sur les mêmes photos, il situe
les chevilles aussi souvent avec les genoux seuls qu'avec le corps entier, et les poignets avec le buste
seul.

- Un joueur vu en entier reste suivi par MediaPipe, plus rapide et plus précis. Le second modèle ne suit
  que les joueurs que MediaPipe ne situe pas ; il passe alors en continu, et sinon une fois par seconde,
  à la recherche d'un autre joueur coupé par le cadre.
- Il ne donne ni le talon ni la pointe du pied : le pied est placé dans le prolongement du tibia, un peu
  sous la cheville. Il ne donne pas non plus la hauteur des pieds : un pied est tenu pour posé dès qu'il
  ne bouge presque plus, même levé.
- Il est plus lent (une analyse en 0,1 à 0,2 s sur un ordinateur portable) : ses suivis sont prolongés un
  peu plus longtemps entre deux analyses, et les gestes rapides sont moins bien suivis.
- Il calcule sur la carte graphique quand le navigateur le permet (WebGPU : Chrome et Edge récents),
  sinon sur le processeur, bien plus lentement. Les réglages indiquent où se fait le calcul et la durée
  d'une analyse.
- Son calcul se fait dans un fil d'exécution séparé (`js/pose2-worker.js`), pour ne pas figer l'affichage :
  fait dans la page, il divisait par deux la cadence des images. Si ce fil ne peut pas être créé, le calcul
  retombe dans la page ; les réglages le signalent, et mieux vaut alors décocher l'option si l'affichage
  saccade. Tant que ce modèle suit les joueurs et que MediaPipe ne voit personne, MediaPipe ne repasse
  que deux fois par seconde.
- Dans l'aperçu caméra, ses squelettes n'ont pas de visage détaillé ni de doigts. Dans le journal
  (touche `J`), ses analyses portent la marque `y: 1`.
- Le modèle se charge au premier jeu lancé (une trentaine de Mo de plus, lus sur le disque).

Chaque main et chaque pied est suivi d'une analyse à la suivante : sa position est lissée (elle ne tremble
pas au repos, sans prendre de retard dans les gestes rapides), elle est prolongée sur sa lancée entre deux
analyses et pendant un cinquième de seconde si le modèle la perd de vue, et tout le trajet parcouru depuis
l'image précédente compte, pour qu'un geste rapide ne saute pas par-dessus une cible. Une main doit être
bien visible pour être prise en compte, mais elle reste suivie tant qu'elle est à peu près visible.

Pour viser plus facilement, l'option **Afficher un point rouge sur chaque main ou pied suivi** (réglages, ou
touche `P`) projette un petit point rouge à l'endroit exact où le jeu situe chaque main ou pied. Il
n'apparaît que lorsque la reconnaissance de pose commande le jeu.

À savoir :

- un pied levé ou une main tendue n'est pas *sur* la surface : il agit à l'endroit où la caméra le voit
  se détacher sur l'image, donc un peu plus loin que son aplomb si la caméra est de biais ;
- la caméra ne voit pas la hauteur : un pied qui enjambe un obstacle passe « au-dessus » de lui dans l'image.
  Dans les jeux où il ne faut pas marcher quelque part (Le sol est de la lave, Saute-dalles, La montre),
  seuls les **pieds posés** comptent donc : ceux qui n'ont presque pas bougé depuis un dixième de seconde,
  et que le squelette en trois dimensions du modèle ne montre pas plus hauts que l'autre pied (une dizaine
  de centimètres pour un adulte). Un pied levé ne compte donc pas, même tenu immobile en l'air.
  Avec l'affichage de la détection, ils sont cerclés de jaune, les pieds en mouvement de blanc ;
- le modèle reconnaît mieux une personne vue en entier, assez grande dans l'image et correctement éclairée.
  Une personne dont les épaules sortent du champ de la caméra n'est presque jamais reconnue par le
  premier modèle : le second prend alors le relais (voir « Joueurs coupés par le cadre »). Le panneau
  **Caméra & calibration** indique, pendant un jeu, dans quelle part des analyses les mains ou les pieds
  ont été situés : visez plus de 90 % ;
- il demande un ordinateur avec accélération graphique pour rester fluide.

Si le modèle ne se charge pas, s'il ne situe pas assez souvent les mains ou les pieds (moins de 60 % des
analyses récentes pour prendre les commandes, moins de 30 % pour les garder), ou si l'on décoche **Suivre les mains et les pieds par reconnaissance de
pose** dans les réglages, les jeux se rabattent sur un tri du mouvement, moins précis : pour les pieds, la
partie la plus basse de chaque silhouette en mouvement ; pour les mains, ce qui dépasse sur les côtés d'un
corps en mouvement, ou tout ce qui bouge quand le reste du corps est immobile. Dans ce mode, seul ce qui
bouge est vu, et la caméra doit être tenue à l'endroit.

Toujours dans ce mode, la caméra voit aussi bouger l'objet projeté qui suit le joueur (maillet, raquette,
panier, patineur). Ce reflet est ignoré tant que l'objet se déplace, sans quoi il le retiendrait sur place.
En contrepartie, un joueur placé exactement sur l'objet ne le fait repartir qu'après un court arrêt.

## Tape-taupes

Des taupes sortent de leurs trous pendant 1 minute : il faut les taper (du pied au sol, de la main au mur)
avant qu'elles ne replongent. Une taupe vaut 1 point, une taupe dorée, plus rare et plus furtive, en vaut 3.
Une fois sur cinq, ce n'est pas une taupe qui sort mais une licorne ou un T-rex : les taper fait perdre
2 points (le score ne descend pas sous zéro), il faut donc les laisser replonger.
Une taupe tapée reste un instant sonnée, des étoiles autour de la tête, avant de replonger.
Les images des taupes, de la licorne et du T-rex sont dans `img/` (fond transparent) ; si elles manquent,
le jeu les dessine lui-même. La licorne (`img/licorne.webp`) et le T-rex (`img/t-rex.webp`) sont des images
libres de droits : seuls la tête et le haut du corps dépassent du trou.
La partie accélère : les animaux restent de moins en moins longtemps et sortent jusqu'à trois à la fois.
Une taupe ne peut être tapée qu'une fois complètement sortie, et il faut arriver sur elle : une main ou un
pied resté posé sur le trou ne marque pas.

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
Les mouvements tout près du palet, et le long du chemin qu'il vient de parcourir, sont ignorés : la caméra
voit le palet projeté avec un peu de retard, et c'est lui qui entraînerait sinon le maillet.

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

Un chaton se promène dans le sapin de Noël et donne des coups de patte aux boules, qui tombent. Il court
d'une boule à l'autre, puis s'arrête et regarde les joueurs. En bas, deux souris portent un panier : il suit
le joueur qui bouge dans le bas de l'image (les 40 % inférieurs) et doit se trouver sous la boule quand elle
arrive. Les boules rouges valent 1 point, les bleues 3, les argentées 5 et les dorées, les plus rares, 10.
Une boule qui touche le sol se casse et coûte une vie ; la partie s'arrête à la cinquième boule cassée. Plus
le panier se remplit, plus le chat est rapide et pressé, et plus les boules tombent vite. Les mouvements
tout près d'une boule qui tombe sont ignorés.

Le sapin, le chaton, les boules et les souris avec leur panier sont des images de `img/`, sur fond
transparent. `img/chaton.webp` réunit neuf poses du chaton : assis de face, et en course dans huit
directions (gauche, droite, haut, bas et les quatre diagonales) ; il prend celle qui correspond à sa course,
et plonge vers la boule pour le coup de patte. `img/souris.webp` réunit trois poses des souris : à l'arrêt,
puis déplaçant le panier vers la droite ou vers la gauche. Ces deux images sont libres de droits. Si elles
manquent, le jeu les dessine lui-même. Le sapin est affiché sans décor, sur fond sombre : l'image projetée
reste peu lumineuse, ce qui aide la caméra à distinguer les joueurs.

## La hotte du Père Noël

De chaque côté de l'image, trois lutins de profil lancent des jouets, qui retombent en cloche vers le sol :
il faut surveiller les deux côtés à la fois. Un lutin qui va lancer tient le jouet dans ses mains, accroupi,
puis tend les bras. En haut à droite, la liste
au Père Noël montre en dessins les jouets à trouver ; au milieu, au sol, sa hotte attend. Les joueurs sont
les lutins chargés de la remplir, seul ou à deux : il faut attraper au vol (de la main au mur, du pied au
sol) les jouets de la liste, dans n'importe quel ordre. Un jouet attrapé file dans la hotte et il est coché
sur la liste. Un jouet de la liste qui touche le sol n'est pas perdu : les lutins le relanceront.

Attraper un jouet qui n'est pas sur la liste coûte une vie, représentée par une canne à sucre : la tête du
Grinch sort alors de la hotte, sourit, puis éclate de rire (`img/grinch.webp` et `snd/riregrinch.mp3`),
pendant que les jouets continuent de tomber. On démarre
avec 5 cannes, communes à tous les joueurs ; après une erreur, on ne peut plus se tromper pendant une
seconde et demie. Un jouet déjà coché, attrapé une seconde fois, disparaît sans rien coûter. Rien ne
s'attrape tout près des lutins, sur les bords gauche et droit de l'image.

Quand toute la liste est dans la hotte, le Père Noël lance un joyeux « Ho ho ho ! » (l'enregistrement
`snd/hohoho.mp3` ; s'il manque, un carillon le remplace), des étoiles jaillissent
de la hotte en feu d'artifice, les lutins gagnent un cookie (affiché sous les cannes à sucre) et une nouvelle
liste apparaît. Les listes s'allongent (3 jouets, puis 4 après 2 cookies et 5 après 5 cookies) et les lutins
lancent de plus en plus vite. La partie s'arrête à la dernière canne perdue ; le score est le nombre de cookies.

Le décor est l'atelier des lutins (`img/atelier.jpg`), assombri pour que les jouets et la liste restent bien
lisibles ; s'il manque, le jeu garde un ciel étoilé.
La hotte est l'image `img/hotte.webp` (fond transparent) ; si elle manque, le jeu la dessine lui-même.
Les lutins viennent de la planche `img/lutins.webp` (fond transparent) : six lutins, un par colonne, trois
tournés vers la droite pour le côté gauche de l'image et trois tournés vers la gauche pour le côté droit,
chacun dans les trois poses du lancer (une par rangée). Leur ordre est tiré au sort à chaque lancement du
jeu ; si la planche manque, le jeu dessine ses propres lutins. `img/grinch.webp` aligne les trois têtes du
Grinch, du sourire au fou rire. Ces images sont libres de droits.

Ce jeu est fait pour la reconnaissance de pose. Sans elle, la caméra peut prendre un jouet projeté qui
tombe pour un mouvement : baissez alors la sensibilité.

## Le gnome et les ballons

Des ballons rouges, bleus, verts, jaunes, noirs et arc-en-ciel volent au hasard dans le haut de l'image.
Au sol, un gnome de jardin essaie de les percer avec son arc. Le jeu se joue au mur, avec les deux mains :

- la **main gauche vise** : la flèche part de l'arc du gnome vers cette main, et une ligne en pointillés
  montre sa trajectoire ;
- la **main droite tire** : il suffit de la remuer. Le gnome décoche une flèche, puis en reprend une
  (deux flèches par seconde au plus).

Chaque ballon de couleur percé vaut 1 point, et la flèche s'arrête au premier ballon qu'elle touche. Deux difficultés
sont là dès le début :

- un ballon **noir** doit être percé deux fois : à la première flèche, il devient gris, sans rien rapporter ;
  la seconde le fait éclater, et il rapporte alors 3 points ;
- un ballon **arc-en-ciel** percé fait perdre 1 point (le score ne descend pas sous zéro) : il faut tirer
  à côté, ou attendre qu'il s'écarte.

La partie dure 1 minute ; les ballons vont un peu plus vite vers la fin. Un ballon que personne ne perce
finit par s'envoler, et un autre le remplace. Le score et le record s'affichent à la fin, puis une nouvelle
partie démarre.

**En duo** (« Les gnomes et les ballons (duo) » dans le menu), deux joueurs font équipe, chacun avec son
gnome : l'un au milieu de la moitié gauche de l'image, l'autre au milieu de la moitié droite. Chaque gnome
obéit aux mains vues dans sa moitié, mais tire sur toute l'image, et les deux marquent pour le même score.
Un gnome garde la main gauche qu'il suit, même si elle passe un instant de l'autre côté. Il y a un peu
plus de ballons (11 au lieu de 8). Sans la reconnaissance de pose, chaque joueur a sa dalle « TIR », dans
le coin de son côté.

Le gnome est vu de dos, comme le joueur face au mur. Il lève l'arc dès qu'une main gauche vise, se tourne
du côté où l'on vise (vers le haut à gauche, droit vers le haut, ou vers le haut à droite), lâche la corde
au tir, et repose l'arc quand plus personne ne vise. Ses poses s'enchaînent par un fondu très bref.
Les flèches partent de la main qui tient l'arc : on ne voit une flèche qu'à partir du tir, à mesure
qu'elle quitte l'arc.

Les ballons (`img/ballons.png`, sept ballons), les gnomes et la flèche (`img/fleche.png`) sont des images
sur fond transparent. `img/gnomejoueur1.png` (bonnet rouge) est le gnome du jeu à un joueur et celui de
gauche en duo, `img/gnomejoueur2.png` (bonnet bleu) celui de droite en duo : chaque planche a trois rangées
de sept poses, une rangée par direction de tir, de l'arc au repos au lâcher de la corde. Le décor est le
pré de `img/paysage.jpg`, un peu assombri. Si elles manquent, le jeu les dessine lui-même, sous un ciel de nuit.

Ce jeu a besoin de la reconnaissance de pose : c'est elle qui distingue la main gauche de la main droite
(celles du joueur, qu'il soit vu de face ou de dos). S'il y a plusieurs joueurs, le gnome suit la première
main gauche vue, et n'importe quelle main droite tire. Sans la reconnaissance de pose, au doigt sur un écran tactile ou à la souris (touche `O`), on
vise là où l'on bouge et l'on tire en bougeant sur la dalle « TIR », en bas à droite.

## Patinoire

La glace défile sans fin vers la gauche. Un T-rex en costume de licorne, chaussé de patins et entouré d'un
cercle jaune, suit le joueur partout sur l'image : c'est lui qu'il faut garder à l'abri. Tout arrive par la droite, à une hauteur
tirée au hasard :

- les **patineurs**, qui filent à peu près droit ;
- la **surfaceuse**, lente mais très encombrante ;
- les **pingouins**, qui glissent sur le ventre presque deux fois plus vite que le reste ;
- les **hockeyeurs**, qui lèvent parfois leur crosse puis tirent un palet rapide vers le joueur ;
- les **patineuses artistiques**, qui avancent en grandes boucles sur toute la hauteur de la piste.

Les chocs se jouent au sol : chaque personnage occupe sur la glace une zone ovale autour de ses patins,
large comme son envergure, et il y a choc quand deux zones se touchent. On peut donc passer juste derrière
ou juste devant quelqu'un, même si les images se recouvrent à l'écran.

Le score est la durée tenue sans choc. La vitesse augmente régulièrement (elle double en 50 secondes, jusqu'à
deux fois et demie celle du départ) et les obstacles se rapprochent. Au premier choc, le patineur tombe,
la durée est affichée avec le record, et l'on repart de zéro au bout de 5 secondes. Les mouvements vus sur
les obstacles eux-mêmes sont ignorés, pour que le patineur ne soit pas attiré par ce qui est projeté.

La glace, le T-rex du joueur (dix poses), le patineur (douze poses), le hockeyeur (dix poses, de la glisse à la frappe), la patineuse (quatre
poses, pour sa pirouette), le pingouin, la surfaceuse et le palet sont des images de `img/` ; si elles
manquent, le jeu les dessine lui-même. La glace est légèrement voilée : moins elle est contrastée, moins la
caméra risque de prendre son défilement pour un mouvement.

## Le sol est de la lave

Une manche alterne une phase calme (compte à rebours, de nouvelles pierres émergent) et 12 secondes de lave.
Poser le pied hors des pierres coûte une vie (5 vies), suivie de 2 secondes d'immunité. Seuls les pieds
comptent (voir « Mains au mur, pieds au sol ») : le buste ou un bras qui dépasse au-dessus de la lave ne
brûle pas. Avec l'affichage de la détection (`D`), les pieds reconnus apparaissent en rouge. Chaque manche
réussie fait monter le niveau : pierres un peu plus petites et moins nombreuses (4, puis 3 dès le niveau 4), puis,
dès le niveau 2, des pierres qui clignotent avant de couler. Une pierre reste toujours assez large pour
les deux pieds d'un joueur.

Un pied brûle quand son point (le point rouge de visée, touche `P`) est hors de toute pierre, que ce pied
est posé, et qu'il y reste un court instant (0,15 s) : on peut sauter d'une pierre à l'autre, et se tenir
au bord d'une pierre, qui protège un peu au-delà de son contour.

Ce jeu a besoin de la reconnaissance de pose. Sans elle, la caméra ne voit que ce qui bouge, y compris la
lave projetée et les pierres qui émergent : la lave ne coûte alors aucune vie, et un message le signale
en bas de l'image. Les manches et les niveaux continuent de défiler.

## Saute-dalles

Le sol est un damier de dalles vertes. On se place sur le bord gauche (bande blanche) : après un compte à
rebours de 3 secondes, une ligne de dalles rouges part du bord droit et traverse l'image, une colonne à la
fois. Il faut rejoindre le bord droit (bande à damier) en sautant par-dessus, sans poser le pied sur du
rouge. Une fois arrivé, on repart dans l'autre sens : la ligne vient alors de la gauche. Les colonnes de
départ et d'arrivée ne deviennent jamais rouges. Il faut partir après le signal : une traversée faite
pendant le compte à rebours ne compte pas. Tant que personne n'est arrivé, le motif recommence.

À plusieurs, on joue en équipe : la traversée n'est validée que lorsque **tout le monde** est arrivé, sur
la colonne d'arrivée. Tant qu'un pied est vu ailleurs (un coéquipier encore en chemin ou
resté au départ, mais aussi un spectateur debout sur l'image), le message « Tout le monde doit arriver ! »
s'affiche et la ligne continue de passer. Les vies sont communes. Sans la reconnaissance de pose, seul un
pied qui bouge est vu : un coéquipier immobile n'est pas attendu.

Avec la reconnaissance de pose, le départ et l'arrivée se jugent sur le point exact de chaque pied, posé ou
non :

- le compte à rebours démarre dès qu'un pied est vu dans la zone de départ (la première colonne et la moitié
  de la suivante, ou juste derrière le bord de l'image) ;
- un joueur est arrivé quand son pied le plus avancé est sur la colonne d'arrivée (ou au-delà, s'il a dépassé
  le bord de l'image) et que l'autre ne traîne pas à plus de trois quarts de dalle derrière. On peut donc
  s'arrêter à cheval sur le bord de la colonne, et il n'est pas nécessaire de s'immobiliser ;
- la traversée est validée dès que tout le monde est resté ainsi un court instant (0,15 s) ;
- un joueur que le modèle perd de vue alors qu'il était à l'arrivée (il sort souvent du champ de la caméra à
  cet endroit) y reste compté un peu plus d'une demi-seconde ;
- la colonne d'arrivée s'éclaire dès qu'un joueur y est vu ;
- les pieds sortis de l'image par le haut ou le bas sont ignorés.

Il suffit d'avoir été vu en chemin après le signal, au départ ou sur le damier, pour que l'arrivée compte.
Sans la reconnaissance de pose, un pied vu à l'arrivée y est encore compté une demi-seconde : le joueur qui
s'y arrête, et que la caméra ne voit donc plus bouger, est validé quand même.

Chaque traversée fait monter d'un niveau, avec un motif plus compliqué et un rythme un peu plus rapide :
une ligne, deux lignes, trois lignes, une diagonale, un chevron, une ligne croisée par une autre qui
descend, deux lignes en tenaille, une ligne qui avance et recule, puis une pluie de dalles isolées (orange
un temps avant de virer au rouge). Au-delà du niveau 10, les motifs sont tirés au sort.

Une ligne ne fait jamais plus d'une dalle d'épaisseur. Quand plusieurs lignes se suivent, elles sont
séparées par cinq dalles vertes au moins (trois auparavant) : on a la place de se poser
entre deux sauts.

Poser le pied sur du rouge coûte une vie (5 vies), suivie de 2 secondes d'immunité. Comme pour la lave,
seuls les pieds comptent. Une dalle n'est dangereuse qu'un court instant après être devenue rouge (0,15 s,
le temps de réagir), et elle redevient verte dès que la ligne la quitte. Avec la reconnaissance de pose,
un pied est sur le rouge quand son point (le point rouge de visée, touche `P`) est dans une dalle rouge et
que ce pied est posé : on peut se poser tout contre une ligne, et un pied en l'air passe par-dessus.

Ce jeu a besoin de la reconnaissance de pose. Sans elle, la caméra ne voit que ce qui bouge : le joueur
qui saute par-dessus la ligne passerait pour un pied sur le rouge, et celui qui reste immobile dessus ne
serait pas vu. Les dalles rouges ne coûtent alors aucune vie, et un message le signale en bas de l'image.
Le départ, l'arrivée et les niveaux continuent de fonctionner, sur le mouvement seul.

## La montre

Une montre géante, ronde, sert de tapis de jeu : on monte sur le cadran, un compte à rebours de 3 secondes
démarre, puis les trois aiguilles se mettent à tourner. Elles vont à la même vitesse et partagent le cadran
en trois parts égales, à un tiers de tour l'une de l'autre. Le premier tour dure 15 secondes. Il faut
franchir chaque aiguille quand elle passe : un pied touché coûte une vie (3 vies), suivie de 2 secondes
d'immunité pendant lesquelles les aiguilles clignotent.

À chaque nouveau tour de l'aiguille des heures, toutes vont 20 % plus vite, jusqu'à deux fois et demie la
vitesse du départ (un tour en 6 secondes).

Le score est le temps tenu, affiché dans le guichet du cadran. Le temps ne compte que tant qu'il y a
quelqu'un sur la montre ; la partie est abandonnée après 15 secondes sans personne.

Seuls les pieds posés comptent : on peut sauter, mais aussi simplement enjamber l'aiguille, du moment
qu'aucun pied d'appui ne se trouve sur son passage. Ce jeu a besoin de la reconnaissance de pose. Sans
elle, la caméra ne voit que ce qui bouge et ne peut pas savoir si un pied est resté posé : les chocs ne
sont alors pas comptés, et un message le signale.

## Traces dans la neige

Un effet d'ambiance pour le sol : il est couvert de neige fraîche, où chaque passage laisse une trace. La
neige qui tombe la recouvre peu à peu, en une demi-minute environ. Des cadeaux sont enfouis dessous
(trois au plus à la fois) : on ne les voit qu'à travers les traces, et un bref scintillement trahit de
temps en temps leur place. Piétiner dessus un peu moins d'une seconde les déterre ; le compteur, en haut
à gauche, repart de zéro après une minute sans personne.

L'effet réagit à tout le corps et n'a pas besoin de la reconnaissance de pose. La neige est d'un blanc
bleuté assez doux : une image trop claire gêne la caméra.

## La guirlande en panne

Un jeu coopératif, au sol comme au mur. Une guirlande traverse l'image, ampoules éteintes. Une ampoule
s'allume quand on pose le pied (ou la main) dessus, reste allumée tant qu'on y reste, puis s'éteint
quelques secondes après qu'on l'a quittée (8 secondes à la première guirlande, 5 au plus court) : un arc
autour d'elle montre le temps qui lui reste, et elle pâlit avant de s'éteindre. Quand toutes brillent en
même temps, la guirlande est réparée, et une autre arrive, avec une ampoule de plus (de 5 à 10). Seul, on
y arrive en courant aux premières guirlandes ; ensuite, il faut se répartir.

Il n'y a ni vies ni chronomètre. Chaque ampoule joue sa note en s'allumant. Après 40 secondes sans
personne, on revient à la première guirlande.

Le jeu demande seulement de savoir qu'un pied ou une main est là : il convient à un suivi lent, et marche
aussi sans la reconnaissance de pose (seul ce qui bouge est alors vu : il faut remuer sur l'ampoule pour
la garder allumée). Une ampoule n'écoute rien pendant un court instant après s'être allumée ou éteinte :
la caméra prendrait sinon ce changement pour un mouvement.

## Le traîneau du Père Noël

Le sol est fait de grands toits de couleur, chacun avec sa cheminée au milieu : quatre, puis six à partir
du niveau 3. Chaque couleur a aussi son signe (●, ▲, ■, ★, ◆, ✚), pour qui distingue mal les couleurs. Le
traîneau va et vient dans le ciel, en haut de l'image, et lâche un cadeau pour un toit, annoncé par sa
couleur : il faut avoir un pied sur ce toit quand le cadeau arrive (un cercle marque la cheminée visée,
une jauge le temps qui reste). Un cadeau que personne n'attend est perdu et coûte une vie (5 vies,
communes à tous les joueurs).

À partir du niveau 2, le traîneau lâche parfois un morceau de charbon : il faut alors quitter le toit
annoncé, sinon c'est une vie de moins. Tous les quatre cadeaux livrés, le niveau monte : les toits changent
de couleur et les cadeaux tombent plus vite (de 3 secondes à 1,5). La partie s'arrête à la dernière vie ;
le score est le nombre de cadeaux livrés.

Le traîneau ne lâche rien tant que personne n'est sur les toits, et s'arrête après 8 secondes sans
personne. Les toits sont grands : il suffit de savoir sur lequel se trouvent les pieds, posés ou non, ce
qui convient à un suivi lent ou un peu décalé (joueurs coupés par le cadre). Les annonces s'affichent dans
le ciel, jamais sur les toits.

Sans la reconnaissance de pose, seul un pied qui bouge est vu : avoir bougé sur le toit dans la seconde
qui précède l'arrivée suffit. Dans ce cas, rien ne bouge sur les toits pendant la chute (le cadeau reste
dans le ciel et le cercle ne se resserre pas), pour que la caméra ne prenne pas le cadeau pour un joueur.

## Les rennes égarés

Un jeu coopératif pour le sol. La veille de Noël, les rennes se sont échappés dans la neige : il faut les
ramener à l'étable, sur le bord droit de l'image, avant minuit. Les rennes **fuient les pieds** : on ne les
touche pas, on les pousse devant soi en marchant vers eux, jusqu'à la barrière ouverte dans la clôture
(entre les deux lanternes). Un renne poussé vers la barrière la trouve tout seul ; une fois entré, il va à
son box, qui s'éclaire.

- Laissé tranquille, un renne broute, puis repart vagabonder, plutôt en s'éloignant de l'étable.
- Les rennes proches restent ensemble : on peut mener un petit troupeau.
- Le renne au **nez rouge** est plus craintif : il détale de plus loin et plus vite.
- Un renne acculé (dans un coin, contre la clôture) finit par filer entre les jambes vers le milieu du
  pré : mieux vaut le contourner que le serrer.

L'horloge, en haut, donne le temps qu'il reste avant minuit : 44 secondes pour les 3 rennes du premier
niveau (20 secondes, plus 8 par renne), et chaque renne rentré en rend 4. Elle ne tourne que s'il y a
quelqu'un dans le pré. Quand tous les rennes sont rentrés, le niveau monte : un renne de plus (de 3 à 8),
des rennes un peu plus vifs, une barrière plus étroite. À partir du niveau 3, des sapins (de 2 à 4) font
obstacle aux rennes, pas aux joueurs. À partir du niveau 5, un lutin farceur traverse parfois le pré vers
la barrière : s'il l'atteint, le dernier renne rentré ressort au galop. Il suffit de s'approcher du lutin
pour le chasser. À minuit, la partie s'arrête ; le score est le nombre de rennes rentrés. Après
40 secondes sans personne, on revient au premier niveau.

Le jeu demande seulement de savoir à peu près où sont les pieds, posés ou non : il convient à un suivi
lent ou un peu décalé (joueurs coupés par le cadre). Sans la reconnaissance de pose, seul un pied qui
bouge est vu, et la caméra voit aussi les rennes projetés : ce qui bouge sur un renne, ou là où il vient
de passer, est ignoré. Le joueur qui le suit marche justement là : les rennes le sentent alors de plus
loin. La neige est d'un bleu assez sombre, pour ne pas gêner la caméra.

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
  // limbs: true,                // facultatif : ne recevoir que les mains (au mur) ou les pieds (au sol)
  create(w, h, { surface }) {   // surface vaut 'sol' ou 'mur'
    return {
      update(dt, motion) {
        // motion.sample(nx, ny)   -> activité 0..1 à une position normalisée
        // motion.forEachHit(fn)   -> fn(nx, ny) pour chaque cellule en mouvement sur cette image
        // motion.gradient(nx, ny, out) -> direction de la zone la plus active
        // motion.tracked          -> avec `limbs: true` et la reconnaissance de pose : un objet
        //                            { id, x, y, vx, vy, side } par main ou pied (side 0 : gauche, 1 : droite)
      },
      draw(ctx, w, h) { /* dessin Canvas 2D */ },
    };
  },
});
```
