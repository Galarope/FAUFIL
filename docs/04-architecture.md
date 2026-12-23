# Architecture technique

## Choix

| Besoin | Choix | Raison |
|---|---|---|
| Langage | TypeScript strict | Refactorisation sûre |
| 3D | Three.js (WebGL 2) | Contrôle direct des shaders, dont dépend la toile |
| Outils | Vite, Vitest, Playwright | Démarrage immédiat, tests logiques et tests dans Chrome |
| Interface | DOM et CSS | Texte net, accessible, navigable au clavier ; React n'apporterait rien ici |
| Physique | Maison, en 2D | Le jeu se joue sur une surface : un moteur 3D serait un coût inutile |
| Ressources | Tout est généré en code | Aucun fichier de modèle, de texture ou de son |

## Principe

**La simulation ignore tout du rendu.** `World` publie des événements ; le son, les particules et l'interface les écoutent. On peut donc jouer des tambours entiers dans Node, sans écran : c'est ainsi que l'équilibrage est mesuré.

```
Input ──► Game ──► World (simulation) ──événements──► Audio, Lint, Hud
            │          │
            │          └── état lu à chaque image ──► Stage (rendu)
            └──► Screens, SaveStore
```

## Dossiers

| Dossier | Rôle |
|---|---|
| `src/core` | Maths, géométrie 2D, hasard à graine, événements, commandes |
| `src/data` | Réglages, tambours, fournitures, palettes. **L'équilibrage se fait ici.** |
| `src/game` | Simulation : aiguille, fil, toile, monde, ennemis, enchaînement des écrans |
| `src/render` | Rendu : toile, fil, modèles, décor, effets, caméra |
| `src/ui` | Interface en jeu et menus |
| `src/audio` | Synthèse des effets et de la musique |
| `src/save` | Sauvegarde versionnée |
| `tests` | Tests sans navigateur |
| `tools` | Parties automatiques et captures dans Chrome |

## Points délicats

- **La toile** (`game/cloth.ts`, `render/clothView.ts`). Une grille de 256 × 256 cases contient la broderie et les accrocs. Elle est envoyée telle quelle à la carte graphique, seulement quand elle change. Le relief est calculé par la même formule côté simulation et côté shader : modifier l'une impose de modifier l'autre.
- **Le fil** (`game/thread.ts`). Une liste de points de longueur limitée. À chaque nouveau tronçon, on cherche un croisement avec les anciens : c'est la fermeture d'une boucle.
- **Les ennemis**. Un fichier par comportement dans `game/enemies`. Le dessin est séparé, dans `render/enemyView.ts`.

## Performances

Un seul appel de rendu par type de pièce (instances), shaders compilés avant l'ouverture du rideau, ombres limitées à une lampe. En qualité automatique, la résolution baisse si la cadence chute.

## Ajouter du contenu

- **Une fourniture** : une entrée dans `data/notions.ts` (son champ `apply` modifie `Mods`) et une icône dans `ui/icons.ts`.
- **Une palette** : une entrée dans `data/palettes.ts`.
- **Un ennemi** : une classe dans `game/enemies`, son poids dans `data/hoops.ts`, son dessin dans `render/enemyView.ts`.

Dans le code, une fourniture s'appelle `Notion`.
