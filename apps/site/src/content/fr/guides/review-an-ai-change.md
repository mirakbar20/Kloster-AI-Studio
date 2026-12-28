---
title: Relire une modification de code écrite par une IA
description: Un ordre de lecture, cinq choses à vérifier et le moment où il faut jeter la modification et recommencer.
---

Un assistant de code peut écrire quarante lignes en quelques secondes. Les lire correctement prend quelques minutes, et c’est cette partie qui décide si la modification est bonne. Ce guide vous donne un ordre de lecture, pour que vous passiez ces minutes là où les erreurs sont les plus probables.

## Commencez par la liste des fichiers, pas par le code

Avant de lire la moindre ligne, regardez quels fichiers ont changé et demandez-vous si vous vous attendiez à chacun. Vous avez demandé une vérification dans un formulaire de connexion. Une modification du formulaire est attendue. Une modification de la configuration de compilation ne l’est pas, même si chaque ligne y semble propre.

Des fichiers inattendus signifient en général l’une de ces trois choses :

- La tâche n’était pas claire et l’assistant l’a élargie.
- L’assistant a rencontré une erreur et a changé autre chose pour la faire disparaître.
- Le projet contient un texte qui a dit à l’assistant de faire quelque chose que vous n’avez pas demandé.

Dans les trois cas, refusez d’abord ce fichier et demandez pourquoi il était nécessaire. Vous pourrez accepter le reste plus tard.

## Lisez les lignes supprimées avant les lignes ajoutées

Les lignes ajoutées plaisent facilement, parce qu’elles s’expliquent d’elles-mêmes. C’est dans les lignes supprimées que des comportements disparaissent. Pour chaque ligne supprimée, dites ce qu’elle faisait et trouvez où cela se passe maintenant. Si vous ne trouvez pas, vous avez trouvé soit un bug, soit un nettoyage que personne n’a demandé.

Regardez deux fois les vérifications supprimées, la gestion d’erreurs supprimée et les tests supprimés. Un test effacé parce qu’il échouait est l’une des façons les plus courantes de faire paraître terminée une mauvaise modification.

## Vérifiez cinq choses dans le code ajouté

1. **Les cas limites.** Que se passe-t-il avec une valeur vide, une valeur très longue et une valeur absente ?
2. **Les noms qui n’existent pas.** Les modèles appellent parfois une fonction ou une option qui sonne juste mais n’existe pas. Votre éditeur ou votre vérificateur de types les trouve plus vite que vos yeux.
3. **Les erreurs qui disparaissent.** Cherchez un bloc `catch` qui renvoie une valeur normale, ou une valeur par défaut qui cache un échec.
4. **Les nouvelles dépendances.** Chacune est du code d’un inconnu. Vérifiez l’orthographe du nom et si vous en aviez besoin.
5. **Les copies.** Le projet a peut-être déjà une fonction pour cela. Demandez à l’assistant de la chercher.

## Laissez une machine vérifier ce qu’une machine peut vérifier

Lancez le vérificateur de types et les tests après l’écriture d’une modification, et lisez vous-même les dernières lignes de la sortie. « Tous les tests passent » dans un message est une phrase, pas un résultat. Si l’assistant a ajouté un test, cassez exprès le nouveau code une fois et assurez-vous que le test échoue.

## Comment ça marche dans Kloster

En mode Édition et Agent, chaque fichier modifié apparaît comme une ligne dans la conversation. Ouvrez-la pour voir la différence avec les numéros de ligne. Dans une fenêtre large, la différence se place à côté de la conversation. Les longues parties inchangées sont repliées, et le pli vous dit combien de lignes il cache.

Deux étapes séparées suivent, sauf si vous avez activé le pilote automatique pour la tâche :

1. **Approuver la modification** enregistre votre décision. Le fichier sur le disque est encore l’ancien.
2. **Écrire dans le fichier** change le fichier.

La deuxième étape existe pour que vous puissiez approuver plusieurs fichiers, réfléchir encore et quand même arrêter. Avant d’écrire, l’application compare le fichier avec la version à partir de laquelle la différence a été faite. Si vous ou un autre programme avez modifié le fichier entre-temps, elle refuse d’écrire, et votre propre travail n’est pas écrasé.

Si vous refusez une modification, dites pourquoi quand vous redemandez. Une nouvelle exécution en mode Édition ou Agent part uniquement de votre nouveau message, alors répétez la tâche et ajoutez la raison : « La vérification de l’e-mail va dans `validate.ts`, nous en avons déjà une là. »

## Quand arrêter de relire et recommencer

Si vous avez demandé trois corrections et que la différence continue de grossir, refusez tout. Réécrivez la tâche avec ce que vous avez appris : le fichier qu’elle doit toucher, la fonction qu’elle doit utiliser et le résultat que vous voulez voir. Un deuxième départ est souvent plus rapide qu’une quatrième réparation.
