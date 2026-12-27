# Security model

This is a local diagnostic workbench for static developer SVGs, not a general-purpose SVG sanitizer or a hardened adversarial rendering service.

- Inputs are parsed as XML after rejecting document types/entities and applying character limits. Only the small, explicit SVG element and attribute subset in `core.js` is retained in a preview. Foreign markup, scripts, event attributes, unrecognized namespaces and unsupported resources are omitted or blocked. Local fragment references are recognized conservatively; CSS escapes, complex resource expressions, external links and uncertain syntax require manual review.
- The app renders user labels and diagnostics as text. Previews are isolated in sandboxed iframes without script or same-origin privileges. The preview documents include a restrictive Content Security Policy, disallowing scripts, network connections, objects, forms, external images and fonts.
- Repro/scoped HTML exports contain no executable app code, include a restrictive CSP, escape names and retain only the limited preview markup. Scoped SVG export is allowed only when no parser issues are present, but does not include a CSP or guarantee compatibility with a later host document. Review all exports before sharing or embedding.
- The app does not fetch or transmit imported files. It stores the theme preference only if localStorage is available. Names, IDs, diagnostics and vector content can be present in explicit downloads. Inspect before sharing.
- Markup size limits and browser process isolation are not a guarantee against pathological rendering cost, browser defects, or unsafe downstream transformations. Prefer trusted developer assets. Avoid browser extensions or altered files that can run their own scripts.
- To report a bug, use a small synthetic vector that reproduces the behavior rather than confidential customer or project assets. Include browser version, the affected lane, observed vs expected pixels, and the relevant issue code. Do not include tokens, private URLs or actual private SVGs.

Security regressions are tested in an actual browser, including script/event/foreign-content removal, DTD rejection, CSS and namespace edge cases, blocking unexpected resource requests, and opening a downloaded repro as a file. Tests cover known cases, not a universal security proof.
