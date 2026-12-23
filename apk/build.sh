#!/bin/bash
# Fabrique lumierelibre.apk à partir de ce dossier, avec les seuls outils du SDK Android (sans Gradle).
#
#   ./build.sh          fabrique l'APK à partir de la copie du projet déjà présente dans assets/www
#   ./build.sh --sync   recopie d'abord le projet (dossier parent) dans assets/www, puis fabrique l'APK
#
# Il faut un JDK 17 et le SDK Android (build-tools et une plateforme) : voir install-sdk.sh.
set -euo pipefail
cd "$(dirname "$0")"

VERSION_CODE=1
VERSION_NAME=1.0
MIN_SDK=24
TARGET_SDK=35

if [ "${1:-}" = "--sync" ]; then
  echo "Copie du projet dans assets/www…"
  rm -rf assets/www
  mkdir -p assets/www
  cp -R ../css ../img ../js ../snd ../vendor ../index.html ../LICENSE ../README.md assets/www/
  find assets/www -name .DS_Store -delete
  rm -f assets/www/img/icone-apk.png # source de l'icône (voir Icone.java) : inutile dans l'application
fi

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
BT="$(ls -d "$SDK"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)"
PLATFORM="$(ls -d "$SDK"/platforms/android-* 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$BT" ] || [ -z "$PLATFORM" ]; then
  echo "SDK Android introuvable dans $SDK (build-tools et platforms). Lancez d'abord ./install-sdk.sh" >&2
  exit 1
fi
JAR="$PLATFORM/android.jar"
if [ -z "${JAVA_HOME:-}" ] && [ -x /usr/libexec/java_home ]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 17)"
  export JAVA_HOME
fi
[ -n "${JAVA_HOME:-}" ] && PATH="$JAVA_HOME/bin:$PATH"

rm -rf build
mkdir -p build/classes build/gen build/dex

echo "Ressources…"
"$BT/aapt2" compile --dir res -o build/res.zip
# Le modèle de pose et le WebAssembly restent non compressés : lus directement, sans décompression.
# (Les compresser ferait gagner 27 Mo, au prix d'une décompression à chaque chargement des modèles.)
"$BT/aapt2" link -o build/unsigned.apk -I "$JAR" --manifest AndroidManifest.xml -A assets \
  --java build/gen -0 task -0 wasm \
  --min-sdk-version $MIN_SDK --target-sdk-version $TARGET_SDK \
  --version-code $VERSION_CODE --version-name $VERSION_NAME \
  build/res.zip

echo "Code…"
javac -nowarn --release 11 -classpath "$JAR" -d build/classes \
  $(find src build/gen -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api $MIN_SDK --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q -j ../unsigned.apk classes.dex)

echo "Signature…"
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk
if [ ! -f lumierelibre.keystore ]; then
  # Clé de signature propre à ce dossier. À conserver : Android n'accepte la mise à jour d'une
  # application déjà installée que si elle est signée avec la même clé.
  keytool -genkeypair -keystore lumierelibre.keystore -storepass lumierelibre -keypass lumierelibre \
    -alias lumierelibre -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Lumiere Libre" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks lumierelibre.keystore --ks-pass pass:lumierelibre --key-pass pass:lumierelibre \
  --out lumierelibre.apk build/aligned.apk
rm -f lumierelibre.apk.idsig
"$BT/apksigner" verify lumierelibre.apk

echo "OK : $(pwd)/lumierelibre.apk ($(du -h lumierelibre.apk | cut -f1 | tr -d ' '))"
