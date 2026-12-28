---
title: Compiler Kloster AI Studio à partir du code source
description: Les outils nécessaires sous Windows, Linux et macOS, les quatre commandes et les solutions aux problèmes courants.
---

{{#published}}
La plupart des gens n’ont pas besoin de cette page : [téléchargez plutôt l’installateur](/download/). Compilez l’application vous-même si vous voulez d’abord lire ou modifier le code.

{{/published}}
{{#unpublished}}
Il n’y a pas encore d’installateur public. En attendant sa sortie, vous pouvez compiler l’application vous-même.

{{/unpublished}}
Il faut quatre commandes. La première compilation est lente, car elle compile la partie native de l’application.

## Ce qui a été testé

| Système          | État                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Windows 10 et 11 | Compilée, installée et utilisée                                                                                        |
| Ubuntu           | Installée, lancée et supprimée par nos tests automatiques                                                              |
| macOS            | Installée, lancée et supprimée par nos tests automatiques : macOS 15 avec une puce Intel, macOS 26 avec une puce Apple |

## Installer les outils

Il vous faut ceci sur tous les systèmes :

- **Node.js** 20.19 ou plus récent. Nous utilisons la version 24.
- **pnpm** 12. Lancez `corepack enable`, ou `npm install -g pnpm@12` si votre Node.js n’a pas Corepack.
- **Rust**, la version stable actuelle, depuis [rustup.rs](https://rustup.rs/).
- **Git**.

**Sous Windows**, installez aussi les Visual Studio Build Tools 2022 avec « Développement Desktop en C++ » et un SDK Windows récent. Le moteur WebView2 fait déjà partie de Windows 11.

**Sous Ubuntu ou Debian**, installez les bibliothèques du système :

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Pour les autres systèmes, suivez la [liste des prérequis de Tauri](https://tauri.app/start/prerequisites/).

## Compiler et lancer

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

L’application s’ouvre dans sa propre fenêtre. `pnpm dev` sans `tauri` ouvre plutôt un aperçu dans le navigateur. L’aperçu montre l’interface, mais il ne peut ni ouvrir de projets ni envoyer de tâches.

## Créer un installateur pour vous

Ceci crée les installateurs pour le système que vous utilisez :

```bash
pnpm --filter @kloster/desktop tauri build
```

Vous les trouvez dans `apps/desktop/src-tauri/target/release/bundle/` : un fichier d’installation sous Windows, un `.dmg` sous macOS, une AppImage et un `.deb` sous Linux. Windows affiche un avertissement SmartScreen quand vous lancez le fichier d’installation, car il n’est pas signé. C’est normal pour un fichier que vous avez compilé vous-même. N’ignorez pas le même avertissement pour un fichier que quelqu’un d’autre vous a envoyé.

Une copie que vous avez compilée ne cherche pas de nouvelles versions. Pour la mettre à jour, récupérez le nouveau code source et compilez de nouveau.

## Premier démarrage

1. **Choisissez un dossier de projet.** Prenez un seul projet, pas tout votre dossier utilisateur. Les outils de fichiers peuvent atteindre tout ce qui est dedans et rien de ce qui est dehors.
2. **Connectez un modèle.** [Connecter votre propre fournisseur d’IA](/guides/connect-an-ai-provider/) décrit les étapes.
3. **Écrivez votre première tâche.** Commencez par une question en mode Question.

## Problèmes courants

**« Port 1420 is already in use. »** Une autre copie tourne encore. Fermez sa fenêtre ou arrêtez son processus dans le terminal.

**« link.exe not found » sous Windows.** La partie C++ manque dans les Build Tools. Ajoutez-la dans Visual Studio Installer et ouvrez un nouveau terminal.

**Une bibliothèque avec « webkit2gtk » manque sous Linux.** Les paquets ci-dessus ne sont pas installés, ou votre distribution est trop ancienne pour avoir la version 4.1.

**Le disque est plein.** Le dossier de compilation de Rust atteint plusieurs gigaoctets. Vous pouvez supprimer `apps/desktop/src-tauri/target` à tout moment. La compilation suivante le recrée.

**L’application démarre et se ferme aussitôt.** Une seule copie peut tourner à la fois. Cherchez une fenêtre déjà ouverte.

Si autre chose ne va pas, [ouvrez un ticket](https://github.com/mirakbar20/Kloster-AI-Studio/issues) avec votre système, la commande et les dernières lignes de la sortie. Retirez d’abord les données personnelles du texte.
