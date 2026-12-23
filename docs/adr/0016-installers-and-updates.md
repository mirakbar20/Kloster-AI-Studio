# ADR-0016: Installers, signatures, and updates

Status: Accepted — December 2026

## Context

Version 0.1.0 had one Windows installer, built by hand on one computer. People need installers for
their own system, and a program that handles their code has to be able to get security fixes. An
updater is also the most powerful door into the app: whoever controls it can run any code on every
computer that has Kloster.

## Decision

**Installers**

- GitHub Actions builds them (`.github/workflows/installers.yml`): NSIS for Windows, `.app` in a
  `.dmg` for macOS on Apple silicon and Intel, AppImage and `.deb` for Linux. The Linux build runs on
  the oldest Ubuntu that we support.
- Other jobs take the finished packages to fresh machines. They install, start, install over the old
  copy, and remove, and they check that a removed app leaves the person's tasks in place.
- A tag `vX.Y.Z` prepares a **draft** release. Only the owner publishes it, by hand. File names carry
  no version, so that a link to the newest installer never changes. `SHA256SUMS` is part of it.
- A build for a branch never sees a signing secret. Releases use them when they are set up, and are
  built without them, with a warning, when they are not.
- The Windows installer speaks English, Russian, and Uzbek. `apps/desktop/src-tauri/installer/Uzbek.nsh`
  holds the Uzbek texts that Tauri needs, and replaces the ones of NSIS that people see, because those
  have broken letters and Russian words. makensis warns that these texts are set twice; that is
  expected.

**Updates**

- The host uses the official Tauri updater. The renderer has no permission for the plugin. It can call
  three commands of ours: what this copy can do, is there a new version, and install the version that
  was offered. It cannot name an address or a file.
- The app asks `releases/latest/download/latest.json` of our GitHub repository when it opens and every
  12 hours. The request holds no version, no identifier, and nothing about the person. GitHub sees the
  IP address. A switch in Settings turns this off, and "Check now" still works.
- Nothing is downloaded or installed until the person presses "Update and restart". The app refuses
  while a model answers or a command runs, before the download and again after it.
- Each package is signed with the update key, whose private half only the owner has. The signature
  also covers the version number (`requireSignedVersion`), so an old, signed, vulnerable package cannot
  be offered as a new one. Downgrades and plain http are refused.
- The `.deb` only announces a new version. Installing it needs the password of the computer, and the
  app must never ask for that.
- A copy that does not know an update key never asks. That is the state of this repository until the
  owner adds the public key, and of every build from source without one.

**Signatures that systems ask for**

- macOS: the workflow signs and notarizes when the Apple secrets are set. Until then the app has an
  ad-hoc signature, which Apple silicon needs in order to start it, and macOS warns the person.
- Windows: not signed yet. The certificate is the owner's purchase, and each vendor has its own way to
  sign from a workflow, so the step is added when the vendor is known.
- The update key is separate from both. It proves to the app that a package is ours; the other two
  prove it to the system.

## Consequences

- If the private update key is lost, installed copies can never update again. If it is stolen together
  with access to the repository, the thief can update every copy. The owner keeps it offline, and in
  GitHub only as a secret.
- "Leaves nothing but the provider requests" is no longer true: the privacy policy and the guides name
  the request to GitHub.
- An update test in the workflow builds two throwaway versions with a throwaway key, lets the old one
  replace itself with real clicks, and checks what runs afterwards. It costs about ten minutes for each
  system.

## Alternatives considered

- **Silent updates:** safer against old bugs, but the app would replace itself in the middle of
  someone's work, and we promise that nothing happens without approval.
- **The updater's own JavaScript interface:** less code, but the renderer could then start an update by
  itself with options that we did not choose.
- **An update server of our own:** nothing to gain before there is a backend, and one more system to
  protect.
- **Microsoft Artifact Signing:** the cheapest way to sign for Windows, but it is not offered in
  Uzbekistan.
