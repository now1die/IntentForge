# Phase 15 security and privacy review

The public and Full C flows remain analysis-only. Verification uses the existing direct-loopback gateway, exact origin policy, owner-private Unix socket, returned source/test identity checks and isolated Linux child. Phase 15 adds a bounded trace and a separately admitted analysis-only program-evidence route. The compiler, research graph, recovery and import flows perform no VM invocation. Evidence distinguishes projections, observations and unknown outcomes.

Trace capture retains the worker's original limits. The added state payload belongs to the requested original program, includes a source digest and excludes supervisor identifiers and system data. Worker serialization omits playback when unused. Source import uses bounded UTF-8 decoding and plain-text rendering. Local draft consent is explicit, history is bounded to a tab, and neither recovery path serializes trusted validation or approval. SVG export uses cloned graph markup, text nodes and computed styles.

Baseline npm audits and the Python environment audit are under `audit/phase15`. The Python audit identified advisories on the installer and pytest, which are development tooling outside the hosted application dependencies. The frontend locks patched Vite, DOMPurify and source-map-js packages with published registry integrity. Vite redirects Monaco’s internal vendored sanitizer import to the same patched version. A production bundle check confirmed DOMPurify 3.4.17; npm audit saw zero findings in the patched lockfile. The frontend uses standard Monaco providers with untrusted hover Markdown.

The deployed configuration and production runtime remain review gates. See the original worker boundary and trust model. [Existing isolation review](phase4_5_security.md)

The archived upstream cases retain license notices for QuixBugs, dateutil, more-itertools, Guava and SymPy. The SymPy runner validates the pinned archive hashes before evaluating the reviewed Sieve excerpt as a test fixture. Distribution licensing for the complete application still requires a maintainer decision, and the repository currently has no standalone root license.

A production-only CycloneDX inventory generated from the frontend lockfile enumerated 13 components. It reported MIT, OFL-1.1, and DOMPurify's MPL-2.0 or Apache-2.0 terms. Regenerate with `npm --prefix frontend sbom --omit=dev --package-lock-only --sbom-format=cyclonedx`. Secure worker packaging includes the VM dependency. Keeping public execution disabled is configured and checked separately.
