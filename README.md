<img align="right" src="media/icon.png" width="96" height="96" alt="Code.Complete logo">

# Code.Complete

[![CI](https://github.com/Rin-013/code.complete/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rin-013/code.complete/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-176a80)](LICENSE)
[![VS Code](https://img.shields.io/badge/VS_Code-1.95%2B-007ACC)](https://code.visualstudio.com/)

**Write code. Not prompts.**

Code.Complete is an AI proofreader for VS Code. It flags a possible bug, explains why it matters, and shows a one-line fix. You decide whether to apply it.

**[Download the VSIX](https://github.com/Rin-013/code.complete/releases/download/v0.9.1/code-complete-0.9.1.vsix)** · [TypeScript demo](#typescript-demo) · [Setup](#get-started) · [Privacy](PRIVACY.md) · [Changelog](CHANGELOG.md)

Requires VS Code 1.95+ and a separate model server. Run [Ollama](https://ollama.com/download) locally or use an OpenAI-compatible endpoint. Remote access and automatic reviews are off by default.

![VS Code flags a Python function that checks for odd numbers instead of even ones. The developer previews the correction and approves changing the comparison from 1 to 0.](media/review.gif)

*Recorded in VS Code with a sample model response. [Quick Fix screenshot](media/quick-fix.png) · [Confirmation screenshot](media/preview.png)*

## Get started

1. Download the `.vsix` file above. In VS Code, open the Command Palette with Ctrl+Shift+P (Cmd+Shift+P on macOS), run **Extensions: Install from VSIX…** and select the downloaded file.
2. Install and start Ollama for local use. For the tested configuration, run `ollama pull qwen2.5-coder:3b` and use `qwen2.5-coder:3b` as the model. In User Settings, set **Code Complete › Model** to the exact name from `ollama list`. The default endpoint is `http://127.0.0.1:11434`.
3. Open a trusted window and try an untitled Python document with this example.

   ```python
   def is_even(n):
       return n % 2 == 1
   ```

4. Run **Code.Complete: Inspect Review Context** to check what will be sent. Click **Code.Complete: Review** in the status bar or run **Code.Complete: Review Active File**.
5. If the model flags the comparison, open the Quick Fix on that line and choose **Preview correction**. Check that it suggests comparing with zero, then choose **Apply** or dismiss the dialog. Applying one fix clears the other findings for that version.

The status bar shows progress and results. Click while waiting or reviewing to cancel. **Code.Complete: Clear Suggestions** removes findings for the active document. If an automatic review fails, run a manual review for the error message.

## TypeScript demo

A calendar merges overlapping bookings. The room is reserved from 9 to 12, but a second meeting from 10 to 11 makes the scheduler show the last hour as free. Can you spot why?

![Code.Complete highlights the assignment that shortens a booking. The developer previews a fix using Math.max and approves it in VS Code.](media/merge-bookings.gif)

The loop overwrites the end of the current booking every time it finds an overlap. Keeping the later of the two end times preserves the whole reservation.

| Run | Merged bookings |
| --- | --- |
| Before | `[[9, 11], [14, 16]]` |
| After | `[[9, 12], [14, 16]]` |

[Try the intentionally buggy TypeScript example](examples/merge-bookings.ts) · [View the correction as a still image](media/merge-bookings-preview.png)

*The recording uses a sample model response. The results above come from running the example before and after applying the fix.*

## Review and personalize

Open **Explorer → Code.Complete** to see the active file’s findings. Select a line to preview the explanation and correction. The close icon or **Dismiss suggestion** Quick Fix removes only that finding for this review. Canceling a preview leaves it available. Changes to the document invalidate the review.

**Language preferences.** Enable `codeComplete.memory` in User Settings. Open a source file and run **Code.Complete: Language Preferences and Feedback**. Choose standard, concise explanations, examples for learning or minimal edits. The picker shows accepted and dismissed counts for the current language in this workspace. After at least three dismissals and more dismissals than acceptances, reviews request concrete counterexamples. Use **Code.Complete: Reset Workspace Memory** to erase profiles even when memory is disabled.

**Single-line completion.** Enable `codeComplete.completion` and VS Code inline suggestions. In a saved file, place one cursor at the end of a line and run **Code.Complete: Complete Current Line**. Check the proposed text before accepting with Tab or dismissing with Escape. This command requires a loopback server. It never runs automatically. It uses up to 20 lines and 2,000 UTF-16 units before the cursor, and proposes up to 240 units.

## Options

- **Automatic review** is off by default. Enable `codeComplete.autoReview` for file-backed documents on a loopback provider. This application setting affects all trusted windows. After edits, the extension waits `codeComplete.delayMs` (default 1,500 ms) and spaces automatic requests at least five seconds apart. Each automatic review covers the first change in the latest edit event and up to 40 lines on either side. The status bar shows the range for partial results. Untitled buffers require manual review.
- **Imported functions** are opt-in with `codeComplete.includeSignatures`. For loopback requests, Code.Complete asks VS Code for up to four call signatures in Python, JavaScript or TypeScript. The import and direct call must both be in the reviewed text. Simple aliases work. Namespace access, re-exports and complex syntax may be missed. The language service must be ready. Inspect Review Context previews the current manual lookup. A review resolves it again.
- **OpenAI-compatible servers** use `codeComplete.provider` set to `openai`. Set the base endpoint including any required path such as `/v1`. The extension appends `/chat/completions`. For non-loopback servers enable `codeComplete.allowRemote` and use HTTPS. Remote reviews are manual only.
- **Credentials** are optional. Configure the endpoint first, then run **Code.Complete: Set API Key**. Re-enter keys from the earlier prototype. Keys are now specific to the endpoint. Enter an empty value to remove the current key.

Manual requests include the entire active buffer. Both modes include unsaved edits. Review the [privacy notes](PRIVACY.md) before enabling automatic or remote access. Review inputs above 20,000 UTF-16 units are skipped. Models can miss bugs or suggest incorrect fixes. The extension performs no repository indexing or autonomous edits.

## Feedback

[Report a missed bug or incorrect suggestion](https://github.com/Rin-013/code.complete/issues/new?template=suggestion.md) with a short, invented example. Include what you expected the code to do. GitHub issues are public, so leave out private code, credentials and endpoint URLs.

## Development

Use Node.js 22 and run `npm ci` followed by `npm test`. Tests compile TypeScript and exercise validation, approval, scheduling and provider handling. Press F5 in VS Code to launch the development host.

Run `npm run smoke` to fetch a temporary test editor, or use `npm run smoke -- "/path/to/VS Code executable"` with the desktop application's actual executable (on macOS, the binary under `Contents/MacOS/Electron`). The smoke test uses a temporary profile and a synthetic loopback server. It checks editor integration independently of model quality.

To include a real synthetic Python correction in the smoke test, set `CC_TEST_MODEL=qwen2.5-coder:3b` and optionally `CC_TEST_URL` to your loopback endpoint. The test simulates the confirmation response because the extension test host blocks native dialogs.

Run `npm run benchmark` for five synthetic bug examples paired with five correct controls. The optional arguments after `--` are the model and loopback URL. On an Apple M2 with Qwen2.5 Coder 3B, one warm run matched three of five expected replacements, flagged zero of five controls and averaged 567 ms per request. It missed a reversed comparison and swapped arguments despite receiving the signature. These development examples were used while tuning the prompt. They do not estimate general accuracy.

For a separate 20-case set run `npm run benchmark -- qwen2.5-coder:3b http://127.0.0.1:11434 validation`. In the first run on the same Mac, the model matched eight of ten expected fixes, flagged two of ten correct controls and averaged 942 ms. It incorrectly proposed changing a first-element lookup to the second element. Always inspect replacements and run your project tests.

To build a local installer, run `npx @vscode/vsce@3 package --no-dependencies`. The extension has no runtime npm dependencies.

See [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md) and [contributing](https://github.com/Rin-013/code.complete/blob/main/CONTRIBUTING.md). Apache-2.0. Marketplace naming clearance remains pending.
