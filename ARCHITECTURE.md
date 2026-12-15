# Architecture
Editor command/event -> bounded context snapshot -> provider -> strict response validation -> diagnostics -> explicit user code action.
 
The current prototype sends only the active file text and language, capped at 20,000 UTF-16 code units. It rejects oversized files rather than silently truncating. No file path is sent. A request is cancelled on superseding review or document change; results are tied to document version. Model output identifies a zero-based line and exact original line, with replacement and explanation. Replacement is limited to one line. No execution or semantic correctness guarantee.

## Next modules
- Context: use language services for direct imported symbols; retrieve signatures/types/docs only as needed, no recursive indexing. Exclude secrets and expose a context inspector.
- Providers: independent adapter contract, explicit model selection; local Ollama and OpenAI-compatible first. Subscription integration only through supported provider APIs.
- Analysis: structured suggestions, deduplication, static diagnostic integration, calibrated confidence; no agent/tool calls.
- Memory: opt-in local structured preferences per language, accepted/rejected feedback, inspect/reset; no raw code retention by default. Correctness outranks style. No embeddings required.
- UI: native diagnostics/quick fixes, then sidebar and opt-in single-line completion. Automatic reviews must debounce, cancel, and honor budgets.
- Security: workspace trust, explicit remote consent, SecretStorage, request cancellation, no redirect following, no logging source or secrets. Treat imported text as untrusted.
