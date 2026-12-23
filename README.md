# FAUFIL

Une aiguille, un fil rouge, un monde à recoudre. Jeu d'action 3D dans le navigateur.

Encerclez avec votre fil : tout ce qui est dans la boucle est cousu, et la toile éteinte devient broderie. Une partie compte cinq tambours et se termine contre la Grande Cisaille.

## Lancer

Il faut Node.js 22.12 ou plus récent.

```
npm install
npm run dev
```

Ouvrez ensuite http://localhost:5180.

## Commandes

| Action | Clavier | Souris | Manette |
|---|---|---|---|
| Se diriger | ZQSD, WASD ou flèches | Clic gauche maintenu | Stick gauche |
| Plonger, puis relâcher pour bondir | Espace ou Maj | Clic droit | A ou RT |
| Pause | Échap ou P | | Start |

## Vérifier

| Commande | Contenu | Durée |
|---|---|---|
| `npm test` | Règles, génération, sauvegarde, 80 tambours simulés | 10 s environ |
| `npm run build` | Contrôle des types et version publiable dans `dist` | quelques secondes |
| `npm run test:game` | Parties entières dans Chrome, après `npm run build` | 30 s environ |
| `node tools/shot.mjs` | Captures de contrôle dans `.captures` | 30 s environ |

## Publier

Le dossier `dist` est un site statique : il se dépose tel quel sur itch.io (jeu HTML) ou sur un hébergeur.

## Documents

[Concepts](docs/01-concepts.md) · [Game design](docs/02-game-design-document.md) · [Direction artistique](docs/03-direction-artistique.md) · [Architecture](docs/04-architecture.md) · [Feuille de route](docs/05-feuille-de-route.md) · [Crédits](CREDITS.md)
