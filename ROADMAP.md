# Roadmap
## 0.1 — first vertical slice
- [x] Install dependencies and compile on Node 22.
- [x] Run unit tests locally.
- [ ] Verify hosted CI.
- [x] Run Extension Development Host smoke test with a loopback fixture.
- [x] Package a local VSIX.
- [x] Verify a real local Python diagnostic, cancellation and application with simulated dialog responses.
- [ ] Check the native confirmation dialog manually.
- [x] Confirm stale results disappear, rejected responses cannot edit code, and remote endpoints are blocked by default.
## 0.2 — context and reliability
- [x] Resolve direct imported call signatures through language services and preview them for local reviews.
- [x] Limit automatic review to a window of up to 81 lines and test document positions.
- [x] Measure validation failures, false positives and latency with ten local development examples.
- [ ] Evaluate on a larger independent corpus before claiming general accuracy.
## 0.3 — personalization
Opt-in local style and feedback memory; inspect/reset; language-specific preferences.
## 0.4 — polish
Sidebar, optional single-line completion, learning explanations, accessibility.
## 1.0 — release
Cross-platform smoke tests, security review, provider documentation, name clearance and VSIX packaging. No enterprise features until core is polished.
