---
title: Télécharger Kloster AI Studio
description: Comment ouvrir l’application la première fois et ce qu’il vous faut.
---

{{#unpublished}}
## Pourquoi il n’y a pas encore de fichier

Les installateurs fonctionnent dans nos tests automatiques sous Windows, macOS et Ubuntu, mais la première version n’est pas sortie. D’ici là, ne faites confiance à aucun installateur Kloster venant d’un autre site. Vous pouvez [compiler l’application à partir de son code source](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## L’ouvrir la première fois

Les fichiers viennent des [versions du projet sur GitHub]({{repository}}/releases/latest). N’utilisez pas d’installateur Kloster venant d’un autre site.

{{#windows-unsigned}}
### Windows

Notre installateur n’a pas encore de signature payante, donc Windows ne peut pas dire qui l’a fait. Il affiche « Windows a protégé votre ordinateur ». Vérifiez le fichier comme expliqué plus bas, puis choisissez **Informations complémentaires** et **Exécuter quand même**.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Notre application n’est pas encore enregistrée auprès d’Apple, donc macOS ne l’ouvre pas tout de suite.

1. Ouvrez le fichier `.dmg` et faites glisser l’application dans le dossier Applications.
2. Ouvrez l’application une fois. macOS dit qu’il ne peut pas la vérifier. Choisissez **Terminé**.
3. Ouvrez **Réglages Système**, puis **Confidentialité et sécurité**. Descendez et choisissez **Ouvrir quand même**.

macOS ne le demande qu’une fois.

{{/macos-unsigned}}
{{#linux}}
### Linux

Sous Ubuntu et Debian, ouvrez le fichier `.deb` avec la logithèque, ou installez-le dans le terminal :

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

Une AppImage est un seul fichier que vous n’installez pas. Autorisez son exécution, puis lancez-la :

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

Si elle dit que FUSE manque, lancez-la ainsi :

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Pour garder une clé, l’application a besoin d’un service de mots de passe actif, comme GNOME Keyring.

{{/linux}}
## Vérifier le fichier

Chaque version a une liste de [sommes de contrôle SHA-256]({{repository}}/releases/latest/download/SHA256SUMS). Si la somme de votre fichier est dans la liste, le fichier est arrivé tel que nous l’avons publié. Cette commande l’affiche :

| Système | Commande               |
| ------- | ---------------------- |
| Windows | `Get-FileHash <file>`  |
| macOS   | `shasum -a 256 <file>` |
| Linux   | `sha256sum <file>`     |

## Nouvelles versions

L’application vous prévient quand une nouvelle version est sortie et l’installe quand vous cliquez sur « Mettre à jour et redémarrer ». Vos tâches et vos réglages restent. Un `.deb` ne peut pas se mettre à jour tout seul : installez le nouveau fichier par-dessus l’ancien.

{{/published}}
## Ce qu’il vous faut d’autre

- Une clé d’OpenAI, d’Anthropic, de Google Gemini ou d’OpenRouter, ou bien Ollama avec un modèle sur votre ordinateur, ou un serveur compatible avec l’API d’OpenAI. [Comment connecter un fournisseur](/guides/connect-an-ai-provider/)
- Un dossier de projet sur votre ordinateur. L’application n’ouvre pas de dossiers distants.

## Ce que ça coûte

L’application est gratuite. Avec votre propre clé, vous n’avez pas besoin de compte, et votre fournisseur d’IA vous facture ce que vous utilisez, à ses propres prix.
