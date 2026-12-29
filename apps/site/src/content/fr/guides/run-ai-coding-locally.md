---
title: Faire tourner une IA pour coder sur votre ordinateur
description: Ce dont Ollama a besoin, quel modèle tient dans votre mémoire, pourquoi la taille du contexte compte et ce qu’un petit modèle sait faire.
---

Un modèle sur votre propre ordinateur n’a pas de limite par jour, ne coûte rien par requête et garde votre code chez vous. En échange, c’est votre ordinateur qui travaille, et les réponses sont plus faibles que celles des grands modèles payants. Ce guide vous aide à choisir un modèle qui tient et à éviter l’erreur la plus courante : un contexte trop petit.

## Ce qu’il vous faut

[Ollama](https://ollama.com/download) est un programme gratuit qui télécharge et fait tourner des modèles. C’est la mémoire qui décide de tout. Le modèle entier devrait tenir dans la mémoire de votre carte graphique. Sinon, une partie tourne sur le processeur. Cela marche, mais c’est bien plus lent.

La taille du téléchargement est une bonne première estimation. Ajoutez quelques gigaoctets pour le texte que le modèle doit garder en tête, et laissez de la place à l’éditeur et au navigateur.

## Choisissez un modèle qui sait utiliser des outils

Un assistant lit des fichiers et propose des modifications grâce à des outils. Un modèle qui ne sait pas s’en servir ne peut que discuter, alors cherchez la marque `tools` sur sa page dans la [bibliothèque d’Ollama](https://ollama.com/search?c=tools). Quelques exemples, avec les tailles de décembre 2026 :

- `qwen3:4b` est un téléchargement de 2,5 Go. Il tient presque partout et convient aux questions courtes.
- `qwen3:8b` fait 5,2 Go. C’est un début raisonnable pour une carte de 8 Go.
- `gpt-oss:20b` fait 14 Go et demande une carte de 16 Go ou plus pour être rapide.
- `qwen3-coder:30b` fait 19 Go. Il est fait pour le code et veut 24 Go ou plus.

Les noms qui finissent par `-cloud` ne tournent pas sur votre ordinateur. Ollama les fait tourner sur ses propres serveurs, donc votre texte quitte votre ordinateur.

## Lancez-le et regardez où il tourne

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

La première commande télécharge le modèle, la deuxième ouvre une discussion. Pendant que le modèle est chargé, lancez la troisième dans un autre terminal. La colonne `PROCESSOR` montre où le modèle travaille. L’idéal est `100% GPU`. Si une grande partie est sur le CPU, prenez un modèle plus petit.

## Le contexte : pourquoi il oublie votre fichier

Le contexte est tout ce que le modèle voit à la fois : votre tâche, les fichiers lus et ses propres réponses. Sur une carte de moins de 24 Go, Ollama commence avec environ 4 000 tokens. C’est à peu près un fichier moyen. Quand le reste ne tient pas, le modèle ne se plaint pas. Il répond simplement comme s’il n’avait jamais vu le début.

[Ollama conseille](https://docs.ollama.com/context-length) au moins 64 000 tokens pour les outils de programmation. La taille se règle dans les réglages de l’application Ollama. Un contexte plus grand demande plus de mémoire, donc regardez de nouveau où tourne le modèle.

Si votre carte est trop petite pour cela, donnez des tâches plus petites : un fichier, une modification, puis une nouvelle tâche.

## Ce qu’un petit modèle fait bien

- Expliquer une fonction ou un message d’erreur.
- Écrire un test pour du code qui marche déjà.
- Renommer et faire des modifications simples dans un seul fichier.
- Écrire une expression régulière ou un court script.

Il s’en sort moins bien avec une modification dans de nombreux fichiers, une bibliothèque rare ou une longue tâche en beaucoup d’étapes. Il invente aussi plus souvent des fonctions, alors lisez [chaque modification](/guides/review-an-ai-change/) et lancez vos tests.

## Est-ce vraiment privé ?

Ollama dit ne pas voir vos prompts quand un modèle tourne sur votre ordinateur. Deux choses peuvent quand même envoyer du texte dehors : un modèle `-cloud`, et un outil que vous reliez à votre assistant, comme une recherche sur le web. Sans elles, vous pouvez même débrancher le câble réseau et continuer à travailler.

## Comment ça marche dans Kloster

Lancez Ollama, choisissez-le dans Kloster AI Studio, puis **Trouver mes modèles**. Il n’y a ni clé ni compte.

L’application règle le contexte elle-même. Elle commence avec environ 16 000 tokens et monte jusqu’à 131 000 quand une tâche le demande, donc vous n’avez rien à changer dans Ollama. Quand il grandit, Ollama recharge le modèle, et cette étape prend plus de temps. Les modèles qu’Ollama fait tourner sur ses propres serveurs ne sont pas affichés.

Si vous utilisez LM Studio, choisissez **Autre**. Son adresse est déjà dans la liste. Vous en saurez plus sur les deux dans [le guide pour connecter un modèle](/guides/connect-an-ai-provider/).
