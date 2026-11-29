# Design Document

## Overview

This feature adds Chapters 2 and 3 of "Searching for the Developer That Doesn't Exist".

- **Chapter 2** locks `messages.db` behind a string slicing puzzle (`signature[::-1]` prints `n_corvin`). The reward is a Messages_Window with six late-night messages signed `nivroc_n`, followed by one Corvin_Message_Toast that goes through the Scare_Gate.
- **Chapter 3** locks `contacts.zip` behind a list indexing puzzle (`contacts[2]` prints `Daniel Corvin`). The reward is a Contacts_Window with four text-only Contact_Cards. The last card has no name and only the word "Developer".

The design keeps the three rules of the earlier phases:

1. **Pure core, thin DOM shell.** Chapter data, the File_Catalog chain, the Prerequisite_Line function, the Quest_Catalog, the Quest_Engine, and the progress migration and merge stay pure, so `node --test` and fast-check run them without a browser, storage, or real timers (R13.1).
2. **Additive changes only.** Existing exports keep their names, signatures, and behavior. New behavior comes in through new exports, new data rows, and optional `mountDesktop` options with no-op defaults. The three deliberate behavior changes are the `messages-db` quest text, the `messages-db` Relevance_Condition (`chapter1Complete` becomes the new `chapter2Pending`), and `PROGRESS_VERSION` 3 to 4.
3. **Chapters are data.** Chapters 2 and 3 reuse the Chapter 1 Puzzle_Dialog, Unlock_Dialog, Success_Flow, and save path. The Desktop picks the Puzzle_Definition and the reward from two frozen tables keyed by `puzzleId` (R8.1).

### Findings from reading the code

These findings shaped the design:

- **`routeOpen` only opens `text` files.** `routeOpen` returns `{ kind: "notes" }` only when `file.kind === "text"`. `messages.db` has kind `db` and must keep it (R1.1), so the reward window type cannot come from `kind`. Each catalog entry gets a new `opens` field instead (`"notes"` or `"contacts"`).
- **File status reads only `chapter1Complete`.** `getFileStatus` hard-codes `note.txt` and `mira_diary.txt` and returns `unavailable` for everything else. It is replaced by one chain rule driven by a new `chapter` field on each entry.
- **The Quest_Notifier already treats every Atmosphere toast the same.** `main.js` maps `installAtmosphere({ onToastChange })` to the engine events `wallpaperShown` and `wallpaperClosed`, and passes `isWallpaperToastVisible: () => atmosphere.isToastVisible()`. If the Corvin_Message_Toast uses the same `onToastChange` and `isToastVisible`, every Hold_Condition of R5.12 holds with no change to `questNotifier.js` or the engine's hold logic. The engine field `wallpaperVisible` then means "an Atmosphere toast is visible".
- **Two Phase 3 tests name the `messages-db` relevance by string.** Today `messages-db` is the only catalog entry with `relevance: "chapter1Complete"`.
  - `tests/questEngine.relevance.property.test.js` (line 223) counts `seen.droppedComplete` for dropped ids whose `getQuest(id).relevance === "chapter1Complete"`, and after its runs asserts `seen.droppedComplete >= 3`. Once `messages-db` carries `chapter2Pending`, no entry carries `"chapter1Complete"` and the counter would stay at 0. Its oracle `relevantOracle` calls `RELEVANCE[def.relevance](progress)` directly, so it needs no change.
  - `tests/questEngine.idle.property.test.js` (`relevantModel`, line 100) writes the relevance model by name: `if (def.relevance === "chapter1Complete") return done;`, and returns `false` for unknown names. Without an edit it would model `messages-db` as never relevant.
  - Both tests only ever set the `chapter1Complete` progress field. With `chapter2Complete` unset, `chapter2Pending` holds exactly when `chapter1Complete` holds, so changing that one string in each file keeps the checked behavior identical (R12.2i, R12.3). See [Existing tests](#existing-tests-r12).
- **The first `.unlock-dialog__message` is checked by text.** `tests/desktop.openFile.test.js` reads `querySelector(".unlock-dialog__message")` and matches `/messages\.db/`. The Prerequisite_Line therefore uses its own class, `unlock-dialog__prerequisite`, and comes after the message line.
- **Hint levels already work by key.** `openPuzzleDialog` passes `definition.hintKey` to `connectHints`, which restores `load()[hintKey]` and saves `{ ...load(), [hintKey]: level }`. The Desktop's puzzle `save` passes only `DESKTOP_FIELDS` to `persist`. Adding the two new hint keys to `DESKTOP_FIELDS` and to the merge rules is enough for R3.12 and R6.12.
- **`mergeProgress` treats any non-current save as defaults.** `validV3OrDefault(stored)` accepts only the current version. The version bump, the new fields, the merge keys, and the migration must therefore change together in `progress.js`, or a Desktop save would reset the stored progress.
- **Existing Desktop and quest tests use progress with only Chapter 1 fields set.** With the chain rule, a missing `chapter2Complete` reads as "not complete". So `messages.db` stays `unavailable` before Chapter 1, and every Phase 2 and Phase 3 Desktop test keeps its result.
- **Atmosphere keeps one toast element.** `installAtmosphere` holds a single `toastEl`, and `show()` calls `clearEffect()` first. Reusing that slot for the Corvin_Message_Toast gives R5.11 (never two Atmosphere toasts) for free.
- **Window defaults fit the screen.** `windowModel` opens windows at 640x420 and clamps them to the area above the Taskbar, so both reward windows fit at 1280x720 and 1920x1080 without new sizing code (R11.8).

### Key decisions

| Decision | Choice | Reason |
|---|---|---|
| Chapter chain | One pure `chapterLevel(progress)` in `files.js`: 0 to 3, the number of chapters completed in order | One rule gives the whole R1.3 table and the R1.8 chain. A later flag without the earlier one never counts. |
| Reward window type | New `opens` field on each catalog entry | `kind` stays unchanged (R1.1), and `routeOpen` stays data-driven. |
| Puzzle and reward lookup | Frozen `PUZZLES` and `SOLVE_FLOWS` tables in `desktop.js`, keyed by `puzzleId` | Chapters are data (R8.1). Chapter 1 keeps its exact steps. |
| Corvin_Message_Toast | Second scare inside `installAtmosphere`, sharing the one toast slot, `onToastChange`, and `isToastVisible` | Scare_Gate, Calm_Mode, the typing retry, and the Quest_Notifier holds are all reused unchanged (R5.2 to R5.12). |
| Two Atmosphere toasts requested close together | The newer toast replaces the older one | This is what `show()` already does for a repeated Wallpaper_Scare. In normal play the two scares are a whole chapter apart, so this only matters for retries that overlap. |
| Relevance names | Keep `chapter1Incomplete` and `chapter1Complete` with their current names and code. Add `chapter2Pending`, `chapter3Pending`, and `chapter4Pending`, each meaning "the previous chapter is complete and this one is not" | Every name says what it checks. `chapter1Complete` keeps meaning "Chapter 1 is complete" whatever later flags say. The cost is a one-string edit in two Phase 3 tests (R12.2i). |
| Corvin_Message_Toast and the wallpaper | No dimming. The dim stays part of the Wallpaper_Scare only | R5.15. The toast is a message, not a screen effect, and the Wallpaper_Scare stays unchanged (R5.13). |
| Progress | Version 4 with four new fields, the Desktop as owner, OR and max merge | Same pattern as version 3 (R10). |

## Architecture

```mermaid
flowchart TB
    subgraph Pure[Pure modules - node --test]
        CH2[chapters/chapter2.js<br/>CHAPTER2_PUZZLE, MESSAGE_LINES]
        CH3[chapters/chapter3.js<br/>CHAPTER3_PUZZLE, CONTACT_CARDS]
        F[game/files.js<br/>chapterLevel, getFileStatus,<br/>routeOpen, prerequisiteLine]
        Q[game/quests.js<br/>catalog + fileOpenedAfterSolve]
        QE[game/questEngine.js]
        PR[game/progress.js<br/>v4, migrate, mergeProgress]
    end
    subgraph DOM[DOM modules]
        MAIN[main.js]
        DESK[os/desktop.js]
        CON[apps/contacts.js<br/>renderContacts]
        NOTES[apps/notes.js<br/>renderNotes]
        ATM[os/atmosphere.js<br/>Wallpaper_Scare + Corvin_Message_Toast]
        QN[os/questNotifier.js<br/>unchanged]
    end
    subgraph Reused[Reused unchanged]
        PD[game/puzzleDialog.js]
        UD[game/unlockDialog.js]
        SG[game/scares.js]
        LR[game/liveRegion.js]
    end
    DESK --> F & CH2 & CH3 & CON & NOTES & PD & UD & PR
    PD --> UD
    ATM --> SG
    PR --> Q
    QE --> Q
    QN --> QE & Q & PR & LR
    MAIN --> DESK & ATM & QN
    DESK -- onFileOpenedAfterSolve / requestCorvinMessage --> MAIN
    ATM -- onToastChange --> MAIN
    MAIN -- notify(event) --> QN
```

### Chapter 2 Success_Flow

```mermaid
sequenceDiagram
    participant P as Player
    participant PD as Puzzle_Dialog
    participant D as Desktop
    participant M as main.js
    participant A as Atmosphere
    participant G as Scare_Gate
    participant N as Quest_Notifier
    P->>PD: Run (stdout "n_corvin\n")
    PD->>D: onSolved({ stdout })
    D->>D: persist({ chapter2Complete: true }) (one save)
    D->>PD: padlock is-breaking / is-unlocked, chime
    D->>D: refreshFileStates()
    Note over D: 900 ms (500 ms static under Calm_Mode or Reduced_Motion)
    D->>D: closeActiveDialog() (onDialogClose once)
    D->>D: open Messages_Window "file:messages.db"
    D->>M: onFileOpenedAfterSolve("messages.db")
    M->>N: notify({ type: "fileOpenedAfterSolve", fileId: "messages.db" })
    D->>M: requestCorvinMessage()
    M->>A: requestCorvinMessage()
    A->>G: fireScare("corvinMessage")
    alt gate allows
        A->>M: onToastChange(true)
        M->>N: notify({ type: "wallpaperShown" })
        A->>A: append toast, announce once, sound
    else blocked (typing or Calm_Mode)
        A->>A: one retry after RETRY_DELAY_MS (3100 ms), dropped if still blocked
    end
```

Chapter 3 runs the same flow with `chapter3Complete`, the Contacts_Window, `onFileOpenedAfterSolve("contacts.zip")`, and no scare request (R7.11). Chapter 1 runs its existing steps with `onDiaryOpenedAfterSolve` and `requestWallpaperScare` (R8.7, R8.10).

### New files (project-rules.md folder structure)

```
src/chapters/chapter2.js   PURE: CHAPTER2_SIGNATURE, CHAPTER2_PUZZLE, MESSAGE_LINES
src/chapters/chapter3.js   PURE: CHAPTER3_CONTACT_NAMES, CHAPTER3_PUZZLE, CONTACT_CARDS
src/apps/contacts.js       DOM: renderContacts, contactCardLabel (one file per app)
styles/contacts.css        Contacts_Window rules, imported from styles/main.css
tests/...                  new test files listed in Testing Strategy
```

### Changes to existing modules

| Module | Change | Kind |
|---|---|---|
| `game/files.js` | Entries get `chapter` and `opens` fields. `messages.db` gets `puzzleId: "chapter2"`, `contacts.zip` gets `puzzleId: "chapter3"`. New exports `chapterLevel` and `prerequisiteLine`. `getFileStatus` and `routeOpen` use the chain. `listFiles` is unchanged. | Additive data, plus the R1.3 status change |
| `game/progress.js` | `PROGRESS_VERSION = 4`, four new fields, new key order, v3 to v4 migration, v4 validation, new merge keys | R10 version bump |
| `game/quests.js` | Trigger type `fileOpenedAfterSolve` with `fileId`. `RELEVANCE` gains `chapter2Pending`, `chapter3Pending`, and `chapter4Pending`; `chapter1Incomplete` and `chapter1Complete` are unchanged. `messages-db` text changes and its relevance becomes `chapter2Pending`. Four new entries appended. | Additive, plus R9.1 and R9.2 |
| `game/questEngine.js` | One new event case, `fileOpenedAfterSolve`, matched by `fileId` | Additive |
| `os/desktop.js` | `PUZZLES` and `SOLVE_FLOWS` tables, shared `handleSolved`, reward windows for `messages.db` and `contacts.zip`, Prerequisite_Line in the Not_Available_Dialog, `DESKTOP_FIELDS` gains four fields, new options `onFileOpenedAfterSolve`, `requestCorvinMessage`, and `renderers.contacts` | Additive |
| `os/atmosphere.js` | Corvin_Message_Toast scare, `requestCorvinMessage()`, per-scare retry timers, `visibleToastKind()` | Additive. The Wallpaper_Scare is unchanged (R5.13). |
| `apps/notes.js` | `renderNotes` gains optional `focusable` and `label` options (default off) | Additive |
| `main.js` | Wires `requestCorvinMessage` and `onFileOpenedAfterSolve` next to the existing callbacks (R8.11) | Wiring |
| `styles/desktop.css`, `styles/unlockDialog.css`, `styles/main.css` | `.toast--message`, `.toast__sender`, and `.unlock-dialog__prerequisite` rules, plus `@import url("contacts.css")` | Additive |
| `questNotifier.js`, `puzzleDialog.js`, `unlockDialog.js`, `puzzle.js`, `scares.js`, `explorer.js`, `startMenu.js`, `windowManager.js`, `teamRestore.js`, `chapter1.js`, `tutorial.js` | No change | None |

## Components and Interfaces

### game/files.js (pure)

```js
// id, name, kind as before. chapter: the chapter whose puzzle opens the file (null: always open).
// opens: which reward window an unlocked file uses.
export const FILES = Object.freeze([
  Object.freeze({ id: 'mira_diary.txt', name: 'mira_diary.txt', kind: 'text', puzzleId: 'chapter1', phase: 2, chapter: 1, opens: 'notes' }),
  Object.freeze({ id: 'messages.db',    name: 'messages.db',    kind: 'db',   puzzleId: 'chapter2', phase: 3, chapter: 2, opens: 'notes' }),
  Object.freeze({ id: 'contacts.zip',   name: 'contacts.zip',   kind: 'zip',  puzzleId: 'chapter3', phase: 3, chapter: 3, opens: 'contacts' }),
  Object.freeze({ id: 'note.txt',       name: 'note.txt',       kind: 'text', puzzleId: null,       phase: 1, chapter: null, opens: 'notes' }),
]);

// Number of chapters completed in order: 0, 1, 2 or 3. Never throws.
// A flag counts only when it is exactly true and every earlier flag counts (R1.8, R1.9).
export function chapterLevel(progress)

// 'unlocked' | 'locked' | 'unavailable' (R1.3). Never throws.
export function getFileStatus(fileId, progress)

// { kind: 'notes' | 'contacts', fileId } when unlocked,
// { kind: 'puzzle', puzzleId, fileId } when locked,
// { kind: 'unavailable', fileId } otherwise (R1.4 to R1.7). Never throws.
export function routeOpen(fileId, progress)

// Prerequisite_Line for messages.db and contacts.zip, null for every other value (R2.1).
export function prerequisiteLine(fileId)

export function listFiles(progress) // unchanged
```

**`chapterLevel`** reads the flags in order inside one `try`:

```js
const CHAPTER_FLAGS = Object.freeze(['chapter1Complete', 'chapter2Complete', 'chapter3Complete']);
export function chapterLevel(progress) {
  if (progress === null || typeof progress !== 'object') return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // A throwing getter stops the count at the last good chapter. A Proxy whose
    // get trap always throws gives 0, so nothing is unlocked by accident.
  }
  return level;
}
```

The R1.9 rule is "treat each chapter as not complete". A getter that throws on `chapter2Complete` after a good `chapter1Complete` gives level 1, which treats Chapter 2 and later as not complete. Chapter 1's own flag read fine, so it still counts. A throw while reading `chapter1Complete` gives level 0.

**`getFileStatus`**: unknown or non-string id gives `unavailable`. A file with `chapter === null` (`note.txt`) gives `unlocked`. Otherwise, with `level = chapterLevel(progress)`:

- `level >= file.chapter` gives `unlocked`;
- `level === file.chapter - 1` gives `locked`;
- anything lower gives `unavailable`.

This yields the R1.3 table exactly.

**`routeOpen`**: `unlocked` gives `{ kind: file.opens, fileId }`. `locked` gives `{ kind: 'puzzle', puzzleId: file.puzzleId, fileId }`. Anything else gives `{ kind: 'unavailable', fileId }`, where `fileId` is the raw argument for ids outside the catalog, as today (R1.7). `findFile` keeps its `typeof fileId === 'string'` check and its loop over `FILES`, so `"__proto__"` and `"constructor"` stay unavailable.

**`prerequisiteLine`**:

```js
const PREREQUISITE_LINES = Object.freeze({
  'messages.db': 'Solve mira_diary.txt first.',
  'contacts.zip': 'Solve messages.db first.',
});
export function prerequisiteLine(fileId) {
  if (typeof fileId !== 'string') return null;
  return Object.prototype.hasOwnProperty.call(PREREQUISITE_LINES, fileId) ? PREREQUISITE_LINES[fileId] : null;
}
```

`files.js` keeps importing nothing.

### chapters/chapter2.js (pure data)

```js
export const CHAPTER2_SIGNATURE = 'nivroc_n';

export const CHAPTER2_PUZZLE = {
  id: 'chapter2',
  fileId: 'messages.db',
  lesson: ['Text is a sequence of characters.', 'text[::-1] reads it backwards.'],
  prompt: 'The messages are signed with a name written backwards. Fill in the blank so the script prints the real name.',
  starterCode: 'signature = "nivroc_n"\nprint(___)',
  expectedOutput: 'n_corvin',
  hints: [
    'Try reading the signature backwards.',
    'Slicing with a step of -1 reverses text.',
    'print(signature[::-1])',
  ],
  successText: 'Access granted. messages.db is open.',
  wrongText: 'That is not the real name. messages.db stays locked.',
  hintKey: 'chapter2HintLevel',
};

export const MESSAGE_LINES = Object.freeze([ /* the six lines of R4.7, see Data Models */ ]);
```

The definition is a plain object like `CHAPTER1_PUZZLE`, and it passes `validatePuzzleDefinition` (R3.8): non-empty strings, three string hints, two lesson lines, string `wrongText` and `fileId`. The literals are written out, not computed. The tests compute the expected output in JavaScript from `CHAPTER2_SIGNATURE` (reversed) and compare (R13.2b).

### chapters/chapter3.js (pure data)

```js
export const CHAPTER3_CONTACT_NAMES = Object.freeze(['Iris Navarro', 'Tomas Reyes', 'Daniel Corvin', 'Mira Hale']);

export const CHAPTER3_PUZZLE = {
  id: 'chapter3',
  fileId: 'contacts.zip',
  lesson: ['A list holds items in order.', 'Counting starts at 0, so the third item is [2].'],
  prompt: "One of Mira's contacts never replied. Fill in the blank so the script prints that contact's name.",
  starterCode:
    'contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]\n' +
    '# The third contact never replied.\n' +
    'print(contacts[___])',
  expectedOutput: 'Daniel Corvin',
  hints: ['Lists start counting at 0.', 'The third item has index 2.', 'print(contacts[2])'],
  successText: 'Access granted. contacts.zip is open.',
  wrongText: 'That is not the contact who never replied. contacts.zip stays locked.',
  hintKey: 'chapter3HintLevel',
};

export const CONTACT_CARDS = Object.freeze([
  Object.freeze({ name: 'Iris Navarro', detail: 'QA Lead' }),
  Object.freeze({ name: 'Tomas Reyes', detail: 'Sound Designer' }),
  Object.freeze({ name: 'Daniel Corvin', detail: 'never replied' }),
  Object.freeze({ name: '', detail: 'Developer' }), // Blank_Contact_Card (R7.6)
]);
```

The starter list names Mira, but the Contacts_Window shows a blank card in her place. That matches the ARG clue "They took my name off the team page." Both chapter files import nothing.

### apps/contacts.js (DOM, one file per app)

```js
// Visible text of one card, joined with ", ", empty lines skipped. Pure.
export function contactCardLabel(card) // { name: '', detail: 'Developer' } -> 'Developer'

// Renders the Contacts_Window content into contentEl. Returns the root element.
export function renderContacts(contentEl, { cards = [], doc = globalThis.document } = {})
```

DOM structure (text only, R7.7):

```
section.contacts [tabindex=0] [aria-label="contacts.zip"]
  ul.contacts__list [role=list] [aria-label="Contacts"]
    li.contact-card [aria-label="Iris Navarro, QA Lead"]
      p.contact-card__name    "Iris Navarro"
      p.contact-card__detail  "QA Lead"
    ...
    li.contact-card.contact-card--blank [aria-label="Developer"]
      p.contact-card__name    ""            (keeps its line height, so the blank shows)
      p.contact-card__detail  "Developer"
```

- **List semantics (R7.8).** `role="list"` is set explicitly. Safari drops list semantics from a `ul` styled with `list-style: none`, and the explicit role restores them.
- **Accessible names (R7.8).** Each `li` gets `aria-label = contactCardLabel(card)`. It is built only from the card's visible strings, so no hidden words reach a screen reader. ARIA allows naming the `listitem` role.
- **Keyboard scrolling (R11.3).** `tabindex="0"` on the section gives keyboard users a focus target inside the scrollable `.window__content`. Arrow keys, Page Up/Down, Home, and End then scroll it. The Window_Manager focus cycle already includes `[tabindex]` elements.
- **Text only.** All text goes in through `textContent`. There are no images, links, or icons.

### apps/notes.js (additive option)

```js
export function renderNotes(contentEl, { lines = [], handwriting = false, focusable = false, label, doc } = {})
```

When `focusable` is true, the article gets `tabindex="0"`, and `aria-label` gets `label` when one is given. The Desktop passes `{ focusable: true, label: 'messages.db' }` only for the Messages_Window. Existing calls pass neither option, so `note.txt`, the diary, and the empty Notes app render exactly as before.

### os/desktop.js

New imports: `CHAPTER2_PUZZLE` and `MESSAGE_LINES` from `chapter2.js`, `CHAPTER3_PUZZLE` and `CONTACT_CARDS` from `chapter3.js`, `renderContacts` from `apps/contacts.js`, and `prerequisiteLine` from `files.js`.

New options, all optional, with no-op defaults:

| Option | Called when |
|---|---|
| `onFileOpenedAfterSolve(fileId)` | The Chapter 2 or Chapter 3 Success_Flow has opened its reward window. Exactly once per solve, with `'messages.db'` or `'contacts.zip'`. Never for a later `openFile` (R8.5, R8.6). It goes through `fireHook`, so it is skipped after `destroy()` and a throwing listener is ignored. |
| `requestCorvinMessage()` | The Chapter 2 Success_Flow has opened the Messages_Window (R5.1). It is called the same way as `requestWallpaperScare`, inside `try`. |
| `renderers.contacts(contentEl, ctx)` | Test override for `renderContacts`. `ctx = { cards, doc }`. |

**Tables:**

```js
// Puzzle_Definition per puzzle Route (R8.1).
const PUZZLES = Object.freeze({ chapter1: CHAPTER1_PUZZLE, chapter2: CHAPTER2_PUZZLE, chapter3: CHAPTER3_PUZZLE });

// What each Success_Flow saves, opens, reports, and requests (R4, R7, R8).
const SOLVE_FLOWS = Object.freeze({
  chapter1: Object.freeze({ completeKey: 'chapter1Complete', rewardFileId: 'mira_diary.txt', scare: 'requestWallpaperScare' }),
  chapter2: Object.freeze({ completeKey: 'chapter2Complete', rewardFileId: 'messages.db',    scare: 'requestCorvinMessage' }),
  chapter3: Object.freeze({ completeKey: 'chapter3Complete', rewardFileId: 'contacts.zip',   scare: null }),
});

// Progress fields the Desktop owns (R8.8).
const DESKTOP_FIELDS = Object.freeze([
  'chapter1Complete', 'chapter1HintLevel',
  'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel',
]);

// Notes content per file id. Only messages.db is focusable (R11.3).
const NOTES_CONTENT = Object.freeze({
  'note.txt':       { lines: NOTE_LINES,    handwriting: true },
  'mira_diary.txt': { lines: DIARY_LINES,   handwriting: false },
  'messages.db':    { lines: MESSAGE_LINES, handwriting: false, focusable: true, label: 'messages.db' },
});
```

Both lookups use `Object.prototype.hasOwnProperty.call`, so a `puzzleId` such as `"constructor"` finds nothing.

```js
// Puzzle_Definition for a puzzleId, or null (own properties only). Exported for tests (R8.1, R8.2).
export function puzzleFor(puzzleId)
```

**`openPuzzle(route)`**: `definition = puzzleFor(route.puzzleId)`. With no definition, it opens the Not_Available_Dialog (R8.2). Otherwise everything is exactly as today: the same `openPuzzleDialogFn` call, `load: () => progress`, `save: (next) => persist(pick(next, DESKTOP_FIELDS))`, `onCancel: closeActiveDialog`, `wm.setInert(true)`, and `reportDialogOpen` (R8.3, R8.4).

**`handleSolved({ route, stdout, handle, definition })`**:

```js
function handleSolved({ route, stdout, handle, definition }) {
  if (destroyed) return;                                 // late run after Reset or teardown (R8.9)
  const flow = SOLVE_FLOWS[definition.id];               // own-property lookup
  if (!flow) return;
  persist({ [flow.completeKey]: true });                 // session copy first, one save (R4.1, R7.1)
  const delay = playLockBreak(handle);                   // static under Calm_Mode or Reduced_Motion (R11.4)
  playChime();                                           // same try/catch as today (R4.2, R7.2)
  refreshFileStates();                                   // R1.10, R4.9, R7.10
  if (typeof opts.onSolved === 'function') opts.onSolved({ route, stdout, handle, api: desktopApi() });
  later(() => {
    if (destroyed) return;
    closeActiveDialog();                                 // onDialogClose once (R8.4)
    openRewardWindow(flow.rewardFileId);                 // within 1.2 s (R4.3, R7.3)
    if (definition.id === 'chapter1') fireHook('onDiaryOpenedAfterSolve');      // R8.7
    else fireHook('onFileOpenedAfterSolve', flow.rewardFileId);                 // R8.5, R8.6
    refreshFileStates();
    requestScare(flow.scare);                            // Chapter 3: null, no request (R7.11)
  }, delay);
}
```

`requestScare(name)` calls `opts[name]()` inside `try` when it is a function. For Chapter 1 this is the same call and order as today: diary window, `onDiaryOpenedAfterSolve`, refresh, then `requestWallpaperScare`. So `tests/chapter1.flow.test.js` and `tests/desktop.quests.test.js` keep passing unchanged (R8.10, R12.5).

**`openRewardWindow(fileId)`** dispatches on the catalog's `opens` value: `'notes'` goes to `openNotesWindow({ fileId })`, and `'contacts'` goes to `openContactsWindow()`. `openFile` uses the same dispatch for Routes of kind `notes` and `contacts` (R4.8, R7.9). `wm.open` already focuses a window that is already open, as the existing "a second open of the same file focuses the existing window" test shows.

**`openNotesWindow(route)`** reads `NOTES_CONTENT[route.fileId]` (empty lines when missing) and opens `file:<fileId>` with the title `<fileId>`. The renderer gets `{ lines, handwriting, doc }`, plus `focusable` and `label` only for `messages.db`.

**`openContactsWindow()`** opens `{ id: 'file:contacts.zip', title: 'contacts.zip', render: (el) => renderContactsFn(el, { cards: CONTACT_CARDS, doc }) }`.

**`openUnavailableDialog(route)`** builds the same content as today: `p.unlock-dialog__message` with "<fileId> is not available yet.", then the Close button. When `prerequisiteLine(route.fileId)` is a string, a `p.unlock-dialog__prerequisite` with that text goes between the message and the button (R2.2 to R2.4). Files without a line get exactly the Phase 2 DOM (R2.5). The dialog never touches the runner and opens no window (R2.6).

**`persist`** is unchanged. It merges the patch onto the session copy, then saves `mergeProgress(loadLatest(), pick(progress, DESKTOP_FIELDS))`, so the new fields ride the same merged save (R8.8, R10.12).

### os/atmosphere.js

New exports, with the existing exports unchanged:

```js
export const CORVIN_SCARE_NAME = 'corvinMessage';
export const CORVIN_SENDER = 'n_corvin';
export const CORVIN_MESSAGE =
  "Hi! I think you have my colleague's old laptop. It has company data on it. I can collect it, no questions.";
export const CORVIN_ANNOUNCEMENT = `${CORVIN_SENDER}: ${CORVIN_MESSAGE}`;
```

`installAtmosphere(...)` takes the same options and returns:

```js
{ requestWallpaperScare, requestCorvinMessage, cancel, destroy, isToastVisible, visibleToastKind }
```

**Internals:**

- **One toast slot.** `toastEl` plus a new `toastKind` (`'wallpaper' | 'corvin' | null`). `show(kind)` runs `clearEffect()` first, which removes any current toast and its dimming and reports `onToastChange(false)`. It then builds the new toast, reports `onToastChange(true)`, appends the toast, announces once, plays `playNotifySound` (R5.10), and starts the `TOAST_TIMEOUT_MS` (8000 ms) hide timer (R5.9). So at most one Atmosphere toast exists at a time (R5.11).
- **Scares.** `registerScare(SCARE_NAME, () => show('wallpaper'))` and `registerScare(CORVIN_SCARE_NAME, () => show('corvin'))`. Each runs only through `fireScare`, so the Scare_Gate decides (R5.2, R5.4, R5.5).
- **Requests.** `requestScare(name)` is the existing `requestWallpaperScare` body, generalized. It tries `fireScare(name)`. When the gate blocks and no retry is pending for that name, it sets one timer for `RETRY_DELAY_MS` (3100 ms, the Typing_Window plus 100 ms), and that timer calls `fireScare(name)` once more. A request that is still blocked then is dropped (R5.6). Retry timers live in `retryTimers: Map<name, id>`. `requestWallpaperScare = () => requestScare(SCARE_NAME)` and `requestCorvinMessage = () => requestScare(CORVIN_SCARE_NAME)`.
- **Calm_Mode and teardown.** `cancel()` clears every retry timer and the current effect. The existing `onCalmModeChange((on) => on && cancel())` removes a visible Corvin_Message_Toast at once and drops its pending retry (R5.7). `destroy()` cancels, unsubscribes, and re-registers both names as no-ops (R5.14).
- **Visibility.** `isToastVisible()` is true while either toast exists. `visibleToastKind()` returns `toastKind` and is used by tests.

**Corvin_Message_Toast DOM** (existing `.toast` styling and close button, R5.9):

```
div.toast.toast--message [role=group] [aria-label="Message from n_corvin"]   (label is proposed wording)
  div.toast__body
    span.toast__sender "n_corvin"
    span.toast__text   CORVIN_MESSAGE
  button.toast__close [aria-label="Close notification"] "Close"
```

The toast has no `role="status"`. The single announcement goes through `announce(CORVIN_ANNOUNCEMENT)` on the shared Live_Region (R5.8). A status role would make screen readers read the inserted toast a second time.

**No wallpaper dimming (R5.15).** `show('corvin')` builds only the toast. It never adds the dimming class or element that `show('wallpaper')` adds, so the wallpaper stays at normal brightness while the Corvin_Message_Toast is visible. When a Corvin toast replaces a Wallpaper_Scare_Toast, `clearEffect()` has already removed the dim. The dimming stays part of the Wallpaper_Scare only, whose DOM, text, timing, and sound stay unchanged (R5.13). `corvin.test.js` checks that no dim is present while the Corvin toast is shown, including right after it replaces a Wallpaper_Scare_Toast (R13.2h).

### game/quests.js and game/questEngine.js

**Trigger.** `QUEST_TRIGGERS` gains `'fileOpenedAfterSolve'`. `checkTrigger` calls `checkTargetString(trigger, 'fileId', 'trigger.fileId', problems)` for it, so a missing or non-string `fileId` is reported (R9.3).

#### Relevance names

`quests.js` must import nothing (`tests/imports.test.js`), so it keeps a private chain reader that uses the same rule as `chapterLevel` in `files.js`. The existing `chapter1Done` helper and the two existing entries stay exactly as they are today (R9.17):

```js
// Reads chapter1Complete safely, even from odd inputs. (unchanged)
function chapter1Done(progress) { /* existing code */ }

// Chapters completed in order: 0 to 3. Same rule as files.js chapterLevel (R9.18).
// A flag counts only when it is exactly true and every earlier flag counts.
// A throwing read stops the count at the last good chapter (R9.19). Never throws.
const CHAPTER_FLAGS = Object.freeze(['chapter1Complete', 'chapter2Complete', 'chapter3Complete']);
function chapterLevel(progress) {
  if (progress === null || typeof progress !== 'object') return 0;
  let level = 0;
  try {
    for (const key of CHAPTER_FLAGS) {
      if (progress[key] !== true) break;
      level += 1;
    }
  } catch {
    // keep the level reached so far
  }
  return level;
}

export const RELEVANCE = Object.freeze({
  chapter1Incomplete: (p) => !chapter1Done(p),          // unchanged
  chapter1Complete:   (p) => chapter1Done(p),           // unchanged: Chapter 1 is complete
  chapter2Pending:    (p) => chapterLevel(p) === 1,     // Chapter 1 done, Chapter 2 not (R9.2)
  chapter3Pending:    (p) => chapterLevel(p) === 2,     // Chapter 2 done, Chapter 3 not (R9.5)
  chapter4Pending:    (p) => chapterLevel(p) >= 3,      // Chapter 3 done; no Chapter 4 flag yet (R9.7)
});
```

Notes:

- **Names follow one style.** `chapterNPending` means "chapter N-1 is complete and chapter N is not". When a Chapter 4 flag is added later, `chapter4Pending` becomes `chapterLevel(p) === 3` and a `chapter5Pending` takes `>= 4`.
- **`chapter1Complete` keeps its meaning.** It holds whenever Chapter 1 is complete, including at levels 2 and 3 (R9.17, R13.2k). No catalog entry uses it after this feature, but it stays in `RELEVANCE` so saved or external references keep working and `validateQuestDefinition` keeps accepting it.
- **Validation.** `checkRelevance` already accepts every own key of `RELEVANCE`, so the three new names pass with no code change (R9.16). Its error message lists the keys, so it now names all five.
- **Odd inputs.** Every condition returns a boolean and never throws (R9.19). For all non-function values, `chapter1Done(p) === (chapterLevel(p) >= 1)`. The two differ only for a function with an own `chapter1Complete: true`, which the game never passes; the property generators do not produce functions.
- **Where the relevance is checked.** `canEnqueue` (via `isRelevant`) checks it when an id is offered, and `takeNext` checks it again when the id reaches the head. That is the existing Phase 3 behavior (R9.9).

Property 6 checks every condition against this chain.

**Engine.** `applyEvent` gains one case:

```js
case 'fileOpenedAfterSolve':
  return onFileOpenedAfterSolve(state, event, progress);

// Only defs with the same fileId (R9.8). A non-string fileId matches nothing.
function onFileOpenedAfterSolve(state, event, progress) {
  if (typeof event.fileId !== 'string') return state;
  const match = (def) => def.trigger.type === 'fileOpenedAfterSolve' && def.trigger.fileId === event.fileId;
  return offerAll(state, match, progress);
}
```

Everything else applies unchanged to the new entries (R9.9):

- `offer` queues `afterNotification` followers right after their leader, so `contacts-zip` follows `messages-unlocked` and `private-folder` follows `contacts-unlocked`.
- `takeNext` drops irrelevant heads.
- The `desktopShown` catch-up offers every `afterNotification` def, which gives R9.10 and R9.11.
- `shownIds` stops repeats.

No new entry has kind `reminder`, so `dueReminder` never finds one (R9.12).

### os/questNotifier.js (no change)

The notifier already:

- passes any event object to `step`, so `fileOpenedAfterSolve` events from `main.js` need no change;
- holds and closes toasts on `wallpaperShown` and `wallpaperClosed`, which now report either Atmosphere toast;
- reads `isWallpaperToastVisible()` at install, which now covers the Corvin_Message_Toast too;
- uses `WALLPAPER_GAP_MS` (1000 ms) after the close, inside the 900 to 1500 ms window of R5.12.

### main.js wiring (R8.11)

```js
const desktop = mountRealDesktop(parent, {
  // ...existing options...
  requestWallpaperScare: () => atmosphere && atmosphere.requestWallpaperScare(),
  requestCorvinMessage: () => atmosphere && atmosphere.requestCorvinMessage(),          // new
  onDiaryOpenedAfterSolve: () => notify({ type: 'diaryOpenedAfterSolve' }),
  onFileOpenedAfterSolve: (fileId) => notify({ type: 'fileOpenedAfterSolve', fileId }), // new
  // ...
});
```

`installAtmosphere` and `installQuestNotifier` calls stay as they are.

### Styles

- `styles/contacts.css` (new, imported from `main.css` after `explorer.css`):
  - `.contacts__list` has `list-style: none`, a grid gap, and no padding.
  - `.contact-card` has a `#1c2440` background, a 1px `#3a4666` border, and 8px radius.
  - `.contact-card__name` is `1.125rem` (18px), weight 700, `var(--text)` (`#f2f5fa`, about 14:1 on `#1c2440`), with `min-height: 1.4em` so the blank name line keeps its height.
  - `.contact-card__detail` is `1rem` (16px), `var(--text-muted)` (`#c3cbdb`, about 9:1 on `#1c2440`).
  - `.contacts:focus-visible` gets the shared focus outline.
- `styles/desktop.css`: `.toast--message` stacks the sender above the text, with `max-width: min(26rem, calc(100vw - 24px))` like `.quest-toast`. `.toast__sender` is `1rem` weight 700, and `.toast--message .toast__text` is `1rem` weight 400. Both use the existing `.toast` colors (`#f2f5fa` on `#161c30`, about 15:1). The existing `prefers-reduced-motion` rule for `.toast` covers it.
- `styles/notes.css`: `.notes-article:focus-visible` gets the shared focus outline.
- `styles/unlockDialog.css`: `.unlock-dialog__prerequisite` uses the same font size and color as `.unlock-dialog__message`, with a small top margin.

All new text is 16px or larger and at least 4.5:1 (R11.1). No new image, sound, or font file is added (R11.7).

## Data Models

### File_Catalog

| id | kind | puzzleId | chapter | opens | Prerequisite_Line |
|---|---|---|---|---|---|
| `mira_diary.txt` | text | `chapter1` | 1 | notes | `null` |
| `messages.db` | db | `chapter2` | 2 | notes | "Solve mira_diary.txt first." |
| `contacts.zip` | zip | `chapter3` | 3 | contacts | "Solve messages.db first." |
| `note.txt` | text | `null` | `null` | notes | `null` |

Status by `chapterLevel` (R1.3):

| `chapterLevel` | `note.txt` | `mira_diary.txt` | `messages.db` | `contacts.zip` |
|---|---|---|---|---|
| 0 | unlocked | locked | unavailable | unavailable |
| 1 | unlocked | unlocked | locked | unavailable |
| 2 | unlocked | unlocked | unlocked | locked |
| 3 | unlocked | unlocked | unlocked | unlocked |

The eight combinations of the three flags map to levels as follows. Any combination with `chapter1Complete` not `true` is level 0. `{1, ¬2, *}` is level 1. `{1, 2, ¬3}` is level 2. `{1, 2, 3}` is level 3.

### Puzzle_Definitions

| Field | Chapter 2 | Chapter 3 |
|---|---|---|
| `id` / `fileId` / `hintKey` | `chapter2` / `messages.db` / `chapter2HintLevel` | `chapter3` / `contacts.zip` / `chapter3HintLevel` |
| `lesson` | "Text is a sequence of characters.", "text[::-1] reads it backwards." | "A list holds items in order.", "Counting starts at 0, so the third item is [2]." |
| `starterCode` | `signature = "nivroc_n"` `\n` `print(___)` | `contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]` `\n` `# The third contact never replied.` `\n` `print(contacts[___])` |
| `expectedOutput` | `n_corvin` (the signature reversed) | `Daniel Corvin` (index 2) |
| `hints` | "Try reading the signature backwards." / "Slicing with a step of -1 reverses text." / "print(signature[::-1])" | "Lists start counting at 0." / "The third item has index 2." / "print(contacts[2])" |
| `prompt` (proposed) | "The messages are signed with a name written backwards. Fill in the blank so the script prints the real name." | "One of Mira's contacts never replied. Fill in the blank so the script prints that contact's name." |
| `successText` (proposed) | "Access granted. messages.db is open." | "Access granted. contacts.zip is open." |
| `wrongText` (proposed) | "That is not the real name. messages.db stays locked." | "That is not the contact who never replied. contacts.zip stays locked." |

Answers are checked only by `checkOutput(stdout, expectedOutput)`, which removes one trailing newline and then requires exact equality (R3.9, R3.10, R6.9, R6.10). The player's code is never inspected.

### Message_Lines (R4.4 to R4.7, proposed wording)

```js
export const MESSAGE_LINES = Object.freeze([
  '[00:14] Hi Mira. Working late again? So am I. - nivroc_n',
  '[01:02] I read your commit notes tonight. Very tidy work. - nivroc_n',
  '[01:47] Your desk lamp is still on. You should get some rest. - nivroc_n',
  '[02:30] I would love to see what you found. Only if you want to share. - nivroc_n',
  '[03:05] You moved some files today. I noticed. - nivroc_n',
  "[03:41] No reply again. That's fine. I'm patient too. - nivroc_n",
]);
```

Every line matches `/^\[0[0-4]:[0-5]\d\] .+ - nivroc_n$/`.

### Contact_Cards (R7.5, R7.6)

| # | name | detail | accessible name |
|---|---|---|---|
| 1 | Iris Navarro | QA Lead (proposed) | "Iris Navarro, QA Lead" |
| 2 | Tomas Reyes | Sound Designer (proposed) | "Tomas Reyes, Sound Designer" |
| 3 | Daniel Corvin | never replied | "Daniel Corvin, never replied" |
| 4 | (empty) | Developer | "Developer" |

### Quest_Definitions (appended after the five Phase 3 entries)

| id | kind | title | text | trigger | action | relevance |
|---|---|---|---|---|---|---|
| `messages-db` (changed) | quest | New Quest: messages.db | Read the signature backwards. | afterNotification `diary-unlocked` | none | `chapter2Pending` (was `chapter1Complete`) |
| `messages-unlocked` | complete | Quest complete: messages.db | Read the late-night messages. (proposed) | fileOpenedAfterSolve `messages.db` | openFile `messages.db` | none, like `diary-unlocked` |
| `contacts-zip` | quest | New Quest: contacts.zip | Find the contact who never replied. (proposed) | afterNotification `messages-unlocked` | openFile `contacts.zip` | `chapter3Pending` |
| `contacts-unlocked` | complete | Quest complete: contacts.zip | See who is on Mira's list. (proposed) | fileOpenedAfterSolve `contacts.zip` | openFile `contacts.zip` | none, like `diary-unlocked` |
| `private-folder` | quest | New Quest: Private/ | Coming soon... | afterNotification `contacts-unlocked` | none | `chapter4Pending` |

Catalog order is: `find-diary`, `learn-print`, `diary-unlocked`, `messages-db`, `find-diary-reminder`, `messages-unlocked`, `contacts-zip`, `contacts-unlocked`, `private-folder`. The catalog stays deep-frozen. `QUEST_IDS` and `normalizeShownIds` pick up the new ids automatically (R9.13, R9.15).

Expected flow in a normal game:

1. A Chapter 2 solve fires `fileOpenedAfterSolve("messages.db")`, which queues `messages-unlocked`.
2. `contacts-zip` is queued right after it, because `chapter3Pending` now holds.
3. `messages-db` is dropped at show time if it is still queued, because `chapter2Pending` no longer holds.
4. Chapter 3 works the same way with `contacts-unlocked`, then `private-folder` (`chapter4Pending`), and a queued `contacts-zip` is dropped.

### Progress version 4

```js
export const PROGRESS_VERSION = 4;
export const PROGRESS_KEYS = Object.freeze([
  'version', 'bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete',
  'chapter1Complete', 'chapter1HintLevel',
  'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel',
  'shownQuestIds', 'calmMode',
]);
// defaultProgress(calm) adds chapter2Complete: false, chapter2HintLevel: 0,
// chapter3Complete: false, chapter3HintLevel: 0.
```

Validation helpers build on each other:

| Helper | Adds to the previous helper |
|---|---|
| `hasValidV1Fields(p)` | unchanged |
| `hasValidV2Fields(p)` | unchanged (`chapter1Complete` boolean, `chapter1HintLevel` integer 0 to 3) |
| `hasValidV3Fields(p)` (new) | `isStringArray(p.shownQuestIds)` |
| `hasValidV4Fields(p)` (new) | `chapter2Complete` and `chapter3Complete` booleans, `chapter2HintLevel` and `chapter3HintLevel` integers 0 to 3 |

`buildV4(p, chapter1, chapter2and3, ids)` writes only known fields in key order. `tryMigrate(data)`:

| Input | Result |
|---|---|
| `version: 1` and valid v1 fields | v1 values, Chapter 1 defaults, `shownQuestIds: []`, new fields default (R10.5) |
| `version: 2` and valid v2 fields | v2 values, `shownQuestIds: []`, new fields default (R10.4) |
| `version: 3` and valid v3 fields | v3 values, `normalizeShownIds(shownQuestIds)`, new fields default (R10.3) |
| `version: 4` and valid v4 fields | every value, `normalizeShownIds(shownQuestIds)` (R10.6) |
| anything else, including `version >= 5` | `null`. `migrateProgress` and `deserializeProgress` then return `defaultProgress()`, and `loadProgress` returns the reduced-motion Calm default (R10.7). |

`validV3OrDefault` becomes `validV4OrDefault`, which accepts only valid v4. The merge keys become:

```js
const FLAG_KEYS  = ['bootSeen', 'stickyDismissed', 'tutorialComplete', 'chapter1Complete', 'chapter2Complete', 'chapter3Complete'];
const LEVEL_KEYS = ['hintLevel', 'chapter1HintLevel', 'chapter2HintLevel', 'chapter3HintLevel'];
```

The rules are unchanged: OR for flags, max for levels with the same `isHint` check, ordered union for `shownQuestIds`, and replace for `calmMode` (R10.10, R10.11). `serializeProgress`, `deserializeProgress`, `resetProgressObject`, `updateProgress`, `resetProgress`, and `loadProgress` keep their code. They pick up the new shape through `PROGRESS_KEYS`, `defaultProgress`, and `tryMigrate` (R10.2, R10.9, R10.13).

**Field ownership** (additions to the Phase 3 table):

| Field | Owner (call site) | Merge rule |
|---|---|---|
| `chapter2Complete`, `chapter3Complete` | `desktop.js` `handleSolved` via `persist` | `stored \|\| patch` |
| `chapter2HintLevel`, `chapter3HintLevel` | `desktop.js` puzzle `save` (from `puzzleDialog` > `connectHints`) | `max(stored, patch)` |

Reset still runs `resetProgress()` and then destroys the Desktop, the Atmosphere, and the notifier in one click handler. `persist` and `handleSolved` return early after `destroy()`, so a late correct run cannot bring back `chapter2Complete` or `chapter3Complete` (R8.9, R10.13). `shouldRestoreMira` keeps reading `deserializeProgress(raw).chapter1Complete === true`, and a v4 save keeps that field (R10.14).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The reflection step after the prework removed several overlaps:

- The R1.3 status table, the R1.8 chain, and the R1.9 odd inputs are one property (Property 1).
- The routing criteria R1.4 to R1.7 and route totality are one property (Property 2).
- The Chapter 2 and Chapter 3 output checks share one property over both puzzles (Property 3).
- Calm_Mode, typing, the single retry, and the one-toast rule for the Corvin_Message_Toast are one timeline property (Property 4).
- R10.6 (valid v4 loads) is covered by the round trip (Property 10) together with the migration property (Property 8).

Examples cover everything that is fixed data or a single DOM scenario.

### Property 1: A later chapter file is never opened or offered before the earlier chapter

*For any* Progress value (`fc.anything()`, records with arbitrary values of any type for `chapter1Complete`, `chapter2Complete`, and `chapter3Complete`, and objects or Proxies whose flag getters throw), `getFileStatus` and `listFiles` never throw. For every file, the status equals the R1.3 table at the model level, where the model level is written from the requirement: `c1 = chapter1Complete === true`, `c2 = c1 && chapter2Complete === true`, `c3 = c2 && chapter3Complete === true`. A read that throws counts as `false` for that flag and every later one. In particular:

- `messages.db` is `locked` or `unlocked` only when `c1` holds, and `unlocked` only when `c2` holds;
- `contacts.zip` is `locked` or `unlocked` only when `c2` holds, and `unlocked` only when `c3` holds;
- `note.txt` is always `unlocked`.

**Validates: Requirements 1.3, 1.8, 1.9**

### Property 2: Routing is total and matches the file status

*For any* id (arbitrary strings, the catalog ids, `"__proto__"`, `"constructor"`, `"toString"`, and non-string values) and *any* Progress value from the Property 1 generator, `routeOpen` never throws and returns a Route whose `kind` is `notes`, `puzzle`, `contacts`, or `unavailable`. Ids outside the File_Catalog give `{ kind: "unavailable", fileId: id }`. For catalog ids:

- the kind is `puzzle`, with the catalog `puzzleId` and `fileId`, exactly when `getFileStatus` is `locked`;
- `contacts` exactly when the id is `contacts.zip` and the status is `unlocked`;
- `notes` exactly when the status is `unlocked` for any other file;
- `unavailable` exactly when the status is `unavailable`.

**Validates: Requirements 1.4, 1.5, 1.6, 1.7, 1.9**

### Property 3: The new puzzles accept the right output from any program and reject every near miss

*For each* of the Chapter_2_Puzzle and the Chapter_3_Puzzle, and *for any* template program that prints the answer, the template's known stdout is accepted by `checkOutput(stdout, expectedOutput)` with and without one trailing newline. The stdout is computed in JavaScript, either as `CHAPTER2_SIGNATURE` reversed or as `CHAPTER3_CONTACT_NAMES[2]`.

- Chapter 2 templates: `print(signature[::-1])`, `print("".join(reversed(signature)))`, a generated variable name holding `signature[::-1]`, `print("n_corvin")`, and `print(signature[::-1], end="\n")`.
- Chapter 3 templates: `print(contacts[2])`, `print(contacts[-2])`, `print(contacts[1 + 1])`, a generated variable name holding `contacts[2]`, and `print("Daniel Corvin")`.

Every single-character insertion, deletion, or replacement of the printed text is rejected, with and without a trailing newline.

**Validates: Requirements 3.9, 3.10, 6.9, 6.10**

### Property 4: The Corvin_Message_Toast obeys the Scare_Gate and retries at most once

*For any* timeline of keystrokes, Calm_Mode changes, `requestCorvinMessage` calls, `requestWallpaperScare` calls, close-button clicks, and time advances, run on a fake clock with the real `createScareGate`, `setScareGate`, and `installAtmosphere` on a fake DOM:

- every Corvin_Message_Toast appearance happens at a time `t` when Calm_Mode is off and `t - lastKeystroke >= TYPING_WINDOW_MS`;
- no Corvin_Message_Toast is in the toast host while Calm_Mode is on;
- every appearance time equals the time `r` of some Corvin request, or `r + RETRY_DELAY_MS`, and the number of appearances is at most the number of requests;
- the toast host never holds more than one Atmosphere toast.

**Validates: Requirements 5.4, 5.5, 5.6, 5.7, 5.11**

### Property 5: A Quest_Toast and the Corvin_Message_Toast are never visible together

*For any* timeline of quest events, Corvin_Message_Toast requests, keystrokes, Quest_Toast and Atmosphere toast closes, Calm_Mode changes, and time advances, run through the real `installAtmosphere` and `installQuestNotifier`, which share one fake-DOM toast host, a fake clock, and a real Scare_Gate wired as in `main.js`, no point in the run has both a `.quest-toast` and a `.toast--message` in the toast host. The quest events are `desktopShown`, `fileOpenedAfterSolve` with each file id, and `dialogOpened` and `dialogClosed`. `onToastChange` is mapped to `wallpaperShown` and `wallpaperClosed`, and `isWallpaperToastVisible` is mapped to `isToastVisible`. The check runs after every entry and inside every `toastHost.append`. In addition, no Quest_Toast is appended while `atmosphere.isToastVisible()` is true.

**Validates: Requirements 5.12**

### Property 6: Relevance_Conditions never throw and keep their meanings over the chapter chain

*For any* Progress value from the Property 1 generator (`fc.anything()`, records of arbitrary chapter flags, objects with throwing getters, and a throw-all Proxy), every function in `RELEVANCE` returns a boolean without throwing, and `RELEVANCE` has exactly the keys `chapter1Incomplete`, `chapter1Complete`, `chapter2Pending`, `chapter3Pending`, and `chapter4Pending`. With the model chain `c1`, `c2`, `c3` written from the Glossary as in Property 1 (a throwing read counts as `false` for that flag and every later one), the following hold:

- `RELEVANCE.chapter1Incomplete(p) === !c1`;
- `RELEVANCE.chapter1Complete(p) === c1`, whatever `chapter2Complete` and `chapter3Complete` say;
- `RELEVANCE.chapter2Pending(p) === (c1 && !c2)`;
- `RELEVANCE.chapter3Pending(p) === (c2 && !c3)`;
- `RELEVANCE.chapter4Pending(p) === c3`.

In addition, `chapterLevel` from `files.js` agrees with the model (`chapterLevel(p) === c1 + c2 + c3`), so the File_Catalog and the Quest_Catalog read the same chain.

**Validates: Requirements 1.8, 9.2, 9.5, 9.7, 9.16, 9.17, 9.18, 9.19**

### Property 7: Chapter quests show once, in order, and only when relevant

*For any* timeline run through `tests/questSim.js` with these entries:

- quest events: `desktopShown`, `diaryOpenedAfterSolve`, and `fileOpenedAfterSolve` with each catalog file id, unknown ids, or non-string ids;
- dialog and Atmosphere toast holds;
- keystrokes and reloads;
- progress changes that only move forward through `chapter1Complete`, `chapter2Complete`, and `chapter3Complete`, plus a few backward flips at low weight;
- toast closes and time advances.

Then:

- no Notification_Id appears twice in the show log;
- `messages-db` is never shown unless `chapter2Pending` holds (Chapter_1_Complete true, Chapter_2_Complete false);
- `contacts-zip` is never shown unless `chapter3Pending` holds (Chapter_2_Complete true, Chapter_3_Complete false);
- `private-folder` is never shown unless `chapter4Pending` holds (Chapter_3_Complete true);
- `messages-unlocked` and `contacts-unlocked` are shown only after a `fileOpenedAfterSolve` event with their own `fileId`.

**Validates: Requirements 9.2, 9.5, 9.7, 9.8, 9.9**

### Property 8: Migration is total and returns valid version 4 progress

*For any* input, `migrateProgress` never throws and returns valid version 4 Progress whose keys are exactly `PROGRESS_KEYS`, in order. For string inputs, `deserializeProgress` behaves the same way. The inputs include:

- `fc.anything()` and arbitrary JSON strings;
- valid v1, v2, v3, and v4 objects;
- valid v4 objects with one field removed, retyped, or set out of range;
- version 5 or higher;
- objects whose getters throw.

For every input that is not a valid v1, v2, v3, or v4 save, the result deep-equals `defaultProgress()`.

**Validates: Requirements 10.7, 10.8**

### Property 9: Older saves migrate to version 4 without losing a field

*For any* valid version 3 object, `migrateProgress` returns every v3 field value, with `shownQuestIds` equal to `normalizeShownIds` of the input, `version: 4`, and the four new fields at their defaults. *For any* valid version 2 object, it returns every v2 field value, with `shownQuestIds: []` and the new defaults. *For any* valid version 1 object, it returns every v1 field value, with the Chapter 1 defaults, `shownQuestIds: []`, and the new defaults.

**Validates: Requirements 10.3, 10.4, 10.5**

### Property 10: Version 4 progress round-trips

*For any* valid version 4 Progress, with `shownQuestIds` a shuffled subarray of `QUEST_IDS`, `deserializeProgress(serializeProgress(p))` deep-equals `p`, and `serializeProgress(deserializeProgress(serializeProgress(p)))` equals `serializeProgress(p)`.

**Validates: Requirements 10.2, 10.6, 10.9**

### Property 11: Saves never revert the new chapter fields

*For any* interleaving of writer saves through `updateProgress` on a fake store, the stored progress after every step matches a reference model. The interleaving mixes:

- the Desktop writer sending `pick(sessionCopy, DESKTOP_FIELDS)` from a possibly stale snapshot;
- the other Phase 3 writers;
- patches with wrongly typed or out-of-range values for the four new fields, such as `"true"`, `1`, `4`, `-1`, `1.5`, and `null`;
- saves that throw;
- `resetProgress` calls.

In the model:

- `chapter2Complete` and `chapter3Complete` are the OR of their valid writes since the last Reset;
- `chapter2HintLevel` and `chapter3HintLevel` are the max of their valid writes since the last Reset;
- every other field keeps its Phase 3 rule.

**Validates: Requirements 8.8, 10.10, 10.11, 10.12**

### Property 12: Reset keeps only Calm_Mode

*For any* valid version 4 Progress, `resetProgressObject` returns `defaultProgress(p.calmMode)`: every chapter flag is `false`, every hint level is `0`, and `shownQuestIds` is `[]`.

**Validates: Requirements 10.13**

### Mapping to R13.3 items

| R13.3 item | a | b | c | d | e | f | g | h | i | j | k | l |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Property | 1 | 2 | 3 | 8 | 9 | 10 | 11 | 12 | 7 | 4 | 5 | 6 |

Every R13.3 item maps to exactly one property, and every property maps to one item.

## Error Handling

| Situation | Behavior |
|---|---|
| `getFileStatus`, `routeOpen`, or `listFiles` gets a non-object Progress, wrongly typed flags, throwing getters, or a hostile Proxy | `chapterLevel` stops at the first flag that is not `true` or that throws. Nothing throws, and nothing unlocks early (R1.9). |
| `routeOpen` gets an unknown or non-string id, or a prototype name | `{ kind: "unavailable", fileId }`. The Desktop opens the Not_Available_Dialog with no Prerequisite_Line. |
| `prerequisiteLine` gets any non-catalog value | `null`, without throwing (R2.1). |
| A puzzle Route has a `puzzleId` with no definition | `puzzleFor` returns `null`, and the Desktop opens the Not_Available_Dialog (R8.2). |
| A correct run arrives after `destroy()` or Reset | `handleSolved` returns at once. No save, window, hook, or scare (R8.9). |
| `saveProgress` throws during a solve or a hint save | `persist` has already updated the session copy, so the file stays unlocked and the hint level stays for the session. The next successful save re-sends every Desktop field. |
| `loadProgress` throws inside `persist` | `loadLatest()` falls back to the session copy, as today. |
| `onFileOpenedAfterSolve`, `requestCorvinMessage`, `onDialogOpen`, or `onDialogClose` throws | Caught by `fireHook` or the `try` around the scare request. The Success_Flow finishes. |
| Corvin_Message_Toast blocked by Calm_Mode or typing | One retry after `RETRY_DELAY_MS`. Dropped if still blocked. No announcement and no sound for a blocked or dropped request (R5.6). |
| Calm_Mode turns on while the Corvin_Message_Toast is visible or a retry is pending | `cancel()` removes the toast and clears every retry timer (R5.7). |
| A Wallpaper_Scare and a Corvin_Message_Toast are requested close together | The newer one replaces the older one in the single toast slot. `onToastChange(false)` and then `onToastChange(true)` keep the Quest_Notifier consistent (R5.11). |
| `playNotifySound` throws or rejects | Ignored, as for the Wallpaper_Scare. The toast still shows. |
| Desktop destroyed while a toast or retry exists | `atmosphere.destroy()` cancels both scares and registers no-ops (R5.14). The notifier and the Desktop clean up as in Phase 3. |
| Saved data is v1, v2, or v3 | Migrated to v4 with defaults for the new fields (R10.3 to R10.5). |
| Saved data is corrupt, has a wrong type, or has version 5 or higher | `defaultProgress()`. `loadProgress` uses the reduced-motion Calm default (R10.7). |
| A `fileOpenedAfterSolve` event has a non-string or unknown `fileId` | The engine queues nothing. Unknown events still leave the state unchanged. |
| A Relevance_Condition gets a non-object Progress, wrongly typed flags, or throwing getters | `chapter1Done` and `chapterLevel` catch the throw. A flag that is not exactly `true` or cannot be read counts as not complete, and the condition returns a boolean (R9.19). `isRelevant` keeps its own `try` as a second guard. |

## Testing Strategy

All tests run with `npm test` (`node --test`) and the existing `fast-check` dev dependency. No dependency is added. DOM tests use `tests/fakeDom.js`, and timers use `node:test` `mock.timers` or injected `setTimer`, `clearTimer`, and `now`, as the Phase 2 and Phase 3 tests do. If `fakeDom.js` lacks a helper, it is extended additively, and existing helpers keep their behavior. Every test listed here is required. None is optional (R13.5).

PBT fits this feature because its core is pure logic with large input spaces: the chapter chain over arbitrary progress values, routing over arbitrary ids, output checking over arbitrary text, migration and merge over arbitrary saves, and gate and hold logic over arbitrary timelines. The DOM rendering of the windows, dialogs, and toasts is checked with examples instead.

### Property-based tests

- Each correctness property has a single property test in its own file under `tests/`, with `numRuns` of at least 100 (R13.4). Timeline properties use 200 to 300 runs.
- Each file starts with the tag comment `// Feature: hallowin-chapters-2-3, Property N: <property text>`, followed by `// **Validates: Requirements X.Y**`.
- The generators:
  - Progress values are `fc.oneof(fc.anything(), fc.record({ chapter1Complete: fc.anything(), chapter2Complete: fc.anything(), chapter3Complete: fc.anything() }, { requiredKeys: [] }))`, plus a builder for objects with throwing getters and a throw-all Proxy.
  - Timelines are arrays of `{ dt, ... }` entries, where `dt` runs from 0 to 12000 ms, with keystroke bursts weighted so that requests often land inside the Typing_Window.
  - Valid save generators use `fc.boolean()` and `fc.integer({ min: 0, max: 3 })` for the new fields.
- New file names avoid the `atmosphere*`, `scares*`, `questEngine*`, and `teamRestore*` prefixes, so that the R12.5 list of unchanged files stays easy to check.

| File | Property |
|---|---|
| `files.chapterOrder.property.test.js` | 1 |
| `files.routeStatus.property.test.js` | 2 |
| `puzzle.chapters.property.test.js` | 3 |
| `corvin.gate.property.test.js` | 4 |
| `corvin.quests.property.test.js` | 5 |
| `quests.relevanceChain.property.test.js` | 6 |
| `chapters.quests.property.test.js` (uses `tests/questSim.js` unchanged) | 7 |
| `progress.v4.migrate.property.test.js` | 8 |
| `progress.v4.legacy.property.test.js` | 9 |
| `progress.v4.roundtrip.property.test.js` | 10 |
| `progress.v4.merge.property.test.js` | 11 |
| `progress.v4.reset.property.test.js` | 12 |

### Example-based unit tests

- **`chapter2.test.js`** (R13.2a, b, g):
  - `CHAPTER2_PUZZLE` passes `validatePuzzleDefinition` with `[]`;
  - exact lesson lines, and their join with one space;
  - exact starter code string;
  - hints in order, prompt, success text, wrong text, and `hintKey`;
  - `expectedOutput === [...CHAPTER2_SIGNATURE].reverse().join("")`, accepted with and without `"\n"`;
  - `MESSAGE_LINES`: 6 lines (5 to 7 allowed), exact text, each matching the time and signature regex, and no gore or threat words from the `tests/quests.test.js` word list.
- **`chapter3.test.js`** (R13.2a, b, g):
  - the same puzzle checks for `CHAPTER3_PUZZLE`;
  - `expectedOutput === CHAPTER3_CONTACT_NAMES[2]`;
  - the starter code's list literal equals the names joined with `", "`;
  - `CONTACT_CARDS` order and texts, with the blank card as `{ name: "", detail: "Developer" }`.
- **`files.chapters.test.js`** (R13.2c, d):
  - all eight combinations of the three flags give the R1.3 status of every file and the exact Route;
  - the new `puzzleId`, `chapter`, and `opens` fields;
  - unchanged ids, names, and kinds;
  - `prerequisiteLine` for both files, for `mira_diary.txt`, `note.txt`, `"__proto__"`, `""`, `42`, `null`, `undefined`, and `{}`.
- **`desktop.chapters.test.js`** (fake DOM, mocked timers; R13.2e, f, plus R1.10, R2.2 to R2.6, R3.11, R3.12, R4.1 to R4.3, R4.8, R4.9, R5.1, R6.11, R6.12, R7.1 to R7.3, R7.9 to R7.11, R8.1 to R8.9, R11.4, R11.8):
  - **Not_Available_Dialog:**
    - `messages.db` at level 0 shows "Not available yet", the message line, then `.unlock-dialog__prerequisite` "Solve mira_diary.txt first.", then Close;
    - `contacts.zip` at levels 0 and 1 shows "Solve messages.db first.";
    - an unknown id has no prerequisite element;
    - the runner is never called and no window opens.
  - **Chapter 2 at level 1:**
    - opening `messages.db` shows the Chapter 2 lesson before the prompt and the Code_Box;
    - a wrong run shows `wrongText`;
    - Hint saves `chapter2HintLevel: 1`, and a reopened dialog shows the hint;
    - a correct run makes one save with `chapter2Complete: true`, and the padlock is `is-breaking`, or `is-unlocked` under Calm_Mode;
    - after 1200 ms the dialog is closed and `file:messages.db` is open with `MESSAGE_LINES` and `handwriting: false`;
    - `onFileOpenedAfterSolve` is called once with `"messages.db"`, after the window opened;
    - `requestCorvinMessage` is called once, after the window opened, and `requestWallpaperScare` is not called;
    - `onDialogOpen` and `onDialogClose` are called once each;
    - File Explorer and the Start_Menu show `messages.db` "unlocked" and `contacts.zip` "locked";
    - a second `openFile("messages.db")` opens or focuses the window and reports nothing.
  - **Chapter 3 at level 2:** the same checks with `chapter3HintLevel`, `file:contacts.zip`, the callback value `"contacts.zip"`, and no scare request.
  - **Late run:** a correct run that resolves after `destroy()` saves nothing and calls no hook.
  - **`puzzleFor`:** returns `null` for `"chapter4"`, `"constructor"`, and `undefined`.
  - **Window size:** both reward windows lie inside the area above the Taskbar for `screen` sizes 1280x720 and 1920x1080.
- **`contacts.test.js`** (R13.2g, R7.4 to R7.8, R11.3):
  - `renderContacts` builds a `ul[role=list]` with four `li` in order, and each `li`'s `aria-label` equals `contactCardLabel(card)`;
  - the blank card has an empty name line and the label "Developer";
  - there are no `img`, `a`, or `svg` elements;
  - the section has `tabindex="0"`;
  - text goes in through `textContent`, so a card name such as `"<b>x</b>"` renders as text.
- **`corvin.test.js`** (fake DOM, injected timers; R13.2h, R5.1 to R5.14):
  - the exact sender and message texts, in that order;
  - one announcement, equal to `CORVIN_ANNOUNCEMENT`;
  - no `role="status"`;
  - the close button removes the toast;
  - it closes at 8000 ms and not at 7999;
  - Calm_Mode at request time drops the request after its retry;
  - typing gives one retry that shows the toast, and typing again before the retry drops it, with no timers left;
  - Calm_Mode on while the toast is visible removes it, and Calm_Mode on cancels a pending retry;
  - a Corvin request while the Wallpaper_Scare_Toast is up leaves exactly one toast, with `onToastChange` reporting `[true, false, true]`;
  - no wallpaper dimming (R5.15): while the Corvin_Message_Toast is visible, the wallpaper has no dim class or dim element, both when it shows on its own and right after it replaces a Wallpaper_Scare_Toast;
  - `visibleToastKind()` follows each toast;
  - the sound plays once per appearance;
  - `destroy()` removes the toast and blocks later requests;
  - the Wallpaper_Scare DOM (first `span` text, dimming) is unchanged.
- **`quests.chapters.test.js`** (R13.2i, R9.1 to R9.15):
  - exact fields of `messages-db` (relevance `chapter2Pending`), `messages-unlocked` (no relevance), `contacts-zip` (`chapter3Pending`), `contacts-unlocked` (no relevance), and `private-folder` (`chapter4Pending`);
  - the Relevance_Conditions for all eight combinations of the three chapter flags (R13.2k): `chapter2Pending`, `chapter3Pending`, and `chapter4Pending` follow the Glossary; `chapter1Complete` is `true` for every combination with `chapter1Complete: true`, including `{ true, true, true }`; `chapter1Incomplete` is its negation; a later flag without the earlier one (for example `{ false, true, true }`) makes every new condition `false`;
  - `validateQuestDefinition` accepts the names `chapter2Pending`, `chapter3Pending`, and `chapter4Pending`, and still accepts `chapter1Complete` (R9.16, R9.17);
  - `validateQuestDefinition` reports a problem for `fileOpenedAfterSolve` with a missing, numeric, or `null` `fileId`, and none for a string;
  - the engine: `fileOpenedAfterSolve("messages.db")` at level 2 queues `["messages-unlocked", "contacts-zip"]`;
  - `fileOpenedAfterSolve("contacts.zip")` at level 3 queues `["contacts-unlocked", "private-folder"]`;
  - a non-matching or non-string `fileId` queues nothing;
  - `desktopShown` at level 2 queues only `contacts-zip`, and at level 3 only `private-folder`;
  - with those ids already shown, nothing is queued;
  - no catalog entry of kind `reminder` has a `questId` among the new ids;
  - `normalizeShownIds` keeps all four new ids;
  - visible strings contain no brand words, gore, or threat words.
- **`progress.v4.test.js`** (R13.2j, R10.1, R10.2, R10.7, R10.13, R10.14):
  - `PROGRESS_VERSION === 4`;
  - the default object and `PROGRESS_KEYS` order;
  - one valid v1, v2, and v3 save migrated to an exact v4 object;
  - `{ "version": 5 }` gives defaults;
  - `resetProgressObject` of a full v4 object;
  - `shouldRestoreMira` is `true` for a serialized v4 save with `chapter1Complete: true` and `false` without it.
- **`chapters.static.test.js`** (R8.11, R11.1, R11.5 to R11.7, R13.1, R13.6):
  - `src/chapters/chapter2.js`, `src/chapters/chapter3.js`, and `src/game/files.js` contain no `import` or `export ... from` statements;
  - `src/apps/contacts.js` exists and does not reference `localStorage`;
  - `src/main.js` passes `requestCorvinMessage` and `onFileOpenedAfterSolve` to `mountRealDesktop`;
  - the test stores a constant labeled "known before Chapters 2-3" listing every file under `assets/` at the start of this spec (recursive, including dotfiles): `assets/fonts/.gitkeep`, `assets/images/.gitkeep`, `assets/images/hallowin-logo.svg`, `assets/images/mira-avatar.svg`, `assets/images/team-blank.svg`, `assets/images/team-daniel.svg`, `assets/images/team-iris.svg`, `assets/images/team-tomas.svg`, `assets/images/wallpaper.svg`, `assets/sounds/.gitkeep`;
  - every `assets/...` path referenced by this feature's code and CSS (`src/chapters/chapter2.js`, `src/chapters/chapter3.js`, `src/apps/contacts.js`, `styles/contacts.css`, and the Chapter 2/3 and Corvin additions in `src/game/files.js`, `src/os/atmosphere.js`, `src/os/desktop.js`, `src/apps/notes.js`, and `src/game/quests.js`) is on that list; the check does not require the `assets/` folders to hold exactly that list, so later features may add assets;
  - `styles/contacts.css` declares `font-size` of at least `1rem` for card text, and `styles/main.css` imports it;
  - every new user-facing string has no Microsoft product names.

### Existing tests (R12)

Only the fourteen files named in R12.4 change, and only in the ways R12.2 lists:

- **Progress files** (`progress.migrate.test.js`, `progress.v1.property.test.js`, `progress.migrate.property.test.js`, `progress.v2tov3.property.test.js`, `progress.v3.test.js`, `progress.roundtrip.property.test.js`, `progress.merge.property.test.js`, `progress.reset.property.test.js`, `progress.shownIds.property.test.js`):
  - version 3 becomes 4 in expected values and current-version fixtures;
  - the four fields are added with defaults, generators, and key-order positions;
  - `{ version: 4 }` as the "newer version" example becomes 5;
  - the Desktop writer row in the merge tables lists the four fields, and the flag and level key lists gain them.
- **`quests.test.js`** (R12.2f): in the expected `messages-db` entry, the text becomes "Read the signature backwards." and the relevance becomes `"chapter2Pending"` in place of `"chapter1Complete"`. The four new entries are appended to `EXPECTED`. Every other expected field stays as it is.
- **`questEngine.relevance.property.test.js`** (R12.2i): one string changes. The `droppedComplete` coverage counter becomes
  `if (result.drops.some((d) => getQuest(d.id).relevance === "chapter2Pending")) seen.droppedComplete += 1;`.
  Comments that name the `messages-db` relevance may name `chapter2Pending`. Why the behavior is unchanged:
  - the counter still counts runs where `messages-db` was dropped, because `messages-db` is still the only entry whose relevance tracks "Chapter 1 complete" in this test;
  - the test's progress only ever sets `chapter1Complete`, so `chapter2Pending(p) === chapter1Complete(p)` for every generated value;
  - `relevantOracle` reads `RELEVANCE[def.relevance]` from the catalog, so it needs no edit and checks the new condition;
  - `contacts-zip` and `private-folder` are never relevant in this test (no `chapter2Complete`), so `canEnqueue` never queues them and they never appear in the shows or drops;
  - the assertions, thresholds (`droppedComplete >= 3`), generators, `numRuns`, examples, and the `chapter1Complete` progress fields stay unchanged.
- **`questEngine.idle.property.test.js`** (R12.2i): one string changes. In `relevantModel`, the branch for the `messages-db` relevance becomes
  `if (def.relevance === "chapter2Pending") return done;`.
  The `chapter1Incomplete` branch and the `chapter1Complete` progress fields in `startProgressArb` and the timeline stay unchanged. Why the behavior is unchanged:
  - the model still treats `messages-db` as relevant exactly when `chapter1Complete === true`, which equals `chapter2Pending` because the test never sets `chapter2Complete`;
  - the model returns `false` for `chapter3Pending` and `chapter4Pending`, which matches the real conditions in this test, so the new entries change nothing;
  - none of the new entries is a reminder, so the idle model's reminder logic sees the same catalog entries as before.
- **`files.test.js`:** with only Chapter 1 complete, the "later-phase files are unavailable" test expects `messages.db` `locked` with the Route `{ kind: "puzzle", puzzleId: "chapter2", fileId: "messages.db" }`, and `contacts.zip` `unavailable`. The `listFiles` check expects `messages.db` `locked`.
- **`files.route.property.test.js`:** `KINDS` gains `"contacts"`.

Every other test file stays unchanged and must pass. The [findings](#findings-from-reading-the-code) explain why each of these stays green:

- `desktop.openFile.test.js`: the message line keeps its class and text, and the Prerequisite_Line uses another class.
- `desktop.quests.test.js` and `chapter1.flow.test.js`: the Chapter 1 flow steps and the save count are unchanged.
- `explorer.test.js`: default progress gives the same statuses.
- Every other `questEngine.*` file: none names a relevance by string, and they only set `chapter1Complete`, so `messages-db` is relevant at the same moments as before and the new entries are never queued.
- `quests.validate.property.test.js`: its generators read `Object.keys(RELEVANCE)` and do not generate `fileOpenedAfterSolve` triggers, so the new names are accepted and no generated definition becomes invalid.
- `questNotifier.test.js`: the module is unchanged.
- Every `atmosphere*` file: the Wallpaper_Scare DOM, timing, and `onToastChange` behavior are unchanged.
- `teamRestore*` and `teamPage*`: v3, v2, and v1 fixtures migrate and keep `chapter1Complete`.
- `progress.corrupt.property.test.js` and `progress.reset.v2.property.test.js`: they compare against `defaultProgress()`.
- `imports.test.js`: `quests.js` still imports nothing, and `progress.js` imports only `quests.js`.

### Manual QA and docs (R14)

- **`README.md`:**
  - a "Chapters 2 and 3" section with the concepts (slicing, list indexing), the unlock order, and the rewards;
  - the Corvin_Message_Toast and its Calm_Mode and typing rules;
  - the Phase 2 line "`messages.db` and `contacts.zip` show 'Not available yet'..." replaced by the new unlock order (R14.2);
  - the file map gains `chapter2.js`, `chapter3.js`, `contacts.js`, and `contacts.css`;
  - the test list gains the new files;
  - the note "Saved progress moved to version 4; version 1, 2 and 3 saves migrate automatically", and the `progress.js` line updated to version 4;
  - a credits line saying Chapters 2 and 3 add no sound or image files (R14.3).
- **`docs/manual-qa.md`:**
  - a new "Chapters 2 and 3" section with every check in R14.4:
    - the Prerequisite_Line for both files;
    - the Chapter 2 lesson, hints, wrong answer, and solve, and the Messages_Window lines;
    - the Corvin_Message_Toast in normal mode, in Calm_Mode (never shows), and while typing (waits, then shows once or is dropped);
    - the Chapter 3 lesson, hints, wrong answer, and solve, and the Contacts_Window cards;
    - each new Quest_Toast and its action;
    - the `contacts-zip` and `private-folder` catch-up after reload, with paste-in v4 saves;
    - reopening unlocked files;
    - migration of a v3 save, and Reset clearing the new fields;
    - keyboard-only use (Tab into each reward window and scroll with the arrow keys) and screen reader use (contact card names, one announcement for the toast);
    - viewport sizes 1280x720 and 1920x1080.
  - updates to existing sections (R14.5):
    - `"version":3` becomes `"version":4` with the new key order;
    - the "Newer version" example `{"version":4}` becomes `{"version":5}`;
    - the `messages-db` checks expect "Read the signature backwards.";
    - the `messages.db` "Not available yet" checks in sections 5 and 8 expect the Prerequisite_Line before Chapter 1 and the Chapter_2_Puzzle after Chapter 1.

### Out of scope

Chapters 4 to 6, the `Private/` folder content, the ending, the countdown, new sound or image files, Idle_Reminders for Chapters 2 and 3, Wallpaper_Scare and Scare_Gate rule changes, team page changes, and saving open windows. If gaps show up in the requirements, they can be revisited before tasks are written.
