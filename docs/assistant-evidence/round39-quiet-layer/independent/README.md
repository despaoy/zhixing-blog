# Independent review: quiet appearance and the fixed wallpaper oracle

**Scope.** Owner snapshot `857fd345d26e717de68cb3a38ceacec8068e8ac7`. Product changes reviewed against that snapshot, not against the old printed test report. No deployed site, user's local wallpaper/document, Windows process, or real Edge device was accessed. All browser experiments use a throwaway local Chromium profile, shipped public sample articles/wallpapers, and a loopback server. The upload scenario generates a tiny PNG in memory.

## Real quiet-mode transition

The old `note-render.css` rule replaced **the whole two-layer background**, including an image URL originating in another sheet. The candidate instead paints an opaque, screen-only, fixed pseudo-element (`z-index:-1; pointer-events:none`) without replacing the body's image layer. There is no change to wallpaper selection, decoding, cache lifetime, or restoration logic. A custom property that merely changes the gradient color would still force recomputation of the URL-bearing declaration in this design; avoiding that recomputation entirely is easier to verify.

`interaction.cjs` records browser request starts, CDP source, and requests actually received by the HTTP server. Uses `Cache-Control:no-store`, CDP cache disabled, and a synthetic anonymous detached image decode separate from the CSS no-CORS fetch. The baseline had two distinct genuine target fetches with referers `/` and `/manga.css`. On Linux the old rule **did replace the background**, but the authentic Windows extra `/note-render.css` GET did **not** recur, including a memory pressure calibration. The Windows report is therefore the original reproduction, not an independently reproduced Linux network defect.

For **320/1280 × dark/light**, the candidate has:
- identical computed body image across quiet and restore; no new starts for Enter/Space, theme flip while quiet, or leaving the reader;
- the expected opaque quiet color at all 512 fixed gutter pixels; exact restoration to the independently recorded **prior state of the same page** (reversibility only, not a positive oracle for the *correct* saved image);
- a pointer-hit-testable, focused keyboard control, unchanged saved wall/preferences after the toggles and after route teardown, and an intentionally injected same-path no-store fetch rejected by the original traffic guard;
- entering before detached decode releases keeps the desk opaque even after the CSS fetch starts and completes. Exiting then exposes the wallpaper without a third GET. The one CSS fetch after releasing the gate came from `manga.css`, not from entering/exiting quiet mode.

The first navigation budget (9 s) timed out before any control in three candidate scenarios. These are retained in `candidate-native.log`; the pre-control navigation was retried using initial document commit and the normal 30 s Playwright budget. No screenshot tolerance or verifier predicate changed for retry.

## Independent pixel investigation

The owner reported **at least** two one-level channel differences, not necessarily exactly two: the original comparator stops at its second departure. In the night report only, the full viewport crop equaled the clipped capture independently on both pages. This rules out clip-only drift on that occurrence. It does **not** establish that two independently painted pages had the same pixels. The sakura report had no viewport diagnostic. Equal response bytes prove delivery, not identical decoding, filtering or compositing. All three shipped wallpapers are 1672×941; at 320×760 a fixed centered cover fits height, implying an approximately 1350.393 px-wide image, with nominal horizontal offset −515.197 px. This is a possible sampling boundary, not a demonstrated Windows cause.

`raster.cjs` builds *separate* server+context reference and reader pages; reference independently sets the known saved wall only after a real detached decode; the real reader runs the shipped controller. It compares CSS and document consumers with the packaged digest, holds/restores the actual CSS response, captures both fixed clip and viewport crop, records frame geometry/CDP layers, then independently hides the gradient or image **for diagnostics only**. Even a perfect diagnostic component never overrides failure of the original fixed primary pair. Gutter reversibility checks in the interactions above never serve as the independent known-image oracle.

`oracle-audit.cjs` cross-checked the old/new strict comparator and the new whole-frame diagnostic counts against an independent implementation across 5,123 cases. All 1,537 exact/one-step positives and 3,586 negatives agreed, including both Windows coordinate pairs. No weakening of the 4×128, opaque, at-most-one-RGB-channel-by-one rule.

## Reproduction

Set `CHROMIUM_PATH` to the Chrome for Testing 151.0.7922.34 headless shell and make Playwright 1.62.1 available. Set `BASE` and `CANDIDATE` to the two source checkouts. Run:
```sh
node interaction.cjs "$BASE" baseline ordinary:320:dark ordinary:320:light:pressure
node interaction.cjs "$CANDIDATE" candidate ordinary:320:dark ordinary:320:light:pressure ordinary:1280:dark ordinary:1280:light pending:320:dark upload:320:light
node raster.cjs "$CANDIDATE"
node oracle-audit.cjs "$BASE" "$CANDIDATE"
```

**Native acceptance still needed.** Run the original Edge 159 58-case group and repeated 11-case checks with the exact candidate. Distinguish a genuine post-cursor start from a pixel failure *before* cursor/injection. For a pre-cursor failure retain the initial independent clip/crop digests, full-frame changed-channel counts/bounds, valid response bodies' digests, and separately named wall-only, tint-only and recomposed probes. A replay of the native report is not an independent native verification.

### Recorded independent raster results

For each wallpaper the document and CSS requests completed with the shipped digest, and withholding the CSS response failed the 4×128 check despite the successful detached decode. Night: 325,454 bytes, SHA-256 beginning `fc2fceea`; sakura: 457,882 bytes, `2e45c447`. With the actual reference and reader painted in separate contexts, changed pixels were **0/512** for the untouched frame, both clip-vs-viewport crops, the image-only comparison, and the tint-over-base-only comparison. Both coordinate-pair mutations then failed on both bitmaps. CDP provided no usable layer inventory in this headless shell; the zero differences **cannot** establish a hardware/GPU cause in Edge. See `raster.log` for digests, geometry, full profiles, and raw verdicts. This short public article is a second independent fixture, not an exact reconstruction of the taller Windows synthetic article.

The substantive CSS under test (SHA-256 `0d8e69d3428048b3bc5f910d655d4921d964faa0d0d8b840916b9be443dc8454`) and its final comment-only wording (`8307d1ab29d7a3080108f59c0fe86eb62dce7c4d771e60ae1f2c29301434381c`) have identical bytes after removing CSS comments (SHA-256 `90d27cf54f2646650d314af2a013efe98cbb498886bda2dd521d6354f62ff155`).

**Real synthetic upload result:** using the shipped wallpaper settings dialog and file input, upload/save/select a generated 12×16 PNG and check the live wallpaper becomes a blob URL. At 320 light the quiet gutter was exactly opaque, the original blob-backed frame restored byte for byte, and toggle/theme/route produced 0 new requests. No uploaded bytes were sent to the loopback server. The deliberate final same-path built-in fetch was rejected. See `blob-final.log`.

The source of the primary comparator itself is byte-identical across baseline and candidate (`Function#toString` SHA-256: `af65321a226b092c325350f8cd8d401dce415d6e01eb85b0cdb6defd2d2e09d2`), as is the entire `tests/static-traffic.cjs` file. Rejecting the same-path injected fetch is meaningful even when two genuine initial requests to that wallpaper have already been seen.
