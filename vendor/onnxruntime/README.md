# ONNX Runtime Web (copie embarquée)

Bibliothèque de Microsoft qui exécute le second modèle de reconnaissance de pose (`vendor/yolo`), sur la
carte graphique (WebGPU) quand le navigateur le permet, sinon sur le processeur (WebAssembly).
Elle est copiée ici pour que Lumière Libre fonctionne sans connexion ni installation.

| Fichier | Origine |
| --- | --- |
| `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm` | paquet npm `onnxruntime-web`, version 1.20.1, dossier `dist/` |

Licence : MIT (voir `LICENSE`). Aucun fichier n'a été modifié, hormis le retrait de la ligne
`sourceMappingURL` de `ort.webgpu.min.js` (le fichier `.map` n'est pas copié).
