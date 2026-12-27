# VectorScope Lab

[**Try the live demo →**](https://cpunotfind.github.io/svg-id-lab/) · [Download offline release](https://github.com/CPUNOTFIND/svg-id-lab/releases/tag/v0.1.0)

Try the built-in example, hide Sunset, then compare the Shared DOM and Scoped lanes.

**An SVG that looks right alone can break when it is rendered next to another icon. See why, in actual browser pixels.**

VectorScope Lab is a small, offline visual debugger for ID and fragment-reference collisions in inline SVG. It places the same static SVG assets in three separate lanes:

- **Isolated** — each SVG renders as an individual image.
- **Shared DOM** — the original IDs coexist in one HTML document, just as they can in an icon library or component list.
- **Scoped** — each loaded instance receives a deterministic prefix; corresponding local references are updated together.

Duplicate, hide, and reorder instances. The reference map shows the local definition count and the first matching definition in shared document order. Export a minimal static reproduction or, when the input is unambiguous and within the supported subset, a scoped result.

![Actual Chromium demo: teal assets become orange in the shared document and retain their colors with scoped IDs](docs/demo.png)

No account, no server-side upload, no analytics, no runtime dependencies. The application runs in your browser.

## Try it

1. Download the source and extract it into a directory.
2. Open **index.html** in a modern browser. The built-in original synthetic demo loads automatically.
3. Observe the teal icons rendered using the first orange instance's gradient in the Shared DOM lane.
4. Click **Hide** on Sunset. Its gradient definition remains in the shared document but may no longer paint; the other icons keep their colors in the Scoped lane.
5. Drag in your own static SVGs or paste markup. Inspect reference ownership, then export a reproduction or a scoped asset.

No build or package install is needed to use the app. If your browser restricts local-file scripts, run a loopback-only static server from this directory:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`. The Python server serves these local files only; the app does not post your imported data to it.

### A real hidden-instance bug

On the tested Chromium version, hiding the first duplicate-gradient owner removes the paint from the later inline instances. The independently rendered and scoped versions remain colored.

![Actual Chromium screenshot of hidden first instance: shared teal gradient disappears, scoped stays teal](docs/hidden-instance.png)

The demo images are original simple vector shapes, not copied from any issue or icon library. [Mobile dark-mode screenshot](docs/mobile-dark.png).

## What the report tells you

| Finding | Interpretation |
| --- | --- |
| Local reference | One definition in this asset and one in the analyzed collection. |
| Duplicate target | Multiple definitions exist across the collection, and the first comes from this instance. |
| Other instance first | Another instance provides the first matching definition in shared document order. |
| Ambiguous in source | Multiple definitions appear inside the same asset. |
| Missing in source | The reference has no definition inside its own asset. |

The first matching ID is an **ownership/risk diagnostic**, not an oracle for every browser's paint-server behavior. Duplicate IDs are invalid document structure; browser, rendering context, and resource type matter. The visual lanes let you inspect the actual result rather than relying on the diagnostic alone.

The parser tracks static local `url(#id)` presentation values (including quoted forms), fragment `href` / `xlink:href`, and common ARIA IDREF lists. It recognizes a conservative subset of inline CSS declarations. It does not infer an intended target when IDs are ambiguous or references are missing.

## Export options

- **Repro HTML:** self-contained scriptless static HTML with the supported SVG subset in one DOM. Hidden entries remain present. Unsupported active markup is omitted, and the report records issues. This is not a byte-for-byte copy of your input.
- **Scoped HTML:** same test arrangement, but IDs and supported references are renamed per instance. The collection must be repairable before exporting.
- **Selected SVG:** XML-serialized scoped version of the selected repairable instance, with its supported local references updated.
- **JSON report:** original names, IDs, local definition counts, risk rows, and any manual-review issues. Review this output before sharing.

Example prefix: `paint` -> `vs-i2-paint`, with `url(#paint)` -> `url(#vs-i2-paint)`. Moving an instance does not change its assigned key.

A prefix from this tool is specific to a particular instance in the current collection. Mounting one exported SVG twice or combining two separate exported collections can still repeat IDs. For reusable UI components, assign stable unique IDs at render time using your framework's supported mechanism (for example, [React useId](https://react.dev/reference/react/useId)), and keep all matching references consistent. Use [SVGO prefixIds](https://svgo.dev/docs/plugins/prefixIds/) for suitable build-time transforms. VectorScope Lab is a debugger, not a replacement for either.

## Safety and limitations

- Imported files and pasted sources are processed in memory. Only the theme preference is optionally stored on this origin; there is no upload or telemetry code. Exported files intentionally contain names, IDs, references and, for HTML/SVG, supported vector content. Do not publish confidential assets or reports.
- The three preview documents use sandboxed iframes without script permissions and a restrictive CSP, plus a static SVG allowlist. Reproduction HTML includes a restrictive CSP and no executable script. Automatic SVG rewriting is blocked on unsupported markup or unresolved/ambiguous references.
- Scripts, events, foreign content, external links/resources, DTD/entity declarations, processing instructions, style blocks, CSS escapes/complex resource functions, animation and unsupported attributes are rejected or omitted from previews. Diagnostics may describe the original source while the limited preview omits some content. The safe subset is deliberately smaller than SVG.
- CSS selectors, global stylesheets, CSS variables, animation timing references, URL bases, non-local references, unsupported identifiers, font loading, external raster content, target-type/rendering validation, and arbitrary SVG semantics are **not** automatically repaired. Do not use the output as a universal SVG sanitizer or claim that every repaired asset preserves all rendering in every host.
- Input limits per asset: 250,000 characters, 1,800 elements, 1,200 IDs, 5,000 recognized references. Maximum 12 instances. These limits are not a full guarantee against expensive vector rendering (complex filters, path geometry, or recursive resource graphs). Use trusted developer assets, not adversarial stress files.
- Tested using actual Google Chrome for Testing 151.0.7922.34 (headless Linux), Playwright 1.62.1. File opening, colors, hidden definitions, reordering, scope rewriting, export/import, portrait/mobile layout and synthetic hostile-markup tests passed. Safari/WebKit, Firefox, physical mobile devices and arbitrary component frameworks have not been tested for this release; browser differences are intentional limitations.

More: [security model](SECURITY.md), [diagnostic scope](docs/SCOPE.md), [public developer signals and alternatives](docs/RESEARCH.md).

## Development

Node.js 20+ is needed **only** for the browser tests. The dev-only package is locked; install and use an actual browser:

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

On Linux, install required Playwright system libraries if they are missing (`npx playwright install --with-deps chromium`). Set `VECTORSCOPE_CHROMIUM` to an absolute, compatible Chromium/headless-shell executable path to use an installed browser rather than downloading another one. The test uses real pixels and tolerant RGB sampling, not whole-image hashes.

```sh
npm run serve
node tests/capture-demo.cjs
```

The capture script only loads the built-in example. CI runs a real Chromium browser test on Ubuntu; release claims must follow actual test results. No dependency or browser executable is bundled in the source archive.

## License

MIT. See [LICENSE](LICENSE). The browser-only runtime implementation and original example vectors are independent, and the Playwright dependency is development-only under its own Apache-2.0 license.
