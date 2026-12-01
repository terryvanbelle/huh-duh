# Chrome Web Store Listing — Huh? Duh!

> Last Updated: 2026-12-01

## Store Listing

**Extension Name** [REQUIRED]
Huh? Duh!

**Short Description** [REQUIRED]
Rewrite selected text in-place: 'Huh?' explains simply with full-page context; 'Duh!' summarizes concisely for experts.

**Detailed Description** [REQUIRED]
Huh? Duh! rewrites any highlighted passage directly on the webpage you are reading—making dense text easy to grasp or trimming long explanations down to the essentials while staying faithful to the facts.

Choose between two one-click modes whenever you highlight text:

Huh? — Rewrites complex, technical, or jargon-heavy passages in plain, intuitive language (inspired by Explain Like I'm Five), adding the background context you need from the rest of the page so it actually clicks.

Duh! — Condenses wordy or introductory passages into tight, high-signal takeaways assuming you already know the background and just want the core claim, numbers, and caveats.

Key features:
Rewrites text directly in-place with a clear color tint so you always know what changed
Click the inline Huh? or Duh! badge anytime to toggle back and forth between the rewrite and the exact original text
Switch any rewritten passage between Huh? and Duh!, copy the clean text, or restore the entire page with one click
Reads the surrounding page as context so acronyms, pronouns, and domain terms stay accurate
Works out of the box for free—uses on-device AI when your browser supports it, with free cloud fallback—or plug in your own API key (Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Groq, or a local server like Ollama) whenever you want a stronger model
Trigger via the floating selection pill, right-click menu, toolbar popup, or keyboard shortcuts (Alt+Shift+H / Alt+Shift+D)

How to use:
1. Highlight any sentence or paragraph on a webpage.
2. Click Huh? or Duh! on the floating pill (or right-click and choose Huh? / Duh!).
3. Read the rewritten passage right inside the article. Click the badge to compare with the original text at any time.

Privacy & Transparency:
Huh? Duh! only processes text when you explicitly trigger Huh? or Duh! on a selection. When using on-device AI, text never leaves your computer. When using a cloud AI provider, only the selected passage and current page text are sent directly to your chosen provider to generate the rewrite. Your API keys and preferences are stored locally in your browser and are never collected by the developer.

Support & Feedback:
Report issues or request features at https://github.com/terryvanbelle/huh-duh/issues

**Category** [REQUIRED]
Productivity

**Single Purpose** [REQUIRED]
Rewrites highlighted text in-place on web pages to either simplify it with background context ("Huh?") or summarize it concisely ("Duh!").

**Primary Language** [REQUIRED]
English

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 3 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes
- **Screenshot 1**: Highlighting a dense Wikipedia sentence with the floating `Huh?` / `Duh!` pill visible.
- **Screenshot 2**: An article showing an amber-highlighted `Huh?` in-place rewrite alongside its toggle pill and `▾` action menu.
- **Screenshot 3**: An indigo-highlighted `Duh!` concise summary + the toolbar popup with **Restore all** and active AI status.
- **Screenshot 4**: The Settings page showing Smart Free Auto and BYOK model options (Gemini, OpenAI, Claude, OpenRouter, Groq, Ollama).

---

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Stores the user's chosen AI provider, model selection, rewriting style preferences, and optional BYOK API keys locally in the browser. |
| `contextMenus` | permissions | Adds "Huh? — Simplify with context" and "Duh! — Summarize concisely" items to the right-click menu when text is selected. |
| `activeTab` | permissions | Grants temporary access to the active tab when the user invokes Huh? Duh! from the toolbar popup, right-click menu, or keyboard shortcut. |
| `scripting` | permissions | Injects the inline replacement UI into already-open tabs when the user triggers Huh? Duh! after installing or reloading the extension. |
| `https://api.llm7.io/*`, `https://text.pollinations.ai/*` | host_permissions | Free keyless public LLM fallback endpoints used in Smart Free Auto mode when on-device AI is unavailable. |
| `https://generativelanguage.googleapis.com/*`, `https://api.openai.com/*`, `https://api.anthropic.com/*`, `https://openrouter.ai/*`, `https://api.groq.com/*` | host_permissions | Sends rewrite requests directly to the cloud LLM provider explicitly selected and configured by the user with their own API key. |
| `http://localhost/*`, `http://127.0.0.1/*` | host_permissions | Allows users to connect Huh? Duh! to a locally hosted OpenAI-compatible model server (such as Ollama or LM Studio). |
| `https://*/*`, `http://*/*` | optional_host_permissions | Requested on demand with user consent only when the user configures a custom self-hosted OpenAI-compatible endpoint URL in Settings. |

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes *(website text is transmitted off-device to the user's chosen AI provider only when using a cloud provider; zero data is collected by the developer).*

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | — | No |
| Health info | No | No | — | No |
| Financial info | No | No | — | No |
| Authentication info | No (user's own optional API keys are stored locally only) | Sent only to the corresponding AI provider selected by the user | Authenticating BYOK LLM requests | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | — | No |
| Website content | Yes (on explicit user action only) | Only when using a cloud AI provider (not when using local on-device AI or localhost Ollama) | Generating the requested "Huh?" or "Duh!" rewrite using page context | Sent directly to the user's selected AI provider only; never sold or shared with the developer or ad networks |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
*(Host a `PRIVACY.md` or GitHub Pages page at e.g. `https://terryvanbelle.github.io/huh-duh/privacy` before submitting.)*

### Ready-to-Host Privacy Policy Draft

> **Privacy Policy for Huh? Duh!**
> *Last updated: 2026-12-01*
>
> **What Data Is Processed**
> Huh? Duh! only accesses text on a webpage when you explicitly trigger a "Huh?" or "Duh!" rewrite. It reads your highlighted selection along with the current page's title, headings, and body text so the rewrite stays accurate in context.
>
> **How Data Is Stored & Transmitted**
> - Preferences and optional API keys are stored exclusively on your device using Chrome's local extension storage (`chrome.storage.local`).
> - When using Chrome's built-in on-device AI or a local server (such as Ollama on `localhost`), your page text never leaves your device.
> - When using a cloud AI provider (the default free public fallback or a provider you configure with your own API key: Google Gemini, OpenAI, Anthropic, OpenRouter, Groq, or a custom endpoint), the selected text and page context are sent directly from your browser to that provider solely to generate the rewrite.
> - Huh? Duh! has no developer backend, collects no analytics or telemetry, uses no tracking cookies, and never sells or shares data with third parties.
>
> **Data Retention & Deletion**
> Rewritten passages exist only temporarily in the active browser tab until you restore them or close/refresh the tab. You can clear saved preferences and API keys at any time by clearing extension storage or uninstalling Huh? Duh!.
>
> **Contact**
> For privacy questions, open an issue at https://github.com/terryvanbelle/huh-duh/issues or contact the publisher email listed on the Chrome Web Store page.

---

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]
*(Fill in your Chrome Web Store developer display name)*

**Contact Email** [REQUIRED]
*(Fill in a monitored email address)*

**Support URL / Email** [RECOMMENDED]
https://github.com/terryvanbelle/huh-duh/issues

**Homepage URL** [RECOMMENDED]
https://github.com/terryvanbelle/huh-duh

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-01 | Initial release: in-place Huh? (ELI5) and Duh! (expert summary) rewrites with full-page context, inline HTML formatting, Smart Free Auto (on-device Gemini Nano + public free fallback) and BYOK providers. | Draft |

---

## Packaging for Chrome Web Store Submission

When zipping for CWS upload, include **only** runtime files (`manifest.json`, `icons/`, `src/`) and exclude `.git/`, `tests/`, `demo.html`, `package.json`, `README.md`, `CHROMEWEBSTORE.md`, and `.gitignore`:

```powershell
Compress-Archive -Path manifest.json, icons, src -DestinationPath huh-duh-v1.0.0.zip -Force
```
