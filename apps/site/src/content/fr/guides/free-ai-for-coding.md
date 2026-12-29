---
title: Comment utiliser l’IA pour coder gratuitement
description: Des modèles gratuits, le niveau gratuit de Gemini et des modèles sur votre ordinateur. Leurs limites, ce que devient votre code et lequel choisir.
---

L’IA peut vraiment vous aider avec du code sans abonnement payant. Il y a trois façons honnêtes de le faire, et chacune a un prix qui n’est pas de l’argent : une limite par jour, vos données ou le travail de votre propre ordinateur. Ce guide les compare, avec les limites de décembre 2026.

## Trois façons de ne rien payer

- **Les modèles gratuits d’OpenRouter.** Un seul compte ouvre de nombreux modèles, et certains sont gratuits, avec une limite par jour.
- **Le niveau gratuit de l’API Gemini.** Google offre certains de ses modèles dans des limites fixées.
- **Un modèle sur votre propre ordinateur.** Ni limite ni compte, mais il faut assez de mémoire.

Un compte gratuit sur un site de discussion est autre chose. Vous y parlez avec un modèle dans le navigateur, mais il ne vous donne pas de clé d’API. Or un programme qui travaille avec vos fichiers a besoin de cette clé.

## Les modèles gratuits d’OpenRouter

Le nom des modèles gratuits finit par `:free`. Les [limites](https://openrouter.ai/docs/api-reference/limits) dépendent de vos achats de crédits passés :

- Un compte qui a acheté moins de 10 crédits a 50 requêtes par jour vers les modèles gratuits.
- Un compte qui a acheté 10 crédits ou plus a 1 000 requêtes par jour. Un crédit vaut un dollar américain.
- Les deux ont au plus 20 requêtes par minute.

Gardez un solde au-dessus de zéro. Avec un solde négatif, même les modèles gratuits peuvent refuser de répondre.

Regardez les réglages de confidentialité avant votre première tâche. OpenRouter transmet votre texte à l’entreprise qui fait tourner le modèle, et certaines peuvent s’en servir pour l’entraînement. Vous pouvez l’interdire, séparément pour les modèles gratuits et payants. Il restera peut-être moins de modèles gratuits ensuite.

## Le niveau gratuit de Gemini

Google propose un [niveau gratuit](https://aistudio.google.com/docs/pricing) pour certains modèles. Les limites appartiennent à votre projet, pas à une clé, et vous les voyez dans [AI Studio](https://aistudio.google.com/rate-limit). Le compte du jour repart à minuit, heure du Pacifique.

Lisez d’abord deux points des [conditions](https://aistudio.google.com/docs/terms). Il faut avoir 18 ans ou plus pour utiliser l’API. Et au niveau gratuit, Google se sert de ce que vous envoyez pour améliorer ses produits, et des personnes peuvent le lire. Google demande lui-même de ne rien y envoyer de confidentiel. Au niveau payant, vos prompts ne servent pas à cela.

## Ce qu’est une requête, et pourquoi 50 partent vite

Une question dans une discussion est une requête. Un assistant qui travaille par étapes est différent : il lit un fichier, cherche, lit un autre fichier et propose une modification. Chaque étape est une requête. Une tâche de dix étapes utilise dix de vos 50 requêtes, donc un après-midi de travail peut finir après cinq tâches.

Quatre habitudes font durer la limite :

1. Demandez d’abord, modifiez ensuite. Une bonne question sur le code évite beaucoup d’étapes inutiles.
2. Nommez le fichier. « Regarde dans `src/cart.ts` » évite la recherche.
3. Donnez une seule tâche à la fois et dites quel doit être le résultat.
4. Commencez une nouvelle tâche pour un nouveau sujet. Une longue conversation est renvoyée à chaque étape.

## Lequel choisir

- **Pour essayer aujourd’hui :** un modèle gratuit d’OpenRouter. Cela prend quelques minutes et marche sur un ordinateur modeste.
- **Pour du code privé :** un modèle sur votre propre ordinateur. Lisez [comment le lancer](/guides/run-ai-coding-locally/).
- **Pour le travail de tous les jours :** une clé payante avec une limite de dépenses par mois. Vous payez ce que vous utilisez, et les modèles puissants se trompent moins que les petits modèles gratuits.

Les modèles gratuits vont et viennent. Si l’un disparaît ou répond lentement, choisissez-en un autre dans la liste.

## Comment ça marche dans Kloster

Kloster AI Studio est une application gratuite pour Windows, macOS et Linux. Elle n’a pas de modèle à elle, donc vous connectez l’une des trois solutions :

- Pour OpenRouter, choisissez **Se connecter avec OpenRouter**. Les modèles gratuits sont en haut de la liste.
- Pour Gemini, collez votre clé.
- Pour Ollama, lancez-le et choisissez **Trouver mes modèles**. Aucune clé n’est nécessaire.

Les requêtes vont directement de votre ordinateur à l’entreprise que vous avez choisie, sans serveur Kloster entre les deux. Les étapes sont dans [le guide pour connecter un modèle](/guides/connect-an-ai-provider/).
