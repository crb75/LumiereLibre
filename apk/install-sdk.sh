#!/bin/bash
# Installe le strict nécessaire du SDK Android pour build.sh (environ 300 Mo), dans ~/Library/Android/sdk
# (ou dans $ANDROID_HOME) : les outils en ligne de commande de Google, build-tools 35 et la plateforme 35.
#
# ATTENTION : lancer ce script vaut acceptation des licences du SDK Android
# (https://developer.android.com/studio/terms).
set -euo pipefail

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
case "$(uname -s)" in
  Darwin) OS=mac ;;
  Linux) OS=linux ;;
  *) echo "Système non prévu : installez le SDK Android à la main." >&2; exit 1 ;;
esac
if [ -z "${JAVA_HOME:-}" ] && [ -x /usr/libexec/java_home ]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 17)"
  export JAVA_HOME
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "Téléchargement des outils en ligne de commande…"
  curl -fL -o "$TMP/clt.zip" "https://dl.google.com/android/repository/commandlinetools-$OS-11076708_latest.zip"
  unzip -q "$TMP/clt.zip" -d "$TMP"
  mkdir -p "$SDK/cmdline-tools"
  mv "$TMP/cmdline-tools" "$SDK/cmdline-tools/latest"
fi
yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null || true
"$SDK/cmdline-tools/latest/bin/sdkmanager" "build-tools;35.0.0" "platforms;android-35"
echo "SDK Android prêt dans $SDK"
