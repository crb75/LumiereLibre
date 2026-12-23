# Lumière Libre pour Android

Ce dossier fabrique `lumierelibre.apk` : tout le projet Lumière Libre dans une application Android, pour une
tablette, un téléphone, un boîtier TV ou un vidéoprojecteur sous Android (Android 7 ou plus récent).

L'application est une simple enveloppe : elle affiche en plein écran la page web du projet, recopiée telle
quelle dans `assets/www`. Rien n'est modifié dans le projet d'origine, et l'application ne se connecte
jamais au réseau.

## Fabriquer l'APK

1. Une seule fois : `./install-sdk.sh` installe le SDK Android (environ 300 Mo, dans `~/Library/Android/sdk`).
   Lancer ce script vaut acceptation des licences du SDK Android. Il faut aussi un JDK 17.
2. `./build.sh` fabrique `lumierelibre.apk` dans ce dossier.

Après une modification du projet, `./build.sh --sync` recopie d'abord le projet dans `assets/www`
(l'ancienne copie est remplacée ; les originaux ne sont jamais touchés), puis refabrique l'APK.

À la première fabrication, `build.sh` crée la clé de signature `lumierelibre.keystore`. Gardez-la : Android
n'accepte de mettre à jour une application installée que si la nouvelle version est signée avec la même clé.

## Installer

- Par USB : `adb install -r lumierelibre.apk` (débogage USB activé sur l'appareil).
- Ou copiez le fichier sur l'appareil et ouvrez-le, en autorisant l'installation d'applications de source
  inconnue.

Au premier lancement, Android demande l'accès à la caméra.

## Ce qui change par rapport au navigateur

- L'application est toujours en plein écran, en paysage, et empêche la mise en veille de l'écran.
- La touche **Retour** d'Android remplace `Échap` : elle ouvre ou ferme le menu, ou ferme les réglages.
  Deux appuis rapprochés quittent l'application.
- Sur un écran tactile, un appui fait apparaître les boutons Menu et Réglages pendant un effet.
- Un quatrième bouton, **● Visée**, s'ajoute à côté d'eux : il remplace la touche `P` et affiche ou cache le
  point rouge de visée sur chaque main ou pied suivi. Il est rouge quand les points sont affichés.
- Avec un clavier branché, les raccourcis du projet fonctionnent, sauf `F` (plein écran, inutile ici) et
  `J` (enregistrement du journal de pose, impossible dans l'application).
- La caméra est celle de l'appareil, ou une webcam USB si l'appareil et sa version d'Android les gèrent ;
  elle se choisit dans **Caméra & calibration**.
- La reconnaissance de pose demande un appareil assez puissant ; sinon, décochez-la dans les réglages.
- La reconnaissance de pose tourne dans un fil d'exécution séparé (`assets/android/pose-worker.js`) : dans
  le navigateur, chaque analyse fige l'affichage le temps du calcul, ce qui donne des à-coups sur un
  appareil Android. Ici, l'affichage continue pendant l'analyse. En contrepartie, l'option « deux moitiés »
  n'est pas disponible dans l'application.
- Les émojis (les jouets de La hotte du Père Noël, par exemple) sont dessinés une seule fois puis recopiés
  comme des images.
- Ces deux adaptations sont dans `assets/android/perf.js`, chargé avant les scripts du projet par une ligne
  ajoutée à `index.html` au moment de le servir : la copie du projet dans `assets/www` n'est pas modifiée.

## Contenu

| Fichier | Rôle |
| --- | --- |
| `assets/www/` | copie du projet (page, scripts, images, sons, MediaPipe, ONNX Runtime et le second modèle de pose) |
| `assets/android/perf.js` | script propre à Android : pose dans un fil séparé, émojis dessinés une fois |
| `assets/android/pose-worker.js` | le fil d'exécution de la reconnaissance de pose |
| `src/…/MainActivity.java` | l'application : sert `assets/www` à une WebView et lui accorde la caméra |
| `AndroidManifest.xml`, `res/` | déclaration de l'application, nom, icône, bannière |
| `Icone.java` | refait les images de l'icône et de la bannière Android TV à partir de `../img/icone-apk.png` : `java Icone.java` |
| `build.sh`, `install-sdk.sh` | fabrication de l'APK, installation du SDK |
