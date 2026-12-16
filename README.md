# Code.Complete

**Write code. Not prompts.**

Code.Complete is a VS Code proofreader. It flags potential bugs in Problems, explains each finding and offers a one-line Quick Fix. You review the change before it touches your file.

## Try the prototype

1. In VS Code 1.95 or later, run **Extensions: Install from VSIX…** and select the package. For development, follow the build steps below.
2. Start a trusted Ollama server that supports structured JSON output. For the tested configuration, run `ollama pull qwen2.5-coder:3b` and use `qwen2.5-coder:3b` as the model. In User Settings, set **Code Complete › Model** to the exact name from `ollama list`. The default endpoint is `http://127.0.0.1:11434`.
3. Open a trusted window and try an untitled Python document with this example.

   ```python
   def is_even(n):
       return n % 2 == 1
   ```

4. Run **Code.Complete: Inspect Review Context** to check what will be sent. Click **Code.Complete: Review** in the status bar or run **Code.Complete: Review Active File**.
5. If the model flags the comparison, open the Quick Fix on that line and choose **Preview correction**. Check that it suggests comparing with zero, then choose **Apply** or dismiss the dialog. Applying one fix clears the other findings for that version.

The status bar shows progress and results. Click while waiting or reviewing to cancel. **Code.Complete: Clear Suggestions** removes findings for the active document. If an automatic review fails, run a manual review for the error message.

## Options

- **Automatic review** is off by default. Enable `codeComplete.autoReview` for file-backed documents on a loopback provider. This application setting affects all trusted windows. After edits, the extension waits `codeComplete.delayMs` (default 1,500 ms) and spaces automatic requests at least five seconds apart. Each automatic review covers the first change in the latest edit event and up to 40 lines on either side. The status bar shows the range for partial results. Untitled buffers require manual review.
- **Imported functions** are opt-in with `codeComplete.includeSignatures`. For loopback requests, Code.Complete asks VS Code for up to four call signatures in Python, JavaScript or TypeScript. The import and direct call must both be in the reviewed text. Simple aliases work. Namespace access, re-exports and complex syntax may be missed. The language service must be ready. Inspect Review Context previews the current manual lookup. A review resolves it again.
- **OpenAI-compatible servers** use `codeComplete.provider` set to `openai`. Set the base endpoint including any required path such as `/v1`. The extension appends `/chat/completions`. For non-loopback servers enable `codeComplete.allowRemote` and use HTTPS. Remote reviews are manual only.
- **Credentials** are optional. Configure the endpoint first, then run **Code.Complete: Set API Key**. Re-enter keys from the earlier prototype. Keys are now specific to the endpoint. Enter an empty value to remove the current key.

Manual requests include the entire active buffer. Both modes include unsaved edits. Review the [privacy notes](PRIVACY.md) before enabling automatic or remote access. Review inputs above 20,000 UTF-16 units are skipped. Models can miss bugs or suggest incorrect fixes. There is no repository indexing, autonomous editing or learned style.

## Development

Use Node.js 22 and run `npm ci` followed by `npm test`. Tests compile TypeScript and exercise validation, approval, scheduling and provider handling. Press F5 in VS Code to launch the development host.

After compilation, run `node scripts/smoke.cjs "/path/to/VS Code executable"` with the desktop application's actual executable (on macOS, the binary under `Contents/MacOS/Electron`). The smoke test uses a temporary profile and a synthetic loopback server. It checks editor integration independently of model quality.

To include a real synthetic Python correction in the smoke test, set `CC_TEST_MODEL=qwen2.5-coder:3b` and optionally `CC_TEST_URL` to your loopback endpoint. The test simulates the confirmation response because the extension test host blocks native dialogs.

Run `npm run benchmark` for five synthetic bug examples paired with five correct controls. The optional arguments after `--` are the model and loopback URL. On an Apple M2 with Qwen2.5 Coder 3B, one warm run matched three of five expected replacements, flagged zero of five controls and averaged 567 ms per request. It missed a reversed comparison and swapped arguments despite receiving the signature. These development examples were used while tuning the prompt. They do not estimate general accuracy.

To build a local installer, run `npx @vscode/vsce@3 package --no-dependencies`. The extension has no runtime npm dependencies.

See [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md) and [contributing](https://github.com/Rin-013/code.complete/blob/main/CONTRIBUTING.md). Apache-2.0. Marketplace naming clearance remains pending.
