# #37 independent print review
Owner baseline: `ec9bdbcd84fc1ef6d6675d6a6f2c9a8a514c07f2` (tree `2252c5a184ca4138aa4d72e78a05a3160f55203b`).
Product: `362fe6432b3e1904eda8dd90d7dabf1edca675b4`. The final run used a clean archive of `0813f43161ebd17d55495814124c3db9643d8c4e` (tree `91134d3afacaa5eb38afb7e14f773d9ef7eb8338`, dist tree `7bf0429b1467e129cb6eebf807de39b403b31973`).

## What was actually printed
Only fabricated local drafts, notebook, history and one built-in public sample. Single browser, loopback-only. At 320 and 1280 CSS px, used the real app print control via Enter, intercepted only `window.print` to call the actual Chromium Page.printToPDF path (Playwright page.pdf). Captured on the original document, not an HTML reimplementation or screenshot. The browser issued real beforeprint/afterprint. This is an actual Chromium A4 PDF, not testing a desktop print dialog. Missing remote image was never requested.

- Baseline real PDF: public sample 2 pages with navigation and site-wide footer; unpublished preview 3 pages with background form/toolbar, missing the code, formula, tables, image alt and ending. Neither had a print button.
- Final: draft 8 nonempty A4 pages, public sample 1, at both viewport widths; all same-kind page rasters match between widths. Paragraph spans pp. 1–3; code pp. 3–5; 13-column table pp. 5–7; 52-row table pp. 7–8 with repeated header. Both PDF text engines separately found 453 expected strings exactly once (incl. the full long unbroken code, entire wide TeX, every cell's column association, 94 code line pairs, start and end). Short equation remains typeset. Wide equation is labeled TeX; wide table uses labeled values, avoiding clipping. Per-page raster, text geometry and overlap checks and contact sheets recorded in final-pdf-audit.json. No form, embedded files or clickable links in this specific fixture.
- Checked draft visibly labeled unpublished before sharing. Excluded known private, same-title twin, previous saved and history sentinels and site controls. Three distinct negative routes (private article, closed preview/editor, version viewer) actually printed only the explanatory guard. No network requests after setup or observed localStorage/IndexedDB writes across printing and continuing.
- Both widths: input selection [163,178] backward and editor scrollTop 141 intact; preview at 257 and public reading position 180 preserved across actual print lifecycles; no-output cancel modeled separately by emitting beforeprint/afterprint; manuscript still editable. Actual Markdown download still exactly 20,698 UTF-8 bytes, SHA-256 `0945c4f55660f60cc1d53da293fea4c6e02e8297720c70c8cc37a82ed85f62a1`.
- Found and re-tested two original candidate defects: a MathML header in a seven-column table duplicated its TeX, and an empty 75-column table squashed the text. The corrected 3-page wide-table.pdf prints its single typeset header once and all 75 named columns legibly. The print action also warns that browser-provided headers can disclose the current URL; confirmed in an actual browser-header-enabled capture with a synthetic local draft route. The principal reviewed PDFs have automatic headers/footers off. Reviewer PDF hashes/geometry and selected raster contact sheets are retained here rather than duplicate PDF binaries.
- Independent negative controls: five separately altered output defects (private history text, clipped code, last term removed, unwanted page shrink/offset, trailing empty page) are rejected. The printable paragraph's real font size/left inset and per-page raster guard help detect layout-only regressions.
- No Windows/Edge system dialog, actual OS cancellation, physical printer, device, assistive technology or production deployment was exercised. The code/DOM privacy guard cannot remove browser-supplied headers when the user enables them.

## Reproduction
From a separately checked-out repository at the SHA above, install Playwright in an external test workspace and make it resolvable via NODE_PATH. Set CHROME to the Chromium executable if Playwright's default is unavailable. From this directory:

    node review.cjs /path/to/checked-out-repo final /tmp/print37-final
    python inspect_pdf.py final /tmp/print37-final
    mkdir -p /tmp/print37-edge
    node edges.cjs /path/to/checked-out-repo /tmp/print37-edge
    python edge_audit.py /tmp/print37-edge

Chromium 151.0.7922.34, Poppler pdfinfo/pdftotext/pdftoppm, PyMuPDF/Pillow/NumPy. For each of privacy/code/formula/margin/blank substitute mutate-NAME for final in review.cjs and inspect_pdf.py; the latter must fail. File hashes include creation dates; PDF page raster comparisons do not rely on byte-identical timestamps. Original baseline can be run with `baseline` mode but is expected to fail the final quality criteria.
