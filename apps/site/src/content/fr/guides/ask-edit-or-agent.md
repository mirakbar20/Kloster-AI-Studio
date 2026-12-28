---
title: Choisir entre Question, Édition et Agent
description: Ce que le modèle peut voir et proposer dans chaque mode, et lequel convient à votre tâche.
---

Kloster AI Studio propose trois façons de travailler avec un modèle. Elles diffèrent par ce que le modèle peut voir et ce qu’il peut proposer. Dans les trois, vos fichiers restent tels quels jusqu’à ce que vous en décidiez autrement, sauf si vous activez le pilote automatique.

## Question : des questions sur le code

Question est une conversation. Le modèle voit vos messages et les fichiers que vous joignez, et il répond par du texte. Il ne peut pas chercher dans votre projet, modifier un fichier ni proposer une commande.

Utilisez ce mode pour :

- comprendre une fonction ou un message d’erreur
- comparer deux façons de résoudre un problème
- obtenir un deuxième avis sur du code que vous avez écrit

Vous pouvez joindre jusqu’à quatre fichiers texte du projet, chacun jusqu’à 32 Ko. Le modèle en reçoit une copie prise au moment où vous les joignez. Si vous modifiez le fichier plus tard, joignez-le de nouveau. En mode Édition et Agent, une pièce jointe est un repère : le modèle reçoit le nom et lit le fichier lui-même.

Vous pouvez aussi joindre une image en PNG, JPEG ou WebP, jusqu’à 3 Mo, ou en coller une avec `Ctrl+V` (`Cmd+V` sur un Mac). Dans tous les modes, le modèle reçoit l’image elle-même. Tous les modèles ne voient pas les images. Si le fournisseur dit que le vôtre ne peut pas, l’application vous le dit.

## Édition : une modification ciblée

En mode Édition, le modèle peut aussi regarder autour de lui. Il peut lister des fichiers, chercher et lire des parties de fichiers dans le dossier du projet. Ensuite, il propose des modifications, et il peut proposer une commande, par exemple pour lancer des tests.

Une exécution dans ce mode est courte : jusqu’à dix échanges avec le modèle et 40 appels d’outils. Cela convient à un travail que vous pourriez décrire en une phrase :

- « Ajoute un état de chargement à la page des commandes. »
- « Renomme cette option et mets à jour tous les endroits qui l’utilisent. »

## Agent : un travail en plusieurs étapes

Le mode Agent a les mêmes outils et plus de marge : jusqu’à 25 échanges et 100 appels d’outils. Le modèle commence par un court plan, que vous pouvez lire sous **Détails** dans la conversation.

Utilisez-le quand le modèle doit découvrir quelque chose avant de commencer :

- « Trouve pourquoi ce test échoue sous Windows et corrige-le. »
- « Regroupe les fonctions de date dans un seul fichier sans casser les imports. »

## Serveurs MCP et compétences

En mode Édition et Agent, vous pouvez donner davantage de moyens au modèle. Les deux se trouvent dans les **Réglages** et sont vides au départ.

- Un **serveur MCP** offre des outils supplémentaires, par exemple pour un navigateur, une base de données ou GitHub. Chaque action attend votre accord, comme une commande. Kloster ne peut pas annuler ce qu’un serveur a fait.
- Une **compétence** est une instruction pour un type de travail, comme relire du code. Le modèle la lit quand elle correspond à la tâche. Vous pouvez en écrire une ou ajouter un dossier avec un `SKILL.md`.

## Pages du web

En mode Édition et Agent, le modèle peut demander à lire une page publique, par exemple de la documentation. Vous voyez d’abord l’adresse entière et vous l’approuvez comme une commande. L’application ouvre ensuite la page sans vos connexions et donne son texte au modèle. Les adresses de votre propre réseau sont refusées. Le modèle ne peut pas chercher sur le web tout seul. Pour cela, ajoutez un serveur MCP.

## Des règles pour votre projet

Écrivez comment vous voulez que le travail soit fait dans un fichier nommé `AGENTS.md` ou `CLAUDE.md`, dans le dossier principal du projet, par exemple comment lancer les tests. L’application le donne au modèle dans les trois modes. Si les deux fichiers existent, elle utilise `AGENTS.md`. Ces règles ne peuvent pas supprimer votre accord.

## Lequel choisir

| Vous voulez                                        | Mode     |
| -------------------------------------------------- | -------- |
| Comprendre quelque chose                           | Question |
| Modifier quelque chose, et vous savez où           | Édition  |
| Modifier quelque chose, et le modèle doit chercher | Agent    |

Si vous hésitez, commencez par Question. C’est le mode qui utilise le moins de tokens, et la réponse vous aide souvent à écrire la tâche pour les deux autres.

## Ce qui se passe quand vous envoyez

En mode Question, la réponse apparaît mot par mot, et vous pouvez l’arrêter à tout moment. Une réponse arrêtée ou échouée a un bouton **Réessayer**. Une réponse qui a atteint sa longueur maximale le dit et a un bouton **Continuer la réponse**.

En mode Édition et Agent, l’exécution apparaît dans la conversation. Quand elle a besoin d’une décision, vous voyez une liste avec chaque fichier et chaque commande proposés. Chacun demande deux étapes : vous l’approuvez, puis **Écrire dans le fichier** ou **Lancer la commande** fait le travail. Quand il ne reste rien à décider, **Continuer** rend les résultats au modèle.

Une exécution qui a utilisé tous ses échanges ou appels d’outils se met en pause. L’application vous dit combien **Continuer** en permet encore, et vous décidez si le travail fait jusque-là en vaut la peine.

Vous pouvez fermer l’application pendant qu’une exécution attend. À la prochaine ouverture, l’Accueil affiche la tâche sous **En attente de vous**.

Vous avez changé d’avis sur une modification déjà écrite ? **Annuler cette modification** remet le fichier dans l’état où il était avant la tâche. Si quelqu’un a modifié le fichier depuis, il reste tel quel.

## Pilote automatique : sans demander à chaque étape

Le pilote automatique est un interrupteur sous la zone de message. Il est désactivé jusqu’à ce que vous l’activiez et acceptiez le risque. Tant qu’il est actif, l’application approuve et exécute d’elle-même chaque modification de fichier, commande et action d’un serveur MCP proposée, sans la deuxième fenêtre de votre système, et rend les résultats au modèle. Elle lit aussi les pages que le modèle demande.

Il ne fonctionne que dans la tâche pour laquelle vous l’avez activé, et seulement tant que cette tâche est ouverte à l’écran. Il se désactive quand une modification ou une commande échoue, quand vous arrêtez une commande, quand un résultat est inconnu et quand vous fermez l’application. Quand les échanges ou les appels d’outils sont épuisés, il vous attend.

Les commandes ne sont pas limitées au dossier du projet. N’utilisez le pilote automatique que dans un projet auquel vous faites confiance, avec votre travail enregistré dans Git ou dans une autre copie.

## Ce que ça coûte

L’application est gratuite. Avec votre propre clé, vous n’avez pas besoin de compte, et votre fournisseur vous facture les tokens à ses propres prix. Lire beaucoup de fichiers utilise beaucoup de tokens, donc une tâche précise est aussi une tâche moins chère.
