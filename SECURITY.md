# Security

Did you find a way to make Kloster AI Studio do something that its user did not allow? Please tell us
privately first, so that we can fix it before others use it.

По-русски: сообщите об уязвимости лично, не через открытый Issue. Можно писать на русском.

Oʻzbekcha: zaiflik haqida ochiq Issue orqali emas, shaxsan xabar bering. Oʻzbek tilida yozishingiz mumkin.

## How to report

Do not open a public issue. Use one of these two ways:

1. [Report a vulnerability](https://github.com/mirakbar20/Kloster-AI-Studio/security/advisories/new) on
   GitHub. Only you and the maintainers see it.
2. Write to [hello@kloster-ai.com](mailto:hello@kloster-ai.com) with "Security" in the subject.

You can write in English, Russian, or Uzbek. Please include:

- the version of the app and your system;
- the steps that show the problem, as short as you can make them;
- what an attacker gets, and what the user has to do for it to work.

**Never send API keys, passwords, or private code.** If a key was exposed, revoke it at its provider
first.

We aim to answer within seven days. The project is small and does not pay rewards. If you want, we name
you in the release notes when the fix is out. Please give us time to release the fix before you
publish the details.

## Supported versions

Only the [latest release](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest) gets fixes. The
app can update itself in Settings.

## What we want to hear about

- A project folder, a file in it, or an answer of a model runs a program or changes a file without the
  approval that the app promises.
- The app reads or writes outside the folder that the user chose, or shows a file that it should hide.
- An API key reaches the interface, a log, the database, or the wrong server.
- The approval window shows something other than what then runs.
- A website or another user of the computer controls the app or reads its data.
- An update or a download can be replaced.
- The website or its account pages give access to data of another person.

## What is known and not a vulnerability by itself

- **There is no sandbox.** An approved command runs with the rights of the user. Build tools, tests, and Git
  commands such as `commit` run code of the project.
- **Autopilot** approves changes and commands without asking. The user accepts this risk each time.
- **MCP servers** are programs or services of others. The user adds and confirms them.
- A model can be talked into a bad proposal by text in a file. It is a vulnerability when the proposal gets
  past the approval.
- The installers are not signed yet, so Windows and macOS warn about them.
- The local database is encrypted with a key in the password store of the system (ADR-0035). It is not
  encrypted on a computer without such a store. Other programs of the same user can ask the store for the key.

Test only on your own computer, with your own accounts and data. The design and its known gaps are in
[ADR-0012](docs/adr/0012-security-hardening-after-audit.md).
