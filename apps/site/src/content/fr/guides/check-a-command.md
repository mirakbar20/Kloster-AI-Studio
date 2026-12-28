---
title: Vérifier une commande avant qu’une IA ne la lance
description: Comment lire une commande de terminal proposée, repérer un programme dans un programme et trouver les caractères cachés.
---

Quand un assistant IA veut lancer une commande, il demande plus que pour modifier un fichier. Une modification de fichier peut être lue ligne par ligne et annulée. Une commande peut atteindre votre réseau, vos autres dossiers et vos comptes, et une partie de ce qu’elle fait ne peut pas être reprise. Voici comment en lire une avant de dire oui.

## Lisez d’abord le programme, puis les arguments

Le premier mot vous dit quel pouvoir vous confiez. Trois groupes sont utiles :

- **Elle regarde seulement.** `git status`, `git diff` et `git log` affichent des informations sur le projet.
- **Elle lance le code de votre projet.** `pnpm test`, `cargo build` et `npm run lint` sont des demandes normales, mais elles lancent tout ce que contiennent les scripts du projet. Si vous n’avez pas écrit ces scripts, ouvrez `package.json` et lisez le script avant d’approuver.
- **Elle sort de chez vous.** `curl`, `docker`, `aws`, `git push` et tout ce qui installe un paquet parle à d’autres ordinateurs ou change le système.

Une commande du dernier groupe demande une raison que vous pouvez dire en une phrase. Si la raison est « l’assistant le voulait », cela ne suffit pas.

## Méfiez-vous d’une commande dans une commande

La partie dangereuse n’est souvent pas le premier mot. `env`, `xargs`, `time` et `sudo` lancent un autre programme, nommé plus loin dans la ligne. Des options comme `-c` et `-e` passent un programme entier sous forme de texte :

```text
python3 -c "import urllib.request; ..."
```

Traitez le texte après `-c` ou `-e` comme un script que vous devez lire en entier. S’il est long, demandez plutôt un fichier. Un fichier peut être relu comme une modification et reste dans votre historique.

## Cherchez les caractères qui se cachent

Un texte peut contenir des caractères que vous ne voyez pas : des retours à la ligne qui poussent la suite d’une commande hors de vue, de longues suites d’espaces, des caractères de largeur nulle et des marques qui inversent le sens de lecture. C’est une astuce connue pour donner un air inoffensif à une commande nuisible.

Deux habitudes aident. Ne collez rien d’une page web dans un terminal sans l’avoir lu d’abord dans un éditeur de texte simple. Et soyez prudent avec tout outil qui raccourcit une commande avec « … » quand il demande votre accord, car c’est en fin de ligne que se cacherait la surprise.

## Vérifiez où elle tourne et quand elle s’arrête

Une commande sûre dans votre projet peut être un désastre un dossier plus haut, alors vérifiez le dossier de travail. Demandez-vous ensuite comment la commande se termine. Un serveur de développement ne se termine jamais, c’est donc un mauvais choix pour un assistant qui attend un résultat. Demandez plutôt un test ou une compilation.

## Comment ça marche dans Kloster

L’assistant peut seulement proposer une commande. L’application fait ensuite ceci :

- Elle montre le programme et chaque argument en entier, un par ligne. Rien n’est raccourci. Les caractères cachés apparaissent sous forme de marques visibles comme `[U+200B]` ou `[40 spaces]`.
- Elle donne un niveau de risque faible, moyen ou élevé. Faible correspond à une courte liste de commandes qui ne font que lire. Ce niveau est un conseil, pas une protection.
- Elle refuse les shells comme `bash` et `cmd` en tant que programmes directs, même lancés par `env` ou `xargs`.
- Quand vous approuvez, votre système d’exploitation affiche une deuxième fenêtre avec la même commande. La page dans l’application ne peut pas appuyer sur ce bouton à votre place. Seul le [pilote automatique](/guides/ask-edit-or-agent/) saute cette fenêtre et votre accord, une fois que vous l’avez activé pour une tâche et que vous avez accepté le risque.
- Après l’approbation, rien n’a encore été lancé. **Lancer la commande** la démarre, et elle s’arrête au plus tard après deux minutes.

## Ce que l’approbation ne vous donne pas

Les commandes ne sont **pas isolées**. Une commande approuvée s’exécute avec votre compte, elle peut donc lire des fichiers hors du projet et utiliser le réseau. L’application retire d’abord la plupart des variables d’environnement, ce qui garde beaucoup de tokens hors de portée, mais elle ne construit pas de mur autour du programme.

Si vous ne taperiez pas la commande vous-même, refusez-la. Si vous devez lancer quelque chose auquel vous ne faites pas confiance, utilisez une machine virtuelle ou un conteneur qui ne contient rien d’important pour vous.
