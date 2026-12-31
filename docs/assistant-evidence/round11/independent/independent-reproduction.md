# Independent native-browser checks: private notes with no Web Locks

Source under test: baseline `c7450c218a75c7329e360b1a9c4ab93cc6d4d0b7`; candidate `dist/app.js` SHA-256 `eb6d8ac4412d6e84f5c1cf8631b85fa0d5f7f8c4542b25ebef85d1e4e8cff6bb`. Chromium 151.0.7922.34 headless shell; Playwright 1.62.1; temporary synthetic browser profiles. Not production traffic or an estimate of user incidence.

From a checkout with Playwright installed, provide the baseline and candidate static directories (including their `index.html`). Use Playwright’s installed Chromium, or set `CHROMIUM_PATH` to a compatible executable.
```sh
node /path/to/review-races.cjs /path/to/baseline/dist all before
node /path/to/review-races.cjs /path/to/candidate/dist all after
node /path/to/review-recovery.cjs /path/to/candidate/dist
node /path/to/review-file-offline.cjs /path/to/candidate/dist
```

**Ordinary aligned UI actions:** two same-profile tabs on a non-secure HTTP test origin, with static assets served solely from local fixture files through Playwright routing. Native Chromium reports `isSecureContext=false`, no Web Locks, and real shared localStorage. The race driver synchronizes when actions start, not reads or writes. Submissions use the actual form’s requestSubmit path, browser timers and (where the app requires confirmation) native dialogs. The synchronized actions are synthetic. A fresh observer page checks the surviving storage; neither writer is taken as the final oracle. Baseline 10 runs per scenario; candidate 4. Both tabs accept any no-lock warning in these stress trials, deliberately violating the candidate’s single-writer instruction.

**Separately controlled schedule:** the harness wraps Storage.getItem, retaining the actual value; both pages wait at a local test barrier after their relevant final read but before setItem. No synthetic note value is returned. These three separate controlled probes (one per scenario per revision) illustrate an allowed read/read/write/write interleaving, not naturally observed frequency. To run only controlled schedules, replace `all` with `c`; ordinary only uses `n`.

**Results:** in these synchronized ordinary trials all 30 baseline trials and all 12 candidate trials lost one of the two competing changes. Fresh observers saw only one of two independently created notes, only one same-note revision, or either a restore or a concurrent existing-note edit. For the latter, the existing 2-note array occupied 1,500,278 UTF-16 code units; the 100-note import was 1,515,071 UTF-8 bytes. Of ten baseline restores five kept all hundred + old edit, five kept zero + new edit; candidate two of each. The controlled runs also reproduced loss in each scenario. Candidate retained selectable exact input in both tabs for all 15 candidate runs and labelled save/import outcomes conditional. No claim of atomicity or durable multi-writer protection: the serial-use workflow, honest warnings and source rescue are what changed.

**Separate acceptance:** pre-write warnings and confirmation/cancellation on all three mutation routes, byte-identical prior storage on cancellation, text selection/TXT recovery, new-tab read/portable JSON and malformed raw recovery, stable ID on repeated edits, new hash, and the native Web Locks route. The file:// check blocks HTTP(S), runs Playwright offline, hides Web Locks to exercise fallback, waits for completed submission, reloads and exports from the same synthetic profile; it is not a cross-browser file-origin guarantee.

The baseline console capture was taken with the slightly shorter baseline observer (no candidate UI fields); the portable race driver additionally reports copyability/status fields and uses the same fixture, scheduling and storage oracle. Ordinary counts can differ with machine, scheduler or browser.
