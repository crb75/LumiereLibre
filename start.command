#!/bin/bash
# Double-cliquez sur ce fichier (macOS) pour lancer Lumière Libre dans le navigateur.
cd "$(dirname "$0")" || exit 1
PORT=8765
echo "Lumière Libre : http://localhost:$PORT  (Ctrl+C pour arrêter)"
(sleep 1 && open "http://localhost:$PORT") &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
