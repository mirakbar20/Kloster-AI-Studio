<h1><a href="https://www.kloster-ai.com/fr/"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/cover-phone.png"><img src="docs/assets/readme/fr/cover.png" width="100%" alt="Kloster AI Studio. Votre code. Vos règles."></picture></a></h1>

<p align="center">
  Une application de bureau pour coder avec l’IA.<br>
  Elle vous montre chaque modification de fichier et chaque commande avant que quoi que ce soit ne se passe.
</p>

<p align="center">
  <a href="README.uz.md">Oʻzbekcha</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.md">English</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.es.md">Español</a> ·
  <b>Français</b> ·
  <a href="README.pt.md">Português (Brasil)</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.zh.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest"><b>Télécharger</b></a> ·
  <a href="https://www.kloster-ai.com/fr/">Site</a> ·
  <a href="https://www.kloster-ai.com/fr/guides/">Guides</a>
</p>

<a href="https://www.kloster-ai.com/fr/"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/app-phone.png"><img src="docs/assets/readme/fr/app.png" width="100%" alt="La fenêtre de l’application avec la tâche « Vérifier le formulaire de connexion ». La modification proposée de login-form.ts a une ligne supprimée et sept lignes ajoutées ; en dessous se trouvent les boutons Approuver la modification et Refuser."></picture></a>

<h2><a name="what" href="#what"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/what-phone.png"><img src="docs/assets/readme/fr/what.png" width="100%" alt="Ce que c’est"></picture></a></h2>

Vous ouvrez un dossier avec votre code et écrivez ce qu’il vous faut : expliquer quelque chose, corriger une erreur ou créer une nouvelle partie. L’IA lit le projet et propose des modifications. Vous les regardez et vous décidez. Tant que vous n’approuvez pas, vos fichiers restent comme ils étaient.

L’application est gratuite. Elle n’a pas de modèle d’IA à elle : vous en connectez un avec votre propre clé, ou vous utilisez un modèle sur votre ordinateur.

<h2><a name="modes" href="#modes"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/modes-phone.png"><img src="docs/assets/readme/fr/modes.png" width="100%" alt="Trois modes"></picture></a></h2>

<table>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/ask.svg" height="72" alt=""></td>
    <td><b>Question</b><br>Des questions sur les fichiers que vous joignez. Ne modifie rien.<br><i>« Pourquoi ce test échoue-t-il sous Windows ? »</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/edit.svg" height="72" alt=""></td>
    <td><b>Édition</b><br>Une modification précise.<br><i>« Ajoute un indicateur de chargement à la page des commandes. »</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/agent.svg" height="72" alt=""></td>
    <td><b>Agent</b><br>Un travail en plusieurs étapes, avec un plan.<br><i>« Regroupe les fonctions de date dans un seul fichier sans casser les imports. »</i></td>
  </tr>
</table>

<h2><a name="download" href="#download"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/download-phone.png"><img src="docs/assets/readme/fr/download.png" width="100%" alt="Télécharger"></picture></a></h2>

<p>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-windows-x64-setup.exe"><img src="docs/assets/readme/windows.png" height="44" alt="Télécharger pour Windows 10 ou 11"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-arm64.dmg"><img src="docs/assets/readme/mac-apple.png" height="44" alt="Télécharger pour un Mac avec puce Apple"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-x64.dmg"><img src="docs/assets/readme/mac-intel.png" height="44" alt="Télécharger pour un Mac avec puce Intel"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.deb"><img src="docs/assets/readme/deb.png" height="44" alt="Télécharger pour Ubuntu 24.04 ou plus récent et Debian (.deb)"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.AppImage"><img src="docs/assets/readme/appimage.png" height="44" alt="Télécharger pour les autres systèmes Linux (AppImage)"></a>
</p>

Windows 10 ou 11 · Mac avec puce Apple · Mac avec puce Intel · Ubuntu 24.04 ou plus récent et Debian · autres systèmes Linux.

Le Mac doit avoir macOS 13.3 ou plus récent. Les programmes d’installation ne sont pas encore signés, donc Windows et macOS affichent un avertissement au premier démarrage. La [page de téléchargement](https://www.kloster-ai.com/fr/download/) explique ce que vous verrez et comment vérifier le fichier.

<h2><a name="start" href="#start"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/start-phone.png"><img src="docs/assets/readme/fr/start.png" width="100%" alt="Pour commencer"></picture></a></h2>

1. **Choisissez un dossier de projet.** L’application travaille avec les fichiers qu’il contient et n’envoie pas le dossier.
2. **Connectez un modèle.** Collez une clé de Claude, ChatGPT ou Gemini, connectez-vous à OpenRouter, ou utilisez Ollama sur votre propre ordinateur, sans clé.
3. **Écrivez la première tâche.** Vous verrez d’abord chaque modification.

[Connecter un modèle, étape par étape](https://www.kloster-ai.com/fr/guides/connect-an-ai-provider/)

<h2><a name="more" href="#more"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/more-phone.png"><img src="docs/assets/readme/fr/more.png" width="100%" alt="Le reste"></picture></a></h2>

- Lance des commandes, par exemple des tests, après votre accord pour chacune, et montre leur sortie.
- Montre la branche Git et les fichiers modifiés.
- Utilise vos serveurs MCP et vos compétences en Édition et en Agent.
- Parle onze langues, dont le français.
- Se met à jour quand vous le demandez (sauf la version `.deb`).

<h2><a name="data" href="#data"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/data-phone.png"><img src="docs/assets/readme/fr/data.png" width="100%" alt="Vos données"></picture></a></h2>

- **Reste sur votre ordinateur :** le projet, les conversations et les clés. Les clés sont dans le coffre à mots de passe du système.
- **Va au fournisseur d’IA que vous avez choisi :** votre message, les fichiers joints, les parties du projet que le modèle lit et la sortie des commandes que vous avez lancées pour lui.
- Il n’y a pas de serveur Kloster entre les deux, et l’application ne contient ni publicité ni pistage.

[La liste complète](https://www.kloster-ai.com/fr/guides/what-leaves-your-computer/)

<h2><a name="limits" href="#limits"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/limits-phone.png"><img src="docs/assets/readme/fr/limits.png" width="100%" alt="À savoir avant"></picture></a></h2>

- C’est une version précoce. Gardez votre projet dans Git ou faites-en une copie.
- Une commande que vous approuvez n’est pas isolée : elle s’exécute avec vos droits et peut atteindre d’autres dossiers et le réseau.
- **Le pilote automatique** approuve les modifications et les commandes sans demander. Il est désactivé jusqu’à ce que vous l’activiez pour une tâche.
- La base des conversations est chiffrée à partir de la version 0.2.5. Sans coffre de mots de passe sur l’ordinateur, ce qui arrive sous Linux, elle ne l’est pas. Gardez le fichier de récupération : sans la clé, l’historique ne s’ouvre pas.
- Windows est le système le mieux testé. Peu de personnes ont encore utilisé l’application sous macOS et Linux.

<h2><a name="help" href="#help"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/help-phone.png"><img src="docs/assets/readme/fr/help.png" width="100%" alt="Aide"></picture></a></h2>

Une erreur ou une question ? Écrivez à [klosteraistudio@gmail.com](mailto:klosteraistudio@gmail.com). Pour un problème de sécurité, suivez [SECURITY.md](SECURITY.md).

<h2><a name="developers" href="#developers"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/developers-phone.png"><img src="docs/assets/readme/fr/developers.png" width="100%" alt="Développeurs"></picture></a></h2>

Construite avec Tauri 2, Rust, React et TypeScript. Pour la lancer depuis le code source, il vous faut Node.js, pnpm et Rust ([guide complet](https://www.kloster-ai.com/fr/guides/build-from-source/)) :

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

- [Détails pour les développeurs](docs/development.md) (en anglais) : ce qui est prêt, tests, limites, sécurité
- [Architecture](docs/architecture.md) · [Plan](docs/roadmap.md) · [Nouveautés des versions](docs/releases/notes/)

<h2><a name="license" href="#license"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/fr/license-phone.png"><img src="docs/assets/readme/fr/license.png" width="100%" alt="Licence"></picture></a></h2>

Utilisation gratuite, y compris pour le travail. Le code peut être lu, mais il n’est pas open source : publier, vendre ou modifier l’application demande une autorisation écrite. Les conditions complètes sont dans [LICENSE](LICENSE).
