# ADR-0015: Interface languages, plain words, and the first start

Status: Accepted — December 2026. Adds two preferences to ADR-0002.

## Context

The first public release is for people who have not seen the app before, many of them in Uzbekistan.
The interface was in English only and used our own words for things: durable run, staged change,
provider, orchestration. A new person had to know that a project, a key, and a model come first.

## Decision

**Languages**

- The interface speaks English, Russian, and Uzbek in Latin script. The first system language that we
  have decides, and English is the fallback. Setup and Settings change it at once.
- The texts are typed TypeScript dictionaries in `apps/desktop/src/i18n/areas/`, without a new
  library. A text that is missing in one language is a type error. Plural forms and dates have their
  own small helpers.
- What the model reads and what the database stores stays in English: prompts, tool results, run
  titles, error codes, and the task history. The interface translates known codes and history lines
  when it shows them, and an unknown one appears as it is. So a task can be continued in another
  language, and the model behaves the same in all three.
- The host writes the texts of its own dialogs in the three languages. The renderer calls
  `set_interface_language` with `en`, `ru`, or `uz` and can never supply a text. Program, arguments,
  and folder are shown unchanged in every language.

**Words**

- A run is a task, a staged change is a proposed change, and a provider is the company that makes the
  model. A file is "written" and a command is "run"; the buttons say so.
- A failed answer is saved with its error code beside the English text, so it stays readable after a
  language change.
- A change or command that the person rejected is shown as rejected, not as an error. The host still
  records it with an error code.
- Robot and spark icons, the slogan, uppercase labels, and strings joined with dots are gone.

**First start**

- Until a project and a model are in place, the app opens three steps: choose a folder, connect a
  model, write the first task. "Skip for now" is always there. An installation that already has both
  never sees the steps.
- After the key is accepted, the step shows the models that the provider reported and suggests one.
  The suggestion is a guess: the newest model of a family that suits general work. The app knows the
  family names, but it suggests only a model that is in the provider's list.

## Consequences

- `language` and `setupDone` join the preferences in `localStorage`. Neither is private.
- A renderer that is taken over could switch the dialog to a language that the person does not read.
  It still could not hide or change the command.
- Every new text needs three versions. Tests check that all are filled in and that Uzbek stays in one
  script. Whether the words are right needs a person who speaks the language.
- The message "Kloster is already running", which appears before the window exists, and the Windows
  installer stay in English for now.

## Alternatives considered

- **i18next or a similar library:** loads and falls back at run time, so a missing text shows up only
  on screen. We have three languages and about 850 texts.
- **Translating in the host:** history lines are stored, so a language change would leave old tasks in
  the old language.
- **Asking for the key before the folder:** the folder is the easier step, and it works without an
  account.
