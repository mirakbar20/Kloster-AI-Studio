---
title: Connecter votre propre fournisseur d’IA
description: Ajoutez une clé pour OpenAI, Anthropic, Gemini ou OpenRouter, ou utilisez un modèle sur votre propre ordinateur.
---

Kloster AI Studio n’est pas livré avec un modèle. Vous connectez un fournisseur avec votre propre clé, et l’application lui parle directement depuis votre ordinateur. Aucun serveur Kloster entre les deux.

## Ce qu’il vous faut

L’un de ces éléments :

- une clé pour l’API d’**OpenAI**, d’**Anthropic** ou de **Google Gemini**
- une clé pour **OpenRouter**, un service qui transmet vos requêtes aux modèles de nombreuses entreprises
- **Ollama**, un programme gratuit qui fait tourner des modèles sur votre propre ordinateur, sans clé
- l’adresse d’un serveur **compatible avec l’API d’OpenAI**, avec ou sans clé

Une clé d’API n’est pas la même chose qu’un abonnement à un site de chat. Vous la créez dans la console pour développeurs du fournisseur, et l’utilisation est facturée à part. Fixez-y une limite de dépenses mensuelle avant de commencer. C’est la protection la plus simple contre les surprises.

Créez la clé sur l’une de ces pages, et copiez-la tout de suite, car la plupart des fournisseurs ne la montrent qu’une fois :

- [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) pour Claude
- [platform.openai.com/api-keys](https://platform.openai.com/api-keys) pour les modèles derrière ChatGPT
- [aistudio.google.com/apikey](https://aistudio.google.com/apikey) pour Gemini
- [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) pour OpenRouter

## Ajouter la clé

Au premier démarrage, l’application demande un dossier de projet, puis la clé. Plus tard, vous faites la même chose dans les réglages :

1. Ouvrez **Réglages** et trouvez **Modèles et clés**.
2. Collez la clé de votre fournisseur et choisissez **Connecter**. L’application demande au fournisseur sa liste de modèles. Si cela marche, la clé marche.
3. Ouvrez **Modèles** en dessous pour envoyer une question de test à un modèle.
4. Choisissez le modèle dans la zone de message, sur l’Accueil ou dans une tâche.

La liste des modèles vient du fournisseur, donc les nouveaux modèles apparaissent sans mise à jour de l’application. Un modèle de la liste peut quand même refuser une fonction. Si un modèle n’accepte pas les outils, les modes Édition et Agent passent à un format plus simple.

## Une clé pour de nombreux modèles

Choisissez OpenRouter, puis **Se connecter avec OpenRouter**. Votre navigateur s’ouvre, vous y autorisez l’accès, et l’application enregistre la clé d’elle-même. Vous pouvez aussi coller une clé.

Avec OpenRouter, vous payez une seule entreprise et choisissez parmi des centaines de modèles. Dans l’application, la liste est triée par entreprise, et les modèles gratuits sont en haut.

Certains modèles peuvent réfléchir plus ou moins longtemps. Pour eux, un menu avec des niveaux de bas à maximum apparaît à côté du modèle. Un niveau plus élevé aide pour les tâches difficiles, mais la réponse prend plus de temps et coûte plus cher.

- Les modèles gratuits ont une limite par jour. En décembre 2026, elle était de 50 requêtes par jour pour un compte qui n’a pas acheté de crédits. Une tâche en mode Agent envoie une requête à chaque étape, donc une longue tâche peut épuiser la limite.
- Votre code va à OpenRouter, puis de là à l’entreprise qui fait tourner le modèle. C’est une entreprise de plus qu’avec votre propre clé d’Anthropic, d’OpenAI ou de Google. Lisez les règles des deux, surtout pour les modèles gratuits.

## Des modèles sur votre propre ordinateur

[Ollama](https://ollama.com/download) fait tourner des modèles sur votre ordinateur. Lancez-le, téléchargez un modèle qui sait utiliser des outils, puis choisissez Ollama dans l’application et **Trouver mes modèles**. Il n’y a ni clé ni rien à payer, et vos prompts ne quittent pas l’ordinateur. Les modèles qu’Ollama fait tourner sur ses propres serveurs ne sont pas affichés.

Attendez-en moins que des grands modèles. Un petit modèle fait plus d’erreurs, une tâche peut prendre des minutes, et une longue tâche demande plus de mémoire.

## Où la clé est gardée

La clé va dans le coffre à mots de passe de votre système d’exploitation : le Gestionnaire d’identification sous Windows, le Trousseau sous macOS et Secret Service sous Linux. Elle n’est écrite ni dans la base de données de l’application, ni dans ses réglages, ni dans ses journaux. Une fois enregistrée, l’application ne peut plus vous la montrer. Pour la changer, collez-en une nouvelle.

Sous Linux, un service de mots de passe comme GNOME Keyring doit être actif. Sans lui, l’application ne peut pas garder de clé et vous le dit.

## Utiliser votre propre serveur

Choisissez **Autre**. Pour DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq et LM Studio, l’adresse est déjà prête dans la liste. Pour tout autre serveur compatible avec l’API d’OpenAI, saisissez-la vous-même. Un seul serveur de ce type peut être connecté à la fois. Les règles pour l’adresse sont strictes exprès :

- Le simple `http` est accepté pour cet ordinateur, par exemple `http://localhost:1234/v1`.
- Pour un autre ordinateur de votre réseau privé, le simple `http` ne marche que sans clé.
- Tout le reste demande `https`.
- Si vous changez l’adresse du serveur, la clé enregistrée est retirée. Une clé appartient au serveur pour lequel vous l’avez saisie, vous devez donc la coller de nouveau.

Avec un modèle sur votre propre ordinateur, vos prompts ne le quittent pas.

## Si ça ne marche pas

**Le test dit que la clé n’est pas acceptée.** Vérifiez qu’il ne manque pas un caractère au début ou à la fin, et que la clé est bien celle du fournisseur choisi. Certains fournisseurs demandent aussi un moyen de paiement avant qu’une nouvelle clé ne marche.

**La liste des modèles est vide.** Votre serveur n’en propose peut-être pas. Cherchez l’adresse des modèles dans sa documentation.

**Ça marchait hier.** Regardez d’abord votre utilisation et votre limite de dépenses dans la console du fournisseur.

**La connexion échoue au travail.** Un réseau d’entreprise peut bloquer l’adresse. L’application ne suit pas les redirections, donc une page de connexion du réseau ressemble aussi à un échec.
