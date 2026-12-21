# Générer les poses de Frieren avec ChatGPT (planches)

Pourquoi des planches : toutes les poses d'une même image sont dessinées ensemble,
donc même trait, même échelle, mêmes couleurs. C'est ce qui fait disparaître
l'effet « une autre image » au changement de pose.

Toujours joindre **l'image 16** (Frieren debout, style chibi doux) comme référence.
Format : paysage, 1536 × 1024. Une planche = 6 poses (3 colonnes × 2 lignes).

## Planche 1 — états

```
Using the attached image as the exact character and style reference, draw a
character sheet of the SAME chibi girl in 6 poses, arranged in 3 columns and 2 rows.

Strict rules for the whole sheet:
- identical art style, line weight, colors, outfit and proportions as the reference
- all 6 figures at exactly the same scale, full body, feet resting on the same
  ground level in each row, same 3/4 front camera angle
- plenty of empty space between figures, no figure touching or overlapping another
- flat solid chroma green background (#00B140) everywhere, no gradient,
  no floor, no shadow under the feet
- no text, no labels, no numbers, no grid lines, no borders
- no effects: no Zzz, no sparkles, no hearts, no sweat drops, no motion lines

Poses, left to right, top row then bottom row:
1. standing neutral, arms relaxed at her sides, calm face (exactly like the reference)
2. standing, gentle content smile with eyes closed, hands clasped in front
3. standing, happy, both arms raised a little, small open smile
4. standing, startled, eyes wide, small open mouth, hands slightly raised
5. standing, sleepy, yawning with one hand covering her mouth, eyes half closed
6. sitting on the ground, asleep, head tilted, eyes closed
```

## Planche 2 — mouvements

```
Using the attached image as the exact character and style reference, draw a
character sheet of the SAME chibi girl in 6 poses, arranged in 3 columns and 2 rows.

[mêmes « Strict rules » que la planche 1, à recopier tels quels]

Poses, left to right, top row then bottom row:
1. standing neutral, arms relaxed at her sides, calm face (exactly like the reference)
2. floating in the air, body seen from the side, facing LEFT, leaning slightly
   forward, hair and cape trailing behind to the right, feet together
3. floating in the air, facing the viewer, feet dangling, calm face
4. standing, waving hello with her right hand, small smile
5. standing, stretching with both arms raised above her head, eyes closed
6. standing, reading an open book held in both hands, calm face
```

La pose 1 de la planche 2 sert de repère : le script l'utilise pour mettre la
planche 2 à la même échelle que la planche 1.

## Visages (yeux fermés, parole)

Ne pas les mettre sur une planche : un visage doit se superposer au pixel près.
Après le premier passage du script, ouvrir `assets-private/frieren/cases/idle.png`,
le donner à ChatGPT et demander une **modification** de cette image :

```
Edit this image. Keep absolutely everything identical — pose, framing, size,
colors, lines, background — and change only the eyes: fully closed, relaxed.
```

```
Edit this image. Keep absolutely everything identical — pose, framing, size,
colors, lines, background — and change only the mouth: slightly open, as if talking.
```

## Si ChatGPT se trompe

- Fond à damier gris/blanc → redemander « flat solid chroma green background ».
  Ne jamais demander « transparent background ».
- Un personnage coupé ou collé à un autre → regénérer la planche.
- Pose de vol tournée vers la droite → demander « facing LEFT » (le code la retourne).

## Découpage

Enregistrer les planches sous `planche1.png` et `planche2.png` dans un dossier,
puis :

```
npm run sprites -- sprites/frieren-planches.json "C:/chemin/vers/le/dossier"
```

Vérifier ensuite `assets-private/frieren/_controle.png` : chaque pose y est
superposée à moitié transparente sur la pose de repos.
