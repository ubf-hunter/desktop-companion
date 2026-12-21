# Desktop Companion

Compagnon de bureau pour Windows : un personnage chibi animé flotte sur le bureau, et enverra bientôt des rappels (pauses, tâches, heure, habitudes).

Electron + React + Vite.

## Ce qui marche (étape 1)

- Fenêtre transparente, toujours au premier plan, sans bordure ni icône dans la barre des tâches.
- Les clics traversent la fenêtre, sauf sur le personnage (détection au pixel près).
- Le personnage respire et cligne des yeux à intervalle irrégulier.
- On le déplace à la souris ; sa position est mémorisée.
- Icône dans la zone de notification : afficher / masquer, replacer, quitter.

## Lancer

```bash
npm install
npm run dev     # Vite + Electron en mode développement
npm test        # tests du détourage des sprites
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

## Feuille de route

- [x] Étape 1 : fenêtre, respiration, clignement, déplacement
- [ ] Rappels (pauses, tâches à heure fixe, annonce de l'heure, habitudes simples)
- [ ] Bulles de dialogue, son discret, boutons « Fait » / « Plus tard »
- [ ] Lévitation le long de la barre des tâches, particules
- [ ] Réglages, démarrage avec Windows, installeur

## Licence

Code sous licence MIT. Les personnages et marques cités appartiennent à leurs ayants droit ; aucun de leurs visuels n'est distribué ici.
