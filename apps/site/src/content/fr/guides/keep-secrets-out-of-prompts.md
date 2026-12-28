---
title: Garder les mots de passe et les clés hors des prompts
description: Où les secrets se glissent dans un prompt, comment préparer un projet pour l’éviter et que faire si l’un d’eux est sorti.
---

Tout ce que vous envoyez à un modèle d’IA quitte votre ordinateur. Le fournisseur le reçoit et le garde aussi longtemps que le disent ses conditions. Pour la plupart du code, c’est acceptable. Pour un mot de passe, non, et les secrets voyagent dans les prompts plus souvent qu’on ne le pense, en général par accident.

## Où ils se glissent

- **Fichiers joints.** Vous joignez un fichier de configuration pour poser une question sur un réglage. Le mot de passe de la base de données est quatre lignes plus bas.
- **Sortie du terminal.** Vous collez une erreur. Au-dessus de l’erreur, l’outil a affiché tout son environnement.
- **Journaux.** Les journaux de requêtes contiennent souvent des tokens de session dans les en-têtes ou les adresses web.
- **Chaînes de connexion.** `postgres://app:hunter2@db.example.com/shop` ressemble à une adresse, mais contient un mot de passe.
- **Tests et exemples.** Quelqu’un a utilisé une vraie clé « juste pour l’instant » il y a deux ans.

Un assistant qui lit des fichiers tout seul ajoute un chemin de plus : il peut ouvrir un fichier avec des secrets parce qu’il semblait utile.

## Préparez le projet pour qu’une fuite soit difficile

1. Gardez les secrets dans des fichiers aux noms habituels, comme `.env`, `*.pem` et `credentials.json`. Les outils connaissent ces noms et peuvent les ignorer.
2. Ajoutez au dépôt un fichier d’exemple sans vraies valeurs. `.env.example` dit aux gens et aux assistants quels réglages existent, donc personne n’a besoin d’ouvrir le vrai.
3. Lisez les secrets depuis l’environnement dans le code. Un fichier source peut alors toujours être partagé sans risque.
4. Ajoutez les vrais fichiers à `.gitignore` dès le premier jour, pas après la première erreur.

## Nettoyez le texte avant de le coller

Lisez-le une fois de haut en bas et cherchez les longues chaînes aléatoires, les mots `key`, `token`, `secret` et `password`, et tout ce qui suit un deux-points dans une adresse web. Remplacez la valeur mais gardez la forme :

```text
Authorization: Bearer [removed]
postgres://app:[removed]@db.example.com/shop
```

Le modèle a besoin de la forme pour vous aider. Il n’a jamais besoin de la valeur.

## Si un secret est quand même parti

Supprimer la conversation ne le fait pas revenir. Considérez le secret comme public :

1. Créez-en un nouveau et mettez-le en service.
2. Désactivez l’ancien auprès du service qui l’a émis.
3. Regardez le journal d’activité de ce service pour la période entre les deux.
4. Trouvez comment il est entré dans le prompt, et fermez ce chemin.

Faites-le dans cet ordre. Chercher à qui la faute peut attendre. L’ancienne clé, non.

## Comment ça marche dans Kloster

Les fichiers qui contiennent d’habitude des secrets sont cachés dans la liste des fichiers et ne peuvent être ni affichés, ni joints, ni lus par l’assistant. La liste couvre les fichiers `.env`, les clés privées, les identifiants de services cloud et de gestionnaires de paquets, les bases de mots de passe, les états Terraform et les copies de sauvegarde de tout cela. Les fichiers qui se terminent par `.example` restent visibles.

La sortie des commandes est analysée à la recherche de formats de tokens courants, et ce qui correspond est retiré avant que le texte ne soit enregistré ou envoyé. Cela ne détecte que les formats connus. Un mot de passe qui ressemble à un mot ordinaire passera, donc le conseil de lecture ci-dessus reste valable.

Votre propre clé de fournisseur est gardée dans le coffre à mots de passe de votre système d’exploitation. L’application ne la montre plus jamais une fois enregistrée.
