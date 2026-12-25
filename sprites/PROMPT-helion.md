# Hélion, le roi du plein midi : prompts ChatGPT

Personnage original. Un souverain solaire démesurément fier, qui porte le soleil
et la grande hache **Zénith**. Son travail : réveiller ton orgueil.

Ordre à suivre, dans la même conversation ChatGPT :

1. envoyer le prompt 0 et regénérer jusqu'à ce que le personnage te plaise ;
2. envoyer les prompts 1, 2 et 3, en rejoignant à chaque fois l'image du prompt 0 ;
3. enregistrer les trois planches : `planche1.png`, `planche2.png`, `planche3.png`.

## Prompt 0 : l'image de référence

```
Create an original chibi character, full body, standing, 3/4 front view.

HELION, the King of High Noon: a proud, regal warrior king.
- chibi proportions: big head, about 2.5 heads tall, broad shoulders
- deep bronze skin, clean-shaven, sharp amber eyes, confident half-smile
- long white hair in one thick braid, worn over his left shoulder
- crown made of seven short golden sun rays, resting on his forehead
- indigo and ivory ceremonial armor with copper edges, a short crimson cape,
  a round sundial engraved on the chest plate, copper boots
- weapon: ZENITH, a huge long-handled battle axe, as tall as he is. It has two
  symmetrical copper blades shaped like rising-sun fans, with short straight ray
  lines engraved on them. Between the blades sits a round ivory sundial with a
  small golden pointer. The handle is wrapped in indigo cloth and ends in a
  copper ring. He holds it upright in his right hand, the bottom of the handle
  on the ground, the blades above his shoulder.

Style: soft clean anime chibi, thin dark outlines, gentle cel shading.
Flat solid chroma green background (#00B140), no gradient, no floor, no shadow.
No green anywhere on the character. No text. Square image, whole body and whole
weapon visible, with empty space all around.
```

## Prompt 1 : états

```
Using the attached image as the exact character and style reference, draw a
character sheet of the SAME character in 6 poses, in 3 columns and 2 rows.
Landscape image, 1536 x 1024.

Strict rules for the whole sheet:
- identical art style, line weight, colors, outfit, weapon and proportions
- all 6 figures at exactly the same scale, full body, feet on the same ground
  level in each row, same 3/4 front camera angle
- wide empty space between figures: no figure, weapon or cape touching or
  overlapping another one, nothing cut off by the image edge
- the axe has exactly the same shape, size and two blades in every pose
- the axe always touches his hand or body, it never floats separately
- flat solid chroma green background (#00B140), no gradient, no floor, no shadow
- no green on the character
- no text, no labels, no numbers, no grid lines, no borders
- no glow, no light rays, no sparks, no motion lines, no floating symbols

Poses, left to right, top row then bottom row:
1. standing neutral, axe upright in his right hand, exactly like the reference
2. same stance, eyes closed, satisfied proud smile, chin slightly raised
3. laughing heartily, head tilted back a little, left fist on his hip
4. alert, eyes wide open, axe gripped in both hands across his chest
5. bored royal yawn, left hand in front of his mouth, leaning on the axe
6. asleep sitting on the ground, back against the upright axe, eyes closed
```

## Prompt 2 : mouvements

```
Using the attached image as the exact character and style reference, draw a
character sheet of the SAME character in 6 poses, in 3 columns and 2 rows.
Landscape image, 1536 x 1024.

[recopier ici les "Strict rules" du prompt 1]

Poses, left to right, top row then bottom row:
1. standing neutral, axe upright in his right hand, exactly like the reference
2. floating in the air, side view, facing LEFT, upright and majestic, arms
   crossed, axe strapped on his back, cape and braid trailing to the right
3. floating in the air, facing the viewer, arms crossed, axe strapped on
   his back, feet dangling
4. standing, royal salute with his left hand raised, axe in his right hand
5. standing, stretching, holding the axe horizontally above his head with
   both hands
6. standing, reading a long unrolled parchment held in both hands, axe
   strapped on his back
```

## Prompt 3 : le soleil et les discours

```
Using the attached image as the exact character and style reference, draw a
character sheet of the SAME character in 6 poses, in 3 columns and 2 rows.
Landscape image, 1536 x 1024.

[recopier ici les "Strict rules" du prompt 1]

Extra rule for the sun: it is a solid golden-orange ball with a crisp dark
outline and short pointed flames attached to it. Flat cel shading, no glow, no
halo, no transparency. It is about as big as his head and always touches his hand.

Poses, left to right, top row then bottom row:
1. standing neutral, axe upright in his right hand, exactly like the reference
2. speech pose: left hand on his chest, chin high, mouth open, speaking solemnly
3. speech pose: pointing straight at the viewer with his left hand, intense look,
   mouth open, axe resting on his right shoulder
4. holding the small sun in his raised left palm above his head, proud look
5. holding the small sun in his left palm at chest height, looking down at it
   with a calm smile, axe in his right hand
6. triumphant: axe raised high in his right hand, left fist on his hip,
   cape spread open behind him
```

## Si ChatGPT se trompe

- Halo ou lueur autour du soleil : redemander « crisp dark outline, no glow ».
  Une lueur se mélange au vert et se découpe mal.
- Soleil ou hache détachés du corps : redemander « touching his hand ».
- Hache coupée ou figures collées : regénérer la planche entière.
- Hache qui change de forme (une seule lame, manche court) : redemander
  « same double-bladed axe as the reference ».
- Vol tourné vers la droite : redemander « facing LEFT ».
- Proportions différentes de la référence : rejoindre l'image du prompt 0.

La pose 1 des planches 2 et 3 sert de repère d'échelle au script : la garder.
Le clignement se fera ensuite à partir de la pose 2 de la planche 1.
