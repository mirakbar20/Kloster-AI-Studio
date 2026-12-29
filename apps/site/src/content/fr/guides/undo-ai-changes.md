---
title: Une IA a supprimé ou cassé mes fichiers. Comment les récupérer ?
description: Arrêtez, regardez, restaurez. Les commandes Git pour les fichiers supprimés, les commits et les modifications perdus, et que faire sans Git.
---

Un assistant a supprimé un fichier, écrasé votre travail ou lancé une commande qui a remis le projet à zéro. Presque tout peut se rattraper si vous agissez calmement et dans le bon ordre. Commencez par la première partie, même si vous êtes pressé.

## Arrêtez avant de réparer

1. Arrêtez l’assistant. Ne lui demandez pas de réparer ce qu’il vient de casser : chaque nouvelle étape peut écraser quelque chose qu’on pouvait encore sauver.
2. Ne fermez pas votre éditeur. Un fichier ouvert peut encore contenir l’ancien texte, et **Annuler** peut le ramener.
3. Copiez tout le dossier du projet ailleurs, avec le dossier caché `.git`. Maintenant, vous pouvez essayer sans crainte.

Regardez ensuite ce qui s’est passé :

```bash
git status
git diff
```

Si Git répond que ce n’est pas un dépôt, allez à la partie sur les fichiers sans Git.

## Un fichier est modifié ou supprimé, et il était dans un commit

Ceci remet un fichier dans l’état de votre dernier commit :

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

Cela marche aussi quand le fichier a été supprimé. Attention : tout ce qui a changé dans ce fichier depuis le dernier commit est perdu, vos propres modifications aussi. Pour en garder une partie, copiez d’abord le fichier.

Ne commencez pas par `git reset --hard` ou `git clean`. La première jette toutes les modifications qui ne sont dans aucun commit. La seconde supprime les fichiers que Git ne connaît pas, et Git ne peut pas les ramener.

## Des commits ont disparu

Après un `git reset --hard` par erreur, les commits sont en général encore là. Git tient un journal des endroits où vous étiez :

```bash
git reflog
```

Trouvez la dernière bonne ligne, par exemple `HEAD@{1}`, et donnez-lui un nom :

```bash
git branch rescue "HEAD@{1}"
```

Votre ancien état est maintenant dans la branche `rescue`. Rien d’autre n’a changé, donc vous pouvez d’abord regarder. Git garde normalement les commits perdus dans ce journal au moins 30 jours, mais seulement sur l’ordinateur où ils ont été faits.

## Vous aviez ajouté le fichier, mais sans commit

Si le fichier est passé une fois par `git add`, Git en a une copie sans nom :

```bash
git fsck --lost-found
```

Regardez dans le dossier `.git/lost-found/other`. Les fichiers y ont de longs numéros à la place des noms, alors cherchez dedans une ligne dont vous vous souvenez.

## Le fichier n’a jamais été dans Git

- **Votre éditeur.** VS Code garde un historique local : ouvrez le fichier, ou un nouveau avec le même nom, et regardez **Timeline**. Les programmes de JetBrains ont **Local History**.
- **La corbeille.** Regardez-y, mais un fichier supprimé par une commande n’y passe généralement pas.
- **Les sauvegardes.** L’Historique des fichiers sous Windows, Time Machine sous macOS ou les anciennes versions de votre dossier dans le cloud.
- **La conversation.** Si l’assistant a lu le fichier, son texte s’y trouve peut-être encore.

Si rien n’aide et que le fichier est important, arrêtez d’utiliser ce disque et essayez un programme de récupération depuis un autre.

## Pour que la prochaine fois soit sans histoire

1. Faites un commit avant chaque tâche, même pour un travail inachevé.
2. Laissez l’assistant travailler dans sa propre branche.
3. Envoyez souvent votre travail vers un dépôt distant. Un dossier de projet supprimé emporte son historique Git avec lui.
4. Approuvez les commandes une par une et [lisez-les d’abord](/guides/check-a-command/). Les commandes suppriment plus souvent des fichiers que les modifications.
5. Ne donnez jamais à un assistant le mot de passe d’une base de données en service.

## Comment ça marche dans Kloster

Dans Kloster AI Studio, l’assistant ne fait que proposer. Vous voyez la différence, vous l’approuvez, puis vous l’écrivez dans le fichier lors d’une deuxième étape. Si le fichier a changé entre-temps, l’application refuse d’écrire. Les commandes attendent aussi votre accord.

Si vous changez d’avis après l’écriture, ouvrez la modification et choisissez **Annuler cette modification**. Le fichier redevient comme avant la tâche, mais seulement si personne ne l’a modifié depuis.

Il y a des limites à connaître. L’annulation concerne les fichiers écrits par l’application, pas ce qu’une commande a fait. Une commande approuvée tourne avec vos droits et peut supprimer des fichiers, donc Git reste votre filet de sécurité. Et avec le [pilote automatique](/guides/ask-edit-or-agent/), l’application ne vous demande rien, alors ne l’utilisez que dans un projet où tout est dans un commit.
