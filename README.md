# Huh? Duh! — Chrome Extension

**Huh? Duh!** rewrites selected text **directly in-place** on any webpage—using the **entire page as context** while strictly preserving factual accuracy:

- **Huh?** *(ELI5-inspired)* — Rewrites dense or jargon-heavy passages in plain, intuitive language with helpful background context for newcomers.
- **Duh!** *(Expert mode)* — Distills verbose explanations into crisp, high-signal takeaways assuming you already know the background.

Every rewritten passage carries a subtle inline indicator pill (`Huh?` / `Duh!`). Click the pill at any time to toggle between the **rewrite** and the **exact original text**, or click `▾` to switch between **Huh?** and **Duh!**, copy the rewrite, or permanently restore the original DOM.

---

## Install in Chrome (Unpacked — Zero Build Step)

1. Open Chrome and navigate to `chrome://extensions`.
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder (`huh-duh`).
4. Pin **Huh? Duh!** to your Chrome toolbar if you like.
5. *(Optional for testing `demo.html` locally)* Click **Details** on Huh? Duh! and enable **Allow access to file URLs**, then open `demo.html`.

---

## How to Use

1. **Highlight any text** on a webpage.
2. Click **Huh?** or **Duh!** on the floating pill (or right-click → **Huh?** / **Duh!**, or press `Alt+Shift+H` / `Alt+Shift+D`).
3. The selected passage is rewritten **in-place**.
4. Click the subtle inline **`Huh?`** / **`Duh!`** pill to flip back and forth with the **Original** text.
5. Click **`▾`** next to the pill to switch modes (`Huh?` ↔ `Duh!`), copy the rewrite, see which model produced it, or **Restore & remove**.
6. Click the toolbar icon to **Restore all** rewrites on the current page or adjust settings.

---

## Free Default + Bring Your Own Better Model

Out of the box, **Huh? Duh!** runs in **Smart Free Auto** mode—no subscription or API key required:

1. **Chrome Built-in AI (Gemini Nano)** — If your Chrome installation supports the on-device `LanguageModel` API, rewrites run locally, privately, and free. If Gemini Nano is downloadable on your machine, you can trigger the one-time download from the popup or Settings page.
2. **Public Free Cloud Fallback** — When on-device AI is unavailable, Huh? Duh! automatically falls back to keyless public OpenAI-compatible endpoints (`api.llm7.io` → `text.pollinations.ai`).

Want stronger reasoning, larger full-page context windows, or guaranteed rate limits? Open **Settings** (gear icon in popup) to plug in:

- **Google Gemini API** *(generous free tier via Google AI Studio, no credit card)*
- **OpenAI** (`gpt-4o-mini`, `gpt-4o`, `gpt-5-mini`, …)
- **Anthropic Claude** (`claude-sonnet-4-5`, `claude-haiku-4-5`, …)
- **OpenRouter** *(access frontier models + `:free` open-weight models)*
- **Groq Cloud** *(ultra-fast Llama models with free tier)*
- **Custom OpenAI-Compatible / Local Ollama** (`http://localhost:11434/v1/chat/completions`)

API keys are stored locally in your browser (`chrome.storage.local`) and are only sent to the provider you select.

---

## Running Automated & End-to-End Tests

All unit and end-to-end tests stub out page fetches, `chrome.*` messaging, `LanguageModel` streaming, and cloud `fetch` calls—so they run completely offline with zero API keys or external dependencies.

### Option 1: Real Headless Chrome E2E Runner (Windows — no Node.js required)

Runs both [tests/browser-test.html](tests/browser-test.html) and [tests/e2e.html](tests/e2e.html) against real Chromium DOM, Shadow DOM, and Popover APIs:

```powershell
powershell -ExecutionPolicy Bypass -File .\tests\run-e2e.ps1
```

### Option 2: Node.js Test Runner (Node 18+ / CI)

```bash
node --test tests/*.test.js
```
