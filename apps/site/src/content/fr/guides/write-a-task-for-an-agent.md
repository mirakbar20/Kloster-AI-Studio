---
title: Écrire une tâche qu’un agent IA peut terminer
description: Quatre informations dont chaque tâche a besoin, la taille qu’elle doit avoir et quand recommencer.
---

Un agent qui travaille en plusieurs étapes peut accomplir un travail étonnant à partir d’un seul message. Il peut aussi dépenser toutes ses étapes pour la mauvaise chose. La différence est surtout dans le message. Vous n’avez pas besoin de mots spéciaux, mais quatre informations aident à chaque fois.

## Dites où, quoi, comment vérifier et ce qu’il ne faut pas toucher

Comparez ces deux tâches :

> Améliore le formulaire de connexion.

> Dans `src/auth/login-form.ts`, affiche une erreur quand l’e-mail n’est pas valide ou que le mot de passe est vide. Utilise la fonction `isEmail` que nous avons déjà. Ne change pas le code réseau. Lance les tests de `src/auth` à la fin.

La seconde est plus longue, mais elle supprime quatre suppositions : quel fichier, ce que veut dire « améliorer », s’il faut écrire une nouvelle fonction et quand le travail est terminé.

- **Où.** Nommez le fichier ou le dossier. Si vous ne le connaissez pas, dites-le et demandez d’abord cela : « Trouve où le total est calculé et dis-le-moi avant de changer quoi que ce soit. »
- **Quoi.** Décrivez le résultat que verrait un utilisateur ou un test, pas le code que vous imaginez.
- **Comment vérifier.** Nommez une commande, ou décrivez un cas : « Une commande sans article doit afficher 0,00. »
- **Ce qu’il ne faut pas toucher.** Une ligne vous évite une modification qui renomme aussi vos variables.

## Gardez-la assez petite pour la relire

La bonne taille n’est pas ce que l’agent peut faire. C’est ce que vous pouvez lire avec attention. Si vous prévoyez plus de cinq fichiers environ ou deux cents lignes modifiées, divisez la tâche. De bons endroits où couper :

1. Demandez d’abord un plan, avec les fichiers qu’il toucherait. Corrigez le plan, cela ne coûte presque rien.
2. Déplacez ensuite du code sans changer le comportement.
3. Changez ensuite le comportement.

Un déplacement et un changement de comportement dans la même modification sont difficiles à relire, car chaque ligne semble nouvelle.

## Donnez la raison

« Les commandes de plus de 1 000 demandent une deuxième confirmation, parce que le support reçoit des demandes de remboursement pour des fautes de frappe » permet au modèle de bien choisir quand il rencontre un cas que vous avez oublié. Sans la raison, il suit la tâche à la lettre et s’arrête là.

## Mettez les faits dans la tâche, pas dans votre tête

L’agent ne sait pas que le serveur de test est lent, que `utils-old.ts` va bientôt être supprimé ou que le design a changé lundi. Si une nouvelle personne dans l’équipe devait le savoir, écrivez-le. Les faits toujours vrais ont leur place dans un fichier du projet, pour ne les écrire qu’une fois.

## Continuer ou recommencer

Dans une longue conversation, les vieux messages prennent de la place dans ce que le modèle peut lire et le ramènent vers la tâche précédente. Choisissez **Nouvelle tâche** quand le sujet change.

Si une exécution tourne mal, ne discutez pas longtemps avec elle. Refusez les modifications, ajoutez l’information manquante au premier message et envoyez-le de nouveau.

## Comment ça marche dans Kloster

Le mode Agent a une limite par exécution : jusqu’à 25 échanges avec le modèle et jusqu’à 100 appels d’outils, comme lire un fichier ou y chercher. Le mode Édition est plus petit, avec dix échanges et 40 appels d’outils. À la limite, l’exécution se met en pause et vous pouvez la laisser continuer. Quand une exécution a besoin de vous, elle s’arrête et attend. Les modifications et les commandes restent dans la conversation, même après la fermeture de l’application, et **Continuer** reprend à cet endroit.

Chaque exécution part du message que vous envoyez avec elle et ne lit pas la conversation précédente. Écrivez donc chaque tâche pour qu’elle se suffise à elle-même, même la deuxième dans la même conversation.

Les limites sont voulues. Chaque échange coûte des tokens, et une tâche qui ne tient pas aurait souvent dû en être deux.
