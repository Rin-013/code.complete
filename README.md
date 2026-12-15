# Code.Complete

**Write code. Not prompts.**

An open-source, model-agnostic AI proofreader for VS Code. The developer writes the code; the AI identifies potential issues, explains them and offers minimal corrections. No agents, autonomous edits, mandatory accounts or repository indexing.

## Prototype (0.1)
Manual review of the active saved or unsaved file, using a configured Ollama model or OpenAI-compatible endpoint. Suggestions appear in Problems and as Quick Fixes. Each fix requires explicit approval. Import resolution, learned style, sidebar and autocomplete are planned, not implemented.

## Development
Install Node.js 22+, VS Code and optionally Ollama. Run:
```sh
npm install
npm test
npm run compile
```
Open this folder in VS Code and press F5. In the development window, configure Code.Complete settings (endpoint and model), then run **Code.Complete: Review Active File** from the command palette. For remote endpoints, explicitly enable remote access and set an API key via **Code.Complete: Set API Key** if required. Only use providers you trust.

See [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [privacy](PRIVACY.md) and [contributing](CONTRIBUTING.md).

Apache-2.0. Working name; marketplace naming clearance remains pending.
