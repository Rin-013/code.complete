# Architecture
Editor command/event -> bounded context snapshot -> provider -> strict response validation -> diagnostics -> explicit user code action.
 
Manual review sends numbered lines from the active buffer and its language. Automatic review takes up to 40 lines on each side of the first change in the most recent event. The source budget is 20,000 UTF-16 units. Validation uses window-relative indices and maps validated lines back to document coordinates. The extension rejects oversized inputs rather than silently truncating. No file path is sent. A request is cancelled on superseding review or document change; results are tied to document version. Model output identifies a zero-based line and exact original line, with replacement and explanation. Replacement is limited to one line. No execution or semantic correctness guarantee.

## Review lifecycle

Only one request runs at a time. An explicit review supersedes previous work. Edits and closes invalidate only that document. Switching editors cancels automatic work. Optional automatic reviews cover file-backed buffers on loopback only, with a debounce and five-second minimum spacing. Manual reviews include untitled documents. The context inspector describes the payload without contacting the provider.

Responses have a 60-second deadline, a 512,000-byte envelope limit and a 100,000-character content limit. Validation considers the first 30 entries and keeps one nonempty correction per matching line. Commands refer to an in-memory snapshot ID and line number. Approval rechecks editor, document version, original line and snapshot identity immediately before editing.

## Import context

For opt-in loopback review, find up to four simple directly imported calls in the input. Query VS Code signature help at each call with a shared 1.5 second deadline. Include only filtered labels up to 240 characters each with an optional local alias. Do not read imported files, module paths or documentation through the extension. A missing language service yields source-only review. Ollama uses a structured output schema. Both providers go through the same validator.

## Next modules
- Context: expand direct call coverage and measure the benefit of signatures.
- Providers: independent adapter contract, explicit model selection; local Ollama and OpenAI-compatible first. Subscription integration only through supported provider APIs.
- Analysis: static diagnostic integration, calibrated confidence; no agent/tool calls.
- Memory: opt-in local structured preferences per language, accepted/rejected feedback, inspect/reset; no raw code retention by default. Correctness outranks style. No embeddings required.
- UI: native diagnostics/quick fixes, then sidebar and opt-in single-line completion. Automatic reviews must debounce, cancel, and honor budgets.
- Security: workspace trust, explicit remote consent, SecretStorage, request cancellation, no redirect following, no logging source or secrets. Treat imported text as untrusted.
