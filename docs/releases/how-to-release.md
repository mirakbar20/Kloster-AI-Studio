# How to release a version

The workflow [Installers](../../.github/workflows/installers.yml) does the work. This page is for the
owner of the repository: what to prepare once, and what to do for each version.

## Once: the update key

Do this **before the first public version**. A copy that was built without the key can never update
itself.

1. On your own computer, in the project folder, make the key. Choose a long password.

   ```bash
   pnpm --filter @kloster/desktop tauri signer generate -w ~/kloster-update.key
   ```

2. Copy `kloster-update.key` and the password to two safe places, for example a password manager and
   a USB stick. **If you lose them, installed copies can never update again.** Never send them to
   anyone, and never put them into the repository or a chat.
3. On GitHub, open Settings → Secrets and variables → Actions, and add two secrets:
   - `TAURI_SIGNING_PRIVATE_KEY`: the content of `kloster-update.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password
4. The file `kloster-update.key.pub` is public. Its content goes into
   `apps/desktop/src-tauri/tauri.conf.json` at `plugins.updater.pubkey`.

From then on a tag without the secret stops with an error, so a release cannot go out without
updates by mistake.

The first key for this repository is already generated: its public key is in `tauri.conf.json`, and
the private key and password are stored by the owner and in the two GitHub Actions secrets. Generate
a new key only when rotating it; installed copies signed with the old key cannot update to a build
signed with a new key.

## Once: a signature for macOS

Needs the Apple Developer Program (99 $ a year). Without it, macOS says that it cannot check the app,
and the person has to allow it in System Settings → Privacy & Security.

Add these secrets; the workflow then signs and notarizes by itself:

| Secret                       | What it is                                                    |
| ---------------------------- | ------------------------------------------------------------- |
| `APPLE_CERTIFICATE`          | "Developer ID Application" certificate as `.p12`, in base64   |
| `APPLE_CERTIFICATE_PASSWORD` | The password of the `.p12` file                               |
| `APPLE_SIGNING_IDENTITY`     | `Developer ID Application: Name (TEAMID)`                     |
| `APPLE_ID`                   | The email of the Apple account                                |
| `APPLE_PASSWORD`             | An app-specific password from account.apple.com, not your own |
| `APPLE_TEAM_ID`              | The ten characters of the team                                |

## Once: a signature for Windows

Needs a code signing certificate from a certificate authority. Without it, SmartScreen warns about an
unknown publisher. A new certificate can still show the warning until enough people have installed the
app.

Microsoft Artifact Signing is not offered in Uzbekistan. Before you pay anyone else, ask them three
things: do they check buyers from Uzbekistan, do they sell to a person without a company if you have
none, and can a GitHub workflow sign with a key in their cloud. Private keys for new certificates
are kept in special hardware, so a certificate on a USB token cannot sign in GitHub Actions.

The workflow has no step for this yet, because it depends on the vendor. The place for it is
`bundle.windows.signCommand` in the Tauri configuration, which signs the app and its installer before
the update signature is made.

## Each version

1. Write the same new version into `package.json`, `apps/desktop/package.json`,
   `apps/desktop/src-tauri/Cargo.toml`, and `apps/desktop/src-tauri/tauri.conf.json`, then run
   `cargo check` there once so that `Cargo.lock` follows. `node scripts/release/cli.mjs version` checks
   that they agree.
2. Write `docs/releases/notes/<version>.md`: a few plain sentences in Uzbek, Russian, and English.
   People see them on GitHub and in the app.
3. Merge to `main`, wait until both workflows are green, and push the tag.

   ```bash
   git tag v0.2.0
   ```

   ```bash
   git push origin v0.2.0
   ```

4. When the workflow is done, open the draft under Releases. Download the installer for your own
   system and try it. Then press "Publish release". From that moment, installed copies offer the new
   version.

5. After the first release, or when a new system or signature is added, tell the website: in
   `apps/site/site.config.json`, `installers` lists the systems with a published file and `signed` the
   systems whose file is signed, for example `"installers": ["windows", "linux"]`. The download buttons
   always lead to the newest version, so other releases need no change there.

If something is wrong after publishing, do not replace the files. Fix it and publish the next version.

## What the workflow checks

| Job           | On                                                                           | What it does                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try           | Windows Server 2022 and 2025, macOS 15 (Intel) and 26 (Apple chip), Ubuntu 24.04 and 26.04 | Installs, starts, installs again over the open app, removes. The person's tasks stay. On Windows also through the windows of the installer, in Uzbek. |
| Update itself | Windows, macOS (Intel), Linux                                                | An old version finds a new one, installs it after a click, and opens again with the same data.                                                        |
| Rust tests    | macOS here, Windows and Linux in the workflow CI                             | Saves, reads, and deletes a key in the password vault of the system.                                                                                  |

Pictures of each window are attached to the run for 14 days.

GitHub has few free Macs. If it finds none within 15 minutes, the job ends as "cancelled".
Open the run then and choose "Re-run failed jobs".

It does not check Windows 10 and 11 themselves (the machines are Windows Server), SmartScreen, or how
macOS treats a downloaded app. Try these by hand before the first public version.
