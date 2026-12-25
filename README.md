# Desktop Companion

Compagnon de bureau pour Windows : un personnage chibi animé vit sur le bureau, se promène en lévitation et envoie des rappels (pauses, tâches, heure).

Electron + React + Vite.

## Ce qui marche

- Fenêtre transparente, toujours au premier plan, sans icône dans la barre des tâches ; elle s'arrête au bord de la barre des tâches.
- Les clics traversent la fenêtre, sauf sur le personnage (détection au pixel près).
- Le personnage respire, cligne des yeux, lit, bâille et s'endort, saute de joie, se promène en lévitation avec une ombre au sol et une traînée d'étincelles.
- Rappels : pauses régulières, tâches à heure fixe, annonce de l'heure, avec bulle de dialogue, carillon discret et boutons « Fait » / « Plus tard ».
- On le déplace à la souris, partout sur l'écran ; sa position est mémorisée.
- `Ctrl+Alt+C` ferme le personnage et le rouvre (`Ctrl+Alt+Maj+C` si le premier est déjà pris). Fermé, il garde les tâches manquées pour son retour.
- Plusieurs personnages au choix ; certains lancent des discours de motivation.
- Icône dans la zone de notification : rappels, personnage, taille, promenade, démarrage avec Windows, replacer, quitter.

## Lancer

```bash
npm install
npm run dev     # Vite + Electron en mode développement
npm test        # tests (détourage, planificateur des rappels)
npm run dist    # installeur Windows dans out/
```

Sans pack privé, l'application affiche un personnage de démonstration (`characters/placeholder`).

## Packs de personnages (privés)

Les images de personnages appartenant à des ayants droit **ne sont pas versionnées**. Elles vivent dans `assets-private/` (ignoré par Git) et sont générées à partir d'images sur fond blanc :

```bash
npm run sprites -- sprites/frieren.json "C:/chemin/vers/mes-images"
```

Le script détoure chaque pose (seul le blanc relié au bord devient transparent, les vêtements blancs sont préservés), retire les petits éléments détachés, colle les zones modifiées (par exemple les yeux fermés) sur l'image de base pour éviter tout tremblement, puis recadre toutes les poses de la même façon pour qu'elles restent alignées.

Un pack contient un `manifest.json` :

```json
{ "name": "…", "width": 395, "height": 480, "frames": { "idle": "idle.png", "idle_blink": "idle_blink.png" }, "icon": "icon.png" }
```

## Installeur

`npm run dist` construit `out/Compagnon de bureau Setup x.y.z.exe` (NSIS, installation pour l'utilisateur courant, raccourci sur le bureau). Le démarrage avec Windows se coche ensuite dans le menu de l'icône.

**L'installeur embarque le pack privé présent dans `assets-private/`.** Il est pour ton usage personnel : ne le publie pas (pas de release GitHub avec ce fichier).

## Feuille de route

- [x] Fenêtre, respiration, clignement, déplacement
- [x] Rappels (pauses, tâches à heure fixe, annonce de l'heure)
- [x] Bulles de dialogue, son discret, boutons « Fait » / « Plus tard »
- [x] Lévitation, ombre au sol, particules
- [x] Réglages des rappels, démarrage avec Windows, installeur
- [ ] Habitudes simples (boire de l'eau, s'étirer les yeux…)
- [ ] Réglages complets dans une fenêtre (taille, promenade, son)

## Licence

Code sous licence MIT. Les personnages et marques cités appartiennent à leurs ayants droit ; aucun de leurs visuels n'est distribué ici.
