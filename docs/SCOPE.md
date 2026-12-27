# Diagnostic and repair contract

A document has a collection of instances, each with an assigned key, name, original text, parsed ID definitions and fragment references. The shared analysis enumerates instances in current order and definitions in XML order. It does not assume that every browser resolves an invalid duplicate ID the same way.

For a reference:

1. No local target: missing. Never assume a similarly named definition in another asset was intended.
2. More than one local target: ambiguous. Refuse automatic rewriting.
3. One local target with multiple collection targets: report duplicate target or other-instance-first, according to document order.
4. One local target and one collection target: local.

Hidden instances remain in analysis and in the shared DOM but do not paint. The display can therefore reproduce the browser-dependent behavior of hidden gradient definitions.

A repairable instance has well-formed supported SVG XML, no unresolved/ambiguous reference, one supported syntax for each ID and each reference, and no unsupported markup. Map its IDs to `vs-<instance-key>-<original-id>`. Use that same mapping for local presentation URL fragments, local href/xlink:href and ARIA IDREF attributes. Repair does not change literal colors, unrelated text, paths, or geometry. Keys remain stable on reorder/hide; repeated sources receive independent keys.

No complex stylesheet processing, host CSS or script rewriting is attempted. There is no guarantee that each referenced element is a semantically correct paint server, mask, clip path, etc.; real browser lanes provide the visual observation. Original source diagnostics and safe preview may differ whenever manual-review issues exist. Reproduction HTML is limited to the inert subset. The fixed lane is unavailable if any loaded instance is not repairable; individual selected SVG export remains available for that individually repairable source.

Local URI scheme, CSS resource and XML namespace checks are conservative. An unsupported case may require manual work even if a general-purpose SVG transformer could handle it.
