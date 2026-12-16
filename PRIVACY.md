# Privacy

Code.Complete has no telemetry, accounts, analytics, project indexing or persistent code history. It operates in trusted workspaces. A manual review sends the full active document text, including comments and unsaved edits, plus the language identifier to the configured server alongside model instructions. The extension adds no path or neighboring file content. Inspect the active buffer for secrets before review.

By default reviews are manual and limited to loopback HTTP(S). A local provider can forward data. Check its configuration. Enabling remote access allows manual reviews over HTTPS under the provider's retention policies. Redirects are refused. Use only authorized providers and documents.

Automatic review is off by default. Enabling it applies across trusted windows. Edits to file-backed documents can send up to 81 lines around an edit (potentially the whole buffer) to the loopback provider without a prompt. Untitled buffers and some common credential filenames such as .env and .pem are skipped automatically. This filename filter cannot detect secrets in ordinary code. Manual reviews bypass the filename filter.

Optional imported signatures are restricted to loopback. When enabled, the extension queries editor language services for up to four direct call signatures. Labels may include identifiers and type names from other files. The extension filters out quoted strings, defaults and path separators and omits documentation. These filters cannot guarantee a label contains no secrets. The context inspector previews signatures for manual review.

OpenAI-compatible keys use VS Code SecretStorage and are scoped to the normalized request URL. Set API Key with empty input removes the current endpoint's key. Setting or clearing a key also removes the legacy shared key. Ollama requests omit credentials. Cancellation stops local processing but cannot retract previously transmitted text.

## Optional features

Memory is disabled by default. Enabling it stores a preference and two counters per language in VS Code workspace state. The extension stores no snippets, file paths, model responses or timestamps in this memory. The selected instruction and, when applicable, a request for stronger evidence accompany reviews, including permitted remote reviews. Counts remain local. Disabling memory stops its use. Reset Workspace Memory deletes all these profiles in the current workspace.

Complete Current Line is separately disabled by default. When enabled and manually invoked, it sends the language and at most the previous 2,000 UTF-16 units across up to 20 lines, including unsaved text, to the loopback provider. It excludes untitled buffers and the same sensitive filename patterns as automatic review. The model may still see secrets in ordinary files. The native inline completion is inserted only when accepted.
