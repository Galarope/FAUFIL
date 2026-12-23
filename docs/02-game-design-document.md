# FAUFIL : Game Design Document

Légende : **[VS]** présent dans la vertical slice (phase 6), **[P7]**, **[P8]**, **[P9]** prévu dans la phase indiquée, donc pas encore jouable.

## 1. Vision

> Une aiguille, un fil rouge, un monde à recoudre.

Dans la mercerie fermée, le Grand Ouvrage attend sa dernière main. Les mites l'ont trouvé avant elle. Vous êtes l'aiguille restée plantée dans la toile.

**Les trois piliers**
1. **Le geste** : bouger est un plaisir, même sans ennemi.
2. **La boucle** : une seule action, encercler, répond à toutes les situations, avec des prises de risque différentes.
3. **L'ouvrage** : gagner rend le monde plus beau, et le résultat est le vôtre.

**Public** : joueurs d'arcade et de roguelites courts, à partir de 8 ans. **Partie** : 12 à 20 minutes visées.

## 2. Commandes [VS]

| Action | Clavier | Souris | Manette |
|---|---|---|---|
| Se diriger | ZQSD ou WASD, flèches | Maintenir le clic gauche | Stick gauche, croix |
| Plonger (maintenir), jaillir (relâcher) | Espace ou Maj | Clic droit | A / RT |
| Pause | Échap ou P | | Start |

Les touches sont lues par position physique : AZERTY et QWERTY marchent sans réglage. Tactile : [P9].

## 3. L'aiguille [VS]

- **Dessus** : elle trace. Vulnérable.
- **Dessous** : plus rapide, intouchable, consomme du **souffle**. Une bosse trahit sa position.
- **Bond** : plus la plongée a été longue, plus il est haut. Il transperce ce qui se trouve au point de sortie et étourdit à l'atterrissage.
- Plonger en plein vol enchaîne directement sous la toile.
- **Vie** : 5 perles. À zéro, l'aiguille casse et la partie s'arrête.

## 4. Le fil et la boucle [VS]

- Le fil a une longueur limitée ; son extrémité la plus ancienne se retire.
- Couper son propre fil ferme une boucle. Toute la surface enclose est brodée.
- Une boucle **capture** les insectes, **répare** les accrocs, **ramasse** les boutons et fait pousser le décor.
- Le fil situé avant le croisement reste en place : on peut enchaîner.
- **Ferveur** : chaque boucle utile fermée moins de 7 s après la précédente augmente le multiplicateur (jusqu'à ×8).
- Plusieurs captures d'un coup rapportent beaucoup plus : 1, 4, 9, 16…

**Tension de base** : une grande boucle rapporte plus, mais laisse plus de fil à ronger.

## 5. Les accrocs [VS]

Des trous dans la toile, d'où sortent les insectes. Les réparer tarit la source. On ne marche pas dessus : il faut les contourner ou les sauter.

## 6. Bestiaire

Chaque ennemi attaque quelque chose de différent et appelle une réponse différente.

| Ennemi | Ce qu'il menace | Comportement | Réponse | |
|---|---|---|---|---|
| **Mite** | Le fil | Erre, repère le fil, s'y pose, le ronge, le coupe. S'enfuit si l'aiguille approche. | L'encercler ou surgir dessous | [VS] |
| **Larve** | La broderie | Rampe vers les zones brodées et les défait. Se met en boule si on la pique. | La priorité quand on brode | [VS] |
| **Ciseaux** | L'aiguille et le fil | Trace une ligne à la craie, puis fonce en coupant. Reste planté ensuite. | Plonger, puis l'encercler | [VS] |
| **Dé à coudre** | Le placement | Saute vers votre trajectoire et crée une onde dans la toile. Insensible aux piqûres. | Bondir par-dessus l'onde | [VS] |
| **Grande Cisaille** | Tout | Gardienne en 3 phases. Charges enchaînées, accrocs, renforts. | L'enlacer 3 fois lorsqu'elle est plantée | [VS] |
| **Araignée tisserande** | L'espace | Tisse des fils qui bloquent le passage au-dessus | Passer dessous | [P8] |
| **Aimant** | La trajectoire | Attire l'aiguille par pulsations | S'en servir comme fronde | [P8] |
| **Puce** | Les boucles | Saute hors des boucles trop lentes | Boucles courtes | [P8] |

## 7. Structure d'une partie

Cinq tambours : une mise en jambes, trois ouvrages tirés au sort, la gardienne. **[VS]**

| Objectif | Condition | |
|---|---|---|
| Raccommoder | Réparer tous les accrocs | [VS] |
| Broder | Couvrir une part de la toile | [VS] |
| Chasser | Capturer un nombre d'insectes | [VS] |
| Gardienne | Vaincre la Grande Cisaille | [VS] |
| Patron | Reproduire une forme tracée à la craie | [P8] |
| Escorte | Protéger un ruban qui traverse la toile | [P8] |

Entre deux tambours : une fourniture à choisir parmi trois, plus l'échange de boutons contre une perle ou un nouveau tirage. **[VS]**

Choix du prochain tambour sur une carte à embranchements. **[P7]**

## 8. Fournitures (améliorations de partie) [VS]

Quatorze fournitures, dont plusieurs changent la manière de jouer :

- **Ourlet** : le bord du tambour ferme les boucles.
- **Nœud coulant** : la boucle attire les insectes proches avant de se fermer.
- **Pompons** : chaque capture brode un disque autour d'elle.
- **Fil barbelé** : une mite posée sur le fil reste étourdie.
- **Saut de biche** : l'atterrissage devient une onde de choc.

Exemples de synergies : *Ourlet + Grande bobine* ferme des quarts de toile ; *Nœud coulant + Pompons* couvre la toile par la chasse ; *Fil barbelé* fait du fil un piège à laisser traîner.

## 9. Génération procédurale [VS]

Chaque tambour est produit par une graine : relief, position des accrocs et des boutons-obstacles, décor caché, teintes, objectif, vagues.

**Règles garantissant un tambour jouable**
- le centre, où l'aiguille apparaît, est toujours dégagé ;
- un accroc est toujours assez loin du bord et des autres accrocs pour être encerclé ;
- le périmètre nécessaire pour encercler un accroc est toujours inférieur à la longueur du fil de départ ;
- le nombre d'insectes simultanés est plafonné par un budget.

## 10. Progression permanente [P7]

- **Boîte à couture** : les boutons gagnés débloquent aiguilles, fils et fournitures.
- **Aiguilles** (styles de jeu) : *Droite* (équilibrée), *Courbe* (vire court, plonge peu), *Passe-lacet* (lente, fil très long), *Aiguille à laine* (percute).
- **L'Armoire** : les ouvrages terminés sont conservés et consultables.
- **Nœuds** : dix niveaux de difficulté cumulables.
- **Ouvrage du jour** : une graine commune, un score.

La règle : on débloque des **possibilités**, pas de la puissance brute.

## 11. Contenu complet visé [P8]

| Chapitre | Matière | Règle nouvelle | Gardienne |
|---|---|---|---|
| 1. Le Trousseau | Lin | Bases | La Grande Cisaille [VS] |
| 2. La Laine | Tricot | Mailles qui filent : les accrocs s'étendent | Le Mouton Mité |
| 3. Le Denim | Toile épaisse | Zones impossibles à plonger, fermetures éclair | La Machine |
| 4. La Soie | Satin glissant | Inertie, plis mouvants | L'Araignée |

## 12. Difficulté et confort

Montée par le nombre d'ennemis simultanés, leur variété et la fréquence, jamais par des points de vie gonflés. Options : vitesse de jeu (70 à 100 %), secousses, couleur du fil, éclats réduits. **[VS]**

## 13. Audio [VS]

Tout est synthétisé en direct. Une boîte à musique joue une grille générée, accompagnée d'une pédale de machine à coudre dont l'intensité suit le danger. Les boucles sonnent dans la tonalité, et chaque cran de ferveur monte d'un degré.

## 14. Sauvegarde

Automatique après chaque tambour et chaque réglage, versionnée, tolérante aux données corrompues. **[VS]** Export, import et historique : **[P9]**.

## 15. Critères de réussite

- Un nouveau joueur ferme sa première boucle en moins de 20 secondes.
- Chaque dégât est annoncé au moins une demi-seconde à l'avance ou évitable.
- 60 images par seconde en 1080p sur une carte graphique de milieu de gamme.
- On a envie de montrer son ouvrage final.
