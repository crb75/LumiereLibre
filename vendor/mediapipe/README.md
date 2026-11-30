# MediaPipe Tasks Vision (copie embarquée)

Bibliothèque de Google utilisée pour la reconnaissance de pose (repérage des poignets et des chevilles).
Elle est copiée ici pour que Lumière Libre fonctionne sans connexion ni installation.

| Fichier | Origine |
| --- | --- |
| `vision_bundle.js`, `wasm/vision_wasm_internal.*` | paquet npm `@mediapipe/tasks-vision`, version 1.2.3 |
| `pose_landmarker_lite.task` | modèle « Pose Landmarker (lite) », `storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/` |

Licence : Apache 2.0 (voir `LICENSE`). Aucun fichier n'a été modifié, hormis le retrait de la ligne
`sourceMappingURL` de `vision_bundle.js` (le fichier `.map` n'est pas copié).
