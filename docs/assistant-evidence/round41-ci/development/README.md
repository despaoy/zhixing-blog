# #41: CI follow-up — native disclosure timing and routing

Synthetic notes only; loopback, disposable browser contexts. No remote publication or data sync. This record distinguishes the recorded hosted failure from the local reproductions.

## What failed

[Failed hosted test job](https://github.com/despaoy/zhixing-blog/actions/runs/53300479167/job/165064989131), source 98af39ba3bab67fd7b72991a47a2ddcabe293d59: Node units 87/87, Python browser smoke 6/6, Node browser 375/380. The two viewport cases read **0 instead of 4** repair rows. The empty-profile import read **0 instead of 3**. The parked-edit case timed out waiting for the absent-target row **after Back**. In the public privacy case, it was the **article search result count** that read **1 instead of 0**, not an observed exported private note or confirmed disclosure from the mounted public catalogue.

The focused original six passed locally unmodified on Node Playwright **1.62.1**, headless shell **151.0.7922.34** (revision 1234). That does **not** negate the remote failures. Their logs do not record exact event ordering.

## Distinguish the two timing problems

1. The old test waited for an *attached* paragraph in the disclosure. Its permanent status paragraph was already attached **before** the native toggle event called the first draw. Three assertions could inspect an empty list. The corrected helper waits for the notebook heading and a real visible broken-link row inside the open panel. **All six original scenarios use nonempty fixtures; exact counts, reasons and full stored-record comparisons remain.**
2. The product stored the open flag only in the native `toggle` listener, which ignores events for a visit that is no longer live. A summary activation immediately changes the native `.open` bit; activating a real navigation link before the toggle task runs leaves the visit flag stale. Two added controls activate both controls in one task, wait for the About heading, then do real browser Back. Against unchanged product: opening returns **closed**, and closing returns **open** (0/2). Snapshot the departing notebook's actual disclosure at teardown, before replacing its DOM. Store **only a boolean** in the existing in-memory visit record; never copy the repair job or selected endpoint, URL, history.state or stored notes. This is a demonstrated bug relevant to the parked-edit timeout, not proof of the remote scheduler's precise interleaving.
3. Public/private lists shared `#search`, and a completed hash update does not prove the destination DOM is ready. The test now waits for the actual public catalogue and an identifiable built-in article, fills the public-labeled input, checks the public empty result, **0 篇文章**, and zero cards. On home/archive/about/the public reader it positively identifies each distinct destination heading *before* independently asserting no private controls or sentinel strings. The print/export/network assertions remain. No timeouts extended; no production method mocked for readiness.

## Transient privacy and cancellation

A new case starts an actual repair confirmation, blocks the next article-studio read with a real, separate IndexedDB read-write transaction, then navigates. While the destination readonly transaction has issued but not completed, it checks the loading placeholder, absence of the private controls, and the original confirmation button's `isConnected === false`. The destination mounts after release; Back restores the *list*, not the confirmation. The full original note record is unchanged. This tests the **pending** interval as well as the settled destination.

## Reproduce

Use the workflow's exact JavaScript Playwright (1.62.1) and corresponding Chromium. No runtime dependency was added.

```sh
node --test tests/*.test.cjs
node --test --test-name-pattern='link repair:' tests/app.test.browser.cjs
```

For the all-suite workflow, include the existing pinned pre-transaction distribution via `LEGACY_DIST` and run the unfiltered browser test file, plus the Python suite, as in `.github/workflows`. See the accompanying development run summary for local results. A focused run does not establish a new full hosted CI result, Windows Edge, physical hardware, a screen reader or a real printer.
