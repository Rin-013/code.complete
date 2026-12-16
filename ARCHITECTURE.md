# Architecture
Editor command/event -> bounded context snapshot -> provider -> strict response validation -> diagnostics -> explicit user code action.
 
Manual review sends numbered lines from the active buffer and its language. Automatic review takes up to 40 lines on each side of the first change in the most recent event. The source budget is 20,000 UTF-16 units. Validation uses window-relative indices and maps validated lines back to document coordinates. The extension rejects oversized inputs rather than silently truncating. No file path is sent. A request is cancelled on superseding review or document change; results are tied to document version. Model output identifies a zero-based line and exact original line, with replacement and explanation. Replacement is limited to one line. No execution or semantic correctness guarantee.

## Review lifecycle

Only one review runs at a time. An explicit review supersedes previous work. Edits and closes invalidate only that document. Switching editors cancels automatic work. Optional automatic reviews cover file-backed buffers on loopback only, with a debounce and five-second minimum spacing. Manual reviews include untitled documents. The context inspector describes the payload without contacting the provider.

Responses have a 60-second deadline, a 512,000-byte envelope limit and a 100,000-character content limit. Validation considers the first 30 entries and keeps one nonempty correction per matching line. Commands refer to an in-memory snapshot ID and line number. Approval rechecks editor, document version, original line and snapshot identity immediately before editing.

## Import context

For opt-in loopback review, find up to four simple directly imported calls in the input. Query VS Code signature help at each call with a shared 1.5 second deadline. Include only filtered labels up to 240 characters each with an optional local alias. Do not read imported files, module paths or documentation through the extension. A missing language service yields source-only review. Ollama uses a structured output schema. Both providers go through the same validator.

## Feedback, views and completion

The native Explorer tree and Quick Fixes share the same active document snapshot. Dismissing a finding removes its diagnostic and invalidates outstanding previews. Language preferences are fixed options in workspace state. Only a successful edit or explicit dismissal changes counts. The review prompt requests stronger evidence when dismissals exceed acceptances with at least three dismissals.

An on-demand completion uses a separate 15-second controller. Changes in editor, selection, content or settings invalidate the request. An inline provider serves a single validated text suffix at the original document version and cursor. No model output becomes a command or snippet.

## Next modules
- Context: expand direct call coverage and measure the benefit of signatures.
- Providers: independent adapter contract, explicit model selection; local Ollama and OpenAI-compatible first. Subscription integration only through supported provider APIs.
- Analysis: static diagnostic integration, calibrated confidence; no agent/tool calls.
- Security: workspace trust, explicit remote consent, SecretStorage, request cancellation, no redirect following, no logging source or secrets. Treat imported text as untrusted.
