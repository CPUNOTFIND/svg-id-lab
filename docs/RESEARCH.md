# Public evidence and project positioning

Developer reports show the same underlying document-ID problem across different frameworks and SVG resources. These are historical or current public issues, not a claim that the latest release of each project is still defective.

| Public issue | Observed need |
| --- | --- |
| [Fluent UI System Icons #936](https://github.com/microsoft/fluentui-system-icons/issues/936) | Hidden duplicate color-icon instances can make other same-ID icons disappear. The built-in original synthetic example reproduces that class of behavior on Chromium. |
| [Docusaurus #8297](https://github.com/meta/docusaurus/issues/8297) | Inline SVGs can conflict when combined on one page. |
| [Nuxt SVG Sprite #247](https://github.com/nuxt-modules/svg-sprite/issues/247) | Combined SVG definitions can yield duplicate resource IDs, including filters. |
| [SVGOMG #91](https://github.com/jakearchibald/svgomg/issues/91) | A request for unique IDs to avoid masking collisions in inline SVG. |

Existing tools deserve credit. [SVGO prefixIds](https://svgo.dev/docs/plugins/prefixIds/) is an established transformation for reducing collisions. [SVGOMG](https://github.com/jakearchibald/svgomg) provides graphical optimization; [Vectorio](https://github.com/berkinduz/vectorio) addresses SVG tooling and conversion. VectorScope Lab is intentionally narrower: it recreates the same inputs in three actual browser rendering contexts, highlights ownership, lets a developer hide/reorder/repeat instances, and exports a small static reproduction. It does not claim to be the first ID checker or prefixer, does not compress SVGs, and is not a general optimizer.

Primary technical references:

- [SVG 2, Linking](https://www.w3.org/TR/SVG2/linking.html): local fragment URLs and targets.
- [HTML Standard, id](https://html.spec.whatwg.org/multipage/dom.html#the-id-attribute): uniqueness within a tree.
- [SVGO prefixIds](https://svgo.dev/docs/plugins/prefixIds/): established deterministic transformation.
- [React useId](https://react.dev/reference/react/useId): instance-associated IDs and stable framework usage.
- [Playwright 1.62.1 release](https://github.com/microsoft/playwright/releases/tag/v1.62.1): browser test dependency, not included in runtime.

No code, icon artwork, issue snippets, or proprietary SVG asset was copied from these projects. The original MIT app implementation uses browser-native APIs. Third-party development dependencies remain under their own licenses as recorded in the lockfile.
