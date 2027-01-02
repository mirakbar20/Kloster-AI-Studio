---
title: Voir ce qui quitte votre ordinateur
description: Quelles données Kloster garde sur votre ordinateur, ce qu’il envoie à votre fournisseur d’IA et comment les supprimer.
---

Kloster AI Studio tourne sur votre ordinateur et y enregistre ses données. Certaines données doivent partir, parce que le modèle tourne ailleurs. Cette page donne la liste des deux côtés, pour que vous puissiez décider pour quels projets l’utiliser.

## Ce qui reste sur votre ordinateur

- **Les fichiers de votre projet.** L’application les lit dans le dossier que vous avez choisi. Elle n’envoie pas le projet et ne le copie pas.
- **Les conversations, les exécutions et la sortie des commandes.** Elles sont gardées dans un fichier de base de données, `kloster.db`, dans votre profil utilisateur. Les images jointes y sont aussi.
- **Vos clés de fournisseur et les clés des serveurs MCP.** Elles sont dans le coffre à mots de passe de votre système d’exploitation.
- **Vos serveurs MCP et vos compétences.** La liste des serveurs et une copie de chaque compétence sont dans la même base de données.
- **Vos réglages,** comme la langue de l’application.

- **Une courte liste de problèmes.** Quand quelque chose échoue, l’application note l’heure, sa version et un code, mais aucun code de votre projet, aucune clé et aucun message. Elle garde 50 entrées au plus pendant 30 jours.
- **Une copie de la base de données d’avant une mise à jour,** quand la mise à jour change la base. L’application la supprime quand elle démarre après 30 jours.

{{#accounts-only}}Vous pouvez créer un compte Kloster, mais rien dans l’application n’en a besoin. Si vous le faites, notre serveur reçoit votre adresse e-mail et votre adresse IP, et jamais vos tâches, vos fichiers ni vos clés.{{/accounts-only}}{{#no-accounts}}Il n’y a pas de compte Kloster.{{/no-accounts}} L’application n’envoie ni statistiques d’utilisation ni rapports de plantage. Si vous voulez de l’aide, ouvrez **Réglages**, puis **Aide**. Sous **Signaler un problème**, lisez le texte, puis copiez-le ou choisissez **Écrire un e-mail**, qui le place dans votre logiciel de messagerie. Rien ne part avant que vous ne l’envoyiez.

## Ce qui va à votre fournisseur

Quand vous envoyez un message, l’application envoie ceci au fournisseur que vous avez choisi :

- en mode Question, votre message, les messages précédents de la conversation et des copies des fichiers que vous avez joints
- en mode Édition et Agent, votre message, les noms des fichiers joints, le nom du projet, la liste de ses fichiers de premier niveau et chaque partie de fichier que le modèle a demandé à lire
- les résultats de vos décisions : quelles modifications ont été appliquées, et la sortie des commandes que vous ou le pilote automatique avez lancées
- en mode Édition et Agent, les noms, descriptions et outils des serveurs MCP et des compétences activés, les compétences que le modèle lit et les réponses des serveurs
- en mode Édition et Agent, les notes que le modèle a prises pour lui-même lors d’échanges précédents de la même exécution. La plupart des fournisseurs les envoient sous une forme qu’eux seuls peuvent lire, et ils les attendent en retour. L’application les garde dans sa base de données jusqu’à la fin de l’exécution, puis les supprime.
- les images que vous avez jointes, et les règles de `AGENTS.md` ou `CLAUDE.md` dans votre projet
- en mode Édition et Agent, le texte des pages web que vous ou le pilote automatique avez autorisées

Ces données vont à l’adresse de vos réglages de fournisseur. Ce qui leur arrive ensuite dépend du fournisseur. Cherchez deux choses dans ses conditions : combien de temps les prompts sont gardés, et s’ils servent à l’entraînement. Les règles pour l’API sont souvent différentes de celles du site de chat de la même entreprise. Avec une clé OpenRouter, les données vont à OpenRouter, puis de là à l’entreprise qui fait tourner le modèle choisi.

## Ce que reçoivent les serveurs MCP

Il n’y en a aucun tant que vous n’en ajoutez pas dans les **Réglages**, sous **Serveurs MCP**. Le modèle peut alors demander une action du serveur, comme une recherche ou un nouveau ticket. Vous voyez le serveur, l’action et toutes les données avant tout envoi. Le pilote automatique l’envoie sans demander.

Un serveur sur internet reçoit ces données, les clés que vous avez saisies pour lui et votre adresse IP. Un serveur sur votre ordinateur est un programme avec tous vos droits d’utilisateur : il peut lire des fichiers et utiliser le réseau de lui-même, et Kloster ne le limite pas. N’ajoutez que des serveurs auxquels vous faites confiance, et retirez ceux que vous n’utilisez plus.

## Ce que reçoivent les sites web

En mode Édition et Agent, le modèle peut demander à lire une page du web. Vous voyez l’adresse entière avant tout envoi. Le pilote automatique l’ouvre sans demander. Le site reçoit l’adresse, votre adresse IP ainsi que le nom et la version de l’application, mais ni cookies ni connexions. Une adresse peut transporter des mots de votre projet, alors lisez-la jusqu’au bout.

## Ce que voit GitHub

Une application installée avec notre installateur demande à GitHub s’il y a une nouvelle version : quand elle s’ouvre, et toutes les 12 heures. La demande ne contient ni votre version, ni votre système, ni rien sur vous. Comme tout serveur web, GitHub voit votre adresse IP. Si vous cliquez sur « Mettre à jour et redémarrer », l’application télécharge la nouvelle version depuis GitHub. Elle n’installe rien d’elle-même.

Vous pouvez désactiver la recherche dans les Réglages, sous « Mises à jour ». Une copie que vous avez compilée à partir du code source ne cherche jamais.

## Ce qui se passe avec les liens

Un lien dans une réponse s’ouvre dans votre navigateur, mais seulement après votre accord. D’abord, votre système affiche le site et l’adresse entière. Lisez-la : un modèle pourrait mettre une partie de votre projet dans l’adresse, et le site la recevrait.

## Ce qui est retenu

Les fichiers qui contiennent d’habitude des secrets ne sont pas montrés au modèle et ne peuvent pas être joints. Les formats de tokens connus sont retirés de la sortie des commandes. Les deux sont des filets de sécurité qui ont des trous. [Garder les mots de passe et les clés hors des prompts](/guides/keep-secrets-out-of-prompts/) explique ce qui leur échappe.

## Où se trouve la base de données

| Système | Dossier                                           |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**La base de données est chiffrée** à partir de la version 0.2.5. Sa clé est dans le coffre de mots de passe de votre système. Dans **Paramètres → Sécurité**, vous pouvez enregistrer un fichier de récupération : sans lui ni la clé, l’historique ne s’ouvre pas, par exemple après une réinstallation du système. Gardez ce fichier à part et ne le montrez à personne. Le chiffrement n’arrête pas les autres programmes lancés sous votre compte, car ils peuvent eux aussi interroger le coffre. Sur un ordinateur sans coffre de mots de passe, ce qui arrive sous Linux, la base reste lisible et **Paramètres → Sécurité** le dit. Un chiffrement de disque, comme BitLocker ou FileVault, reste utile.

## Supprimer vos données

- Pour supprimer une tâche avec ses messages, ouvrez-la et choisissez la corbeille à côté de son titre. Si l’application a été mise à jour au cours des 30 derniers jours, la copie d’avant la mise à jour peut encore contenir la tâche. C’est le fichier `kloster-before-update.db` dans le dossier ci-dessus, et vous pouvez le supprimer.
- Pour supprimer la liste des problèmes, choisissez **Vider la liste** dans les réglages, sous **Aide**.
- Pour tout supprimer, fermez l’application et supprimez le dossier ci-dessus. Retirez ensuite du coffre à mots de passe de votre système les entrées qui commencent par `ai.kloster.studio`.

Supprimer les données locales ne supprime pas ce qu’un fournisseur a enregistré. Utilisez pour cela les outils du fournisseur.

## Avant de l’utiliser au travail

Demandez à qui appartient le code et si vous pouvez en envoyer des parties au fournisseur que vous voulez utiliser. Beaucoup d’entreprises ont une liste de fournisseurs autorisés. Si la vôtre n’en autorise aucun, un modèle sur votre propre ordinateur est une option : avec un serveur local, les prompts ne quittent pas la machine.
