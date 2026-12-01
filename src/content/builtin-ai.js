(function (global) {
  'use strict';

  const ns = (global.__HUH_DUH__ = global.__HUH_DUH__ || {});

  let cachedStatus = null; // 'available' | 'readily' | 'downloadable' | 'downloading' | 'unavailable'

  function getApi() {
    if (typeof global.LanguageModel !== 'undefined' && global.LanguageModel) {
      return global.LanguageModel;
    }
    if (global.ai && global.ai.languageModel) {
      return global.ai.languageModel;
    }
    return null;
  }

  async function checkAvailability() {
    const api = getApi();
    if (!api || typeof api.availability !== 'function') {
      cachedStatus = 'unavailable';
      return { supported: false, status: 'unavailable' };
    }
    try {
      const status = await api.availability();
      const normalized = status === 'no' ? 'unavailable' : status;
      cachedStatus = normalized;
      return {
        supported: normalized !== 'unavailable',
        status: normalized
      };
    } catch {
      cachedStatus = 'unavailable';
      return { supported: false, status: 'unavailable' };
    }
  }

  // Prime availability status on load so we know immediately whether a gesture download is needed
  checkAvailability();

  /**
   * Only starts a gesture-bound LanguageModel.create() call when the model actually
   * needs to be downloaded ('downloadable' / 'downloading'). When Gemini Nano is
   * already cached locally ('available' / 'readily'), returns null to avoid spinning
   * up a redundant session.
   */
  function startSessionOnGesture({ onDownloadProgress } = {}) {
    if (cachedStatus !== 'downloadable' && cachedStatus !== 'downloading') {
      return null;
    }
    const api = getApi();
    if (!api || typeof api.create !== 'function') {
      return null;
    }

    const sessionPromise = api.create({
      monitor(m) {
        if (!m || typeof m.addEventListener !== 'function') return;
        m.addEventListener('downloadprogress', (e) => {
          const pct = e.total
            ? Math.round((e.loaded / e.total) * 100)
            : Math.round((e.loaded || 0) * 100);
          const clamped = Math.max(0, Math.min(100, pct));
          if (clamped < 100) {
            onDownloadProgress?.(clamped);
          }
        });
      }
    });

    // Prevent unhandled rejection if caller ends up falling back
    sessionPromise.catch(() => {});
    return sessionPromise;
  }

  async function runWithPrompts({
    systemPrompt,
    userPrompt,
    prestartedSessionPromise,
    onDownloadProgress,
    onThinking,
    onPartialText
  }) {
    const api = getApi();
    if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
      throw new Error('Chrome Built-in AI is not supported in this browser.');
    }

    const { supported, status } = await checkAvailability();
    if (!supported) {
      throw new Error(`Chrome Built-in AI status: ${status}`);
    }

    const isActuallyDownloading = status === 'downloadable' || status === 'downloading';
    let session = null;
    let promptInput = userPrompt;

    try {
      if (prestartedSessionPromise) {
        session = await prestartedSessionPromise;
        promptInput = `${systemPrompt}\n\n${userPrompt}`;
      } else {
        session = await api.create({
          systemPrompt,
          initialPrompts: [{ role: 'system', content: systemPrompt }],
          monitor(m) {
            if (!isActuallyDownloading || !m || typeof m.addEventListener !== 'function') return;
            m.addEventListener('downloadprogress', (e) => {
              const pct = e.total
                ? Math.round((e.loaded / e.total) * 100)
                : Math.round((e.loaded || 0) * 100);
              const clamped = Math.max(0, Math.min(100, pct));
              if (clamped < 100) {
                onDownloadProgress?.(clamped);
              } else {
                onThinking?.();
              }
            });
          }
        });
      }

      // Model is now loaded in memory; switch UI cleanly to thinking/generating state
      cachedStatus = 'available';
      onThinking?.();

      let raw = '';
      if (typeof session.promptStreaming === 'function') {
        const stream = session.promptStreaming(promptInput);
        for await (const chunk of stream) {
          const piece = String(chunk || '');
          // Handle both Chrome delta chunks (standard) and legacy cumulative chunks safely
          if (raw && piece.startsWith(raw)) {
            raw = piece;
          } else {
            raw += piece;
          }
          if (raw.trim()) {
            onPartialText?.(raw);
          }
        }
      } else {
        raw = await session.prompt(promptInput);
      }

      return finalizeResult(raw);
    } finally {
      try {
        session?.destroy?.();
      } catch {
        // ignore cleanup error
      }
    }
  }

  function finalizeResult(raw) {
    const text = String(raw || '').trim();
    if (!text) {
      throw new Error('Chrome Built-in AI returned an empty response.');
    }
    return {
      text,
      providerId: 'chrome-builtin',
      providerLabel: 'Chrome Built-in AI (Free)',
      model: 'gemini-nano'
    };
  }

  ns.builtinAI = {
    checkAvailability,
    startSessionOnGesture,
    runWithPrompts
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
