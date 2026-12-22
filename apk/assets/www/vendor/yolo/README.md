# YOLO11n-pose (copie embarquée)

Modèle de reconnaissance de pose d'Ultralytics. Lumière Libre s'en sert pour les joueurs que la caméra
ne voit pas en entier, que MediaPipe ne reconnaît pas : il situe les chevilles avec les jambes seules,
et les poignets avec le buste seul (voir `js/pose2.js`).

| Fichier | Origine |
| --- | --- |
| `yolo11n-pose.onnx` | poids `yolo11n-pose.pt` publiés par Ultralytics (`github.com/ultralytics/assets`), convertis au format ONNX avec le paquet Python `ultralytics` 8.4 |

Pour le refabriquer :

```python
from ultralytics import YOLO
YOLO('yolo11n-pose.pt').export(format='onnx', dynamic=True, opset=17, simplify=False)
```

`dynamic=True` laisse libre la taille de l'image présentée au modèle : Lumière Libre lui donne une image
bien plus petite que les 640 × 640 d'origine, pour un calcul plus court.

Licence : AGPL-3.0 (voir `LICENSE`), compatible avec la GPL-3.0 de Lumière Libre.
