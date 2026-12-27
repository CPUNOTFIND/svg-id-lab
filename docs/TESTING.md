# Verification for 0.1.0

Local environment: Linux, Node 24.24.0, Playwright 1.62.1, actual Chrome for Testing headless shell 151.0.7922.34. The final source browser gate returned **9 passed, 0 failed, 0 skipped** (about 25.5 seconds in this environment). The screenshots were captured after each iframe's new document had rendered, using the original synthetic demo only; the capture observed zero nonlocal resource requests.

Covered:

1. Actual shared-document warm-gradient collision; scoped and isolated intended colors; unique scoped IDs.
2. Deterministic local href, xlink:href, quoted URL and ARIA rewriting without changing literal colors.
3. Actual hidden first gradient disappearance, retained scoped color, reorder and duplicated instances.
4. Invalid XML, DTD, duplicate local definitions and missing local targets; no repair on uncertainty.
5. Scripts, event handlers, foreign markup, remote images/styles and CDATA safely handled in previews.
6. Actual file picker and selected SVG / JSON / scoped HTML downloads.
7. Mobile-width and dark mode, with real painted iframe content and keyboard focus; no page horizontal overflow.
8. Complex CSS resource functions (including the future-facing src() syntax), escaped URL syntax, unexpected namespace, XML base, processing instruction and local-file reference negatives.
9. Actual downloaded hostile-input repro opened as standalone HTML: escaped names/CDATA, no runnable markup, no unexpected requests.

The test uses tolerance-based RGB samples from real Chromium screenshots rather than full PNG hashes. All assets are synthetic. One intermediate mobile screenshot captured before the frame reloaded was blank; the capture now waits for the computed iframe theme and the actual image/SVG elements, and the three new screenshots were visually checked. The final browser run and capture both succeeded.

An additional independent reviewer exercised 11 synthetic hostile inputs, opening both standalone HTML and SVG, with no unexpected resource requests. Their conservative src() finding was fixed; their 3-case targeted browser retest and the final 9-case project suite both passed.

The repository contains a Chromium CI workflow; remote CI has not run yet. No production deployment, public GitHub release, Firefox/Safari/WebKit test, physical mobile test, arbitrary host-framework integration test or generic sanitizer certification has been performed. Operating-system and browser differences are not inferred from this one Linux browser.
