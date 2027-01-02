# #39 independent review: wallpaper readiness and reader request attribution

Old input `f5299d6f75ddb6156e4dfa4a2d3dcccd110febc2` (owner tree `4a08fc2a4761578976ccbc10ef5d0f631b50262d`); reviewed input `32ba8da4d72f1b20295613e0bd2ef05ca5bea91c` (tree `7deb1225e783c021ed7f95936b6592fba6e04ac6`). Independent execution and acceptance assertions against untouched archive exports, development-only Playwright 1.62.1, Chromium headless shell 151.0.7922.34, Linux, Node 24.24.0. No product change, real private content, system profile, remote push or Windows/Edge execution here.

Independent decision checks matched all **31 baseline** and **38 final** scenario expectations (includes intentional rejection cases). Two final registered pixel-unit tests also passed.

## Paint: what was measured vs. modeled

- The actual saved night wallpaper was painted in the real article reader, compared to a separate blank page painting the shipped night bytes with the same CSS/geometry. With no fault, both 320 and 1280 CSS-pixel widths matched all 512 probe pixels on this machine. Linux reference RGBA at relative (3,79) was 33/34/62/255 at 320 and 44/40/71/255 at 1280, **not** the owner’s measured 320 Edge values.
- A real-browser perturbation (overlay-mode): one 1×1 opaque CSS element raised only red by one level at that coordinate. Next, a second physical 1×1 element raised red at (2,78). Actual screenshots, independently decoded, measured exactly one and two units respectively at both widths. Old rejected both; new accepted only the single unit at both widths. These intentionally produced Linux changes are not a reproduction of what caused the native Windows quantization.
- A separate deterministic PNG transport model used the actual Linux captures and replayed the **exact** supplied 320 red pair 32→33 with unchanged 34/63/255 at (3,79). At 1280 only the position and one red level were reported by the owner; that case reuses the narrow sample’s pair to test the reported pattern, not an inferred wide RGB value. The oracle now accepts alternate lossless PNG encodings of identical pixels and this one-unit model. Two separate one-unit pixels, 32 such pixels, three red levels at one pixel, or an alpha change all fail. Short-circuited deterministic negatives require two mismatching actual samples; wrong-bytes negatives run the full five-second bound.
- Actual wrong asset, same URL/status/theme: the synthetic local server served the shipped manga WebP for the night URL to the real app. All 512 sampled pixels differed at each width; old **and** new rejected the entire bounded window. Gated original-controls checks separately held the CSS consumer after a real detached decode, required a mismatch, and then succeeded only after releasing the response.
- A real delayed native restore after the reader was already visible (no user action), and same-path fetches added while restore was pending or after settlement, all satisfied their original positive/negative controls. Three independent same-path `new Image()` GETs (site type **image**, no query) on entering while pending, entering when ready or restoring appearance when ready were rejected, not inferred from an HTTP request count. A CORS image consumer in fresh synthetic profiles prevents in-memory coalescing from eliminating the intended negative control; the production app was not edited.

## 320 light: first complete sequence, then fault attribution

- The identical registered long typography journey ran eight times **consecutively** per input using fresh isolated contexts in one browser. The original Windows intermittent extra request did **not** reproduce in these 16 normal Linux runs. Each clean Linux context had exactly 24 HTTP request starts; none started at or after the first reader-control input in this measurement. The count is not assumed to equal Edge's count. No inferred cause or claim that native Edge is fixed.
- Injecting an actual `GET /wallpapers/sakura.webp` at the real opening of typography, once with a new Image and once with fetch, failed on both revisions. The old failure only printed differing totals. The new trace identifies the single post-cursor request (method, resource type, path, phase) plus starts and timing. In the clean runs wallpaper requests are startup evidence, not a reason to exempt matching URLs later.
- A separate same-path fetch just **after verified ready, while initially reading the stores, before touching any control**, was previously missed because a second cursor was taken after the snapshots. The old test passed with a real logged extra GET; now it fails and labels it `initial snapshots`. This deliberately created ordering is *not* a diagnosis of the owner's 26 vs. 25.
- All extra-control rows marked `fail` or `rejected` are intentional failures of the test under a declared perturbation. `check-evidence.cjs` checks exact expectations, fields, phase, timestamps supported by the report and source categories; it does not accept “failed for any reason”. Event receipt timestamps in the independent log are host elapsed ms within each process. In the app’s `request trace`, renderer/CDP start times are relative to its own first mark; neither clock alone proves causality.

## Reproduction

Set `CHROMIUM_PATH` to an installed compatible executable; use an external dev dependency directory carrying `playwright@1.62.1` (or set NODE_PATH). Run from this evidence directory. Inputs are exports of each SHA's untouched `tests/` and `dist/`.

    node independent-review.cjs /path/to/old paint
    node independent-review.cjs /path/to/old overlay
    node independent-review.cjs /path/to/old type 8
    node independent-review.cjs /path/to/old snapshot
    node independent-review.cjs /path/to/new paint
    node independent-review.cjs /path/to/new overlay
    READING_TYPE_TRACE=1 node independent-review.cjs /path/to/new type 8
    node independent-review.cjs /path/to/new snapshot
    node independent-review.cjs /path/to/new controls
    node independent-review.cjs /path/to/new image-controls
    node check-evidence.cjs

Freeze hashes and machine-readable per-run results are included. The two registered pixel-unit tests were also run directly. Prior CI totals and owner Windows results are separate; neither is reported as native validation of this candidate.
