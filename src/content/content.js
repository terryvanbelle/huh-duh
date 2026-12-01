(function (global) {
  'use strict';

  const ns = global.__HUH_DUH__;
  if (!ns || global.__HUH_DUH_CONTENT_INIT__) return;
  global.__HUH_DUH_CONTENT_INIT__ = true;

  const replacer = ns.createReplacer(document);

  let settings = {
    provider: 'free-auto',
    showFloatingPill: true,
    includeFullPageContext: true
  };

  let savedSelection = null; // { range, text, rect, editableEl }
  let isPillPressed = false;
  let activeMenuEntry = null;
  let toastTimer = null;

  // --- Shadow DOM UI Host (isolated from host page CSS) ---
  // Clean up any stale host left over from a previous extension reload
  document.getElementById('huh-duh-shadow-host')?.remove();

  const host = document.createElement('div');
  host.id = 'huh-duh-shadow-host';
  host.style.cssText =
    'position:fixed !important;top:0 !important;left:0 !important;width:0 !important;height:0 !important;z-index:2147483647 !important;pointer-events:none !important;display:block !important;';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      :host {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 0 !important;
        height: 0 !important;
        z-index: 2147483647 !important;
        pointer-events: none !important;
        display: block !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
        font-size: 13px;
        line-height: 1.4;
        color: #f8fafc;
        text-align: left;
      }
      * { box-sizing: border-box; }
      [popover] {
        margin: 0;
        inset: auto;
        overflow: visible;
      }

      .hd-pill {
        position: fixed;
        pointer-events: auto;
        display: none;
        align-items: center;
        gap: 2px;
        padding: 3px;
        border-radius: 999px;
        background: #0f172a;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 10px 28px rgba(2, 6, 23, 0.34), 0 2px 6px rgba(2, 6, 23, 0.22);
        transform-origin: center bottom;
        animation: hd-pop 120ms cubic-bezier(0.2, 0.9, 0.3, 1.15);
      }
      .hd-pill.visible,
      .hd-pill:popover-open { display: inline-flex; }

      @keyframes hd-pop {
        from { opacity: 0; transform: translateY(4px) scale(0.95); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .hd-pill-btn {
        appearance: none;
        border: none;
        border-radius: 999px;
        padding: 5px 11px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.01em;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: transform 100ms ease, filter 120ms ease;
      }
      .hd-pill-btn:hover { filter: brightness(1.1); }
      .hd-pill-btn:active { transform: scale(0.95); }

      .hd-btn-huh {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #ffffff;
      }
      .hd-btn-duh {
        background: linear-gradient(135deg, #6366f1, #4338ca);
        color: #ffffff;
      }

      .hd-popover {
        position: fixed;
        pointer-events: auto;
        display: none;
        flex-direction: column;
        min-width: 210px;
        max-width: 280px;
        padding: 6px;
        border-radius: 12px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 14px 36px rgba(2, 6, 23, 0.42);
        animation: hd-pop 110ms ease-out;
      }
      .hd-popover.visible,
      .hd-popover:popover-open { display: flex; }

      .hd-popover-item {
        appearance: none;
        background: transparent;
        border: none;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 500;
        text-align: left;
        padding: 7px 10px;
        border-radius: 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .hd-popover-item:hover { background: rgba(255, 255, 255, 0.1); color: #ffffff; }
      .hd-popover-item.danger:hover { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
      .hd-popover-sep {
        height: 1px;
        background: rgba(255, 255, 255, 0.1);
        margin: 4px 6px;
      }
      .hd-popover-meta {
        font-size: 11px;
        color: #94a3b8;
        padding: 4px 10px 3px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .hd-card {
        position: fixed;
        pointer-events: auto;
        display: none;
        flex-direction: column;
        width: min(400px, calc(100vw - 24px));
        max-height: 60vh;
        border-radius: 14px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 18px 46px rgba(2, 6, 23, 0.5);
        overflow: hidden;
        animation: hd-pop 140ms ease-out;
      }
      .hd-card.visible,
      .hd-card:popover-open { display: flex; }

      .hd-card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }
      .hd-card-title {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 700;
      }
      .hd-card-badge {
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        color: #ffffff;
      }
      .hd-card-badge.huh { background: #d97706; }
      .hd-card-badge.duh { background: #4f46e5; }
      .hd-card-close {
        appearance: none;
        border: none;
        background: transparent;
        color: #94a3b8;
        font-size: 18px;
        line-height: 1;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .hd-card-close:hover { color: #ffffff; background: rgba(255, 255, 255, 0.1); }
      .hd-card-body {
        padding: 13px 14px;
        font-size: 13.5px;
        line-height: 1.55;
        color: #f1f5f9;
        overflow-y: auto;
        white-space: pre-wrap;
      }
      .hd-card-body em { font-style: italic; }
      .hd-card-body strong { font-weight: 700; }
      .hd-card-body .hd-inline-code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.9em;
        background: rgba(255, 255, 255, 0.12);
        padding: 1px 5px;
        border-radius: 4px;
      }
      .hd-card-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.03);
      }
      .hd-card-model {
        font-size: 11px;
        color: #94a3b8;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .hd-card-actions { display: flex; gap: 6px; }
      .hd-mini-btn {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        border-radius: 7px;
        padding: 5px 9px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .hd-mini-btn:hover { background: rgba(255, 255, 255, 0.16); }

      .hd-toast {
        position: fixed;
        right: 18px;
        bottom: 18px;
        pointer-events: auto;
        display: none;
        align-items: center;
        gap: 10px;
        max-width: min(380px, calc(100vw - 36px));
        padding: 10px 14px;
        border-radius: 12px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 14px 34px rgba(2, 6, 23, 0.42);
        font-size: 12.5px;
        line-height: 1.4;
        animation: hd-pop 140ms ease-out;
      }
      .hd-toast.visible,
      .hd-toast:popover-open { display: flex; }
      .hd-toast.error { border-color: rgba(248, 113, 113, 0.55); }
      .hd-toast-msg { flex: 1; }
      .hd-toast-action {
        appearance: none;
        border: none;
        background: #6366f1;
        color: #ffffff;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 700;
        padding: 5px 10px;
        border-radius: 7px;
        cursor: pointer;
        white-space: nowrap;
      }
      .hd-toast-action:hover { filter: brightness(1.1); }
    </style>

    <div class="hd-pill" id="hd-pill" popover="manual" role="toolbar" aria-label="Huh? Duh! actions">
      <button type="button" class="hd-pill-btn hd-btn-huh" id="hd-btn-huh" title="Rewrite simply with helpful background (ELI5)">Huh?</button>
      <button type="button" class="hd-pill-btn hd-btn-duh" id="hd-btn-duh" title="Summarize concisely assuming you know the background">Duh!</button>
    </div>

    <div class="hd-popover" id="hd-popover" popover="auto" role="menu">
      <button type="button" class="hd-popover-item" id="hd-pop-toggle"></button>
      <button type="button" class="hd-popover-item" id="hd-pop-switch"></button>
      <button type="button" class="hd-popover-item" id="hd-pop-copy">Copy rewrite</button>
      <div class="hd-popover-sep"></div>
      <button type="button" class="hd-popover-item danger" id="hd-pop-restore">Restore &amp; remove</button>
      <div class="hd-popover-meta" id="hd-pop-meta"></div>
    </div>

    <div class="hd-card" id="hd-card" popover="manual" role="dialog" aria-label="Huh? Duh! rewrite">
      <div class="hd-card-header">
        <div class="hd-card-title">
          <span class="hd-card-badge" id="hd-card-badge">Huh?</span>
          <span id="hd-card-heading">Rewrite</span>
        </div>
        <button type="button" class="hd-card-close" id="hd-card-close" aria-label="Close">×</button>
      </div>
      <div class="hd-card-body" id="hd-card-body"></div>
      <div class="hd-card-footer">
        <span class="hd-card-model" id="hd-card-model"></span>
        <div class="hd-card-actions">
          <button type="button" class="hd-mini-btn" id="hd-card-copy">Copy</button>
        </div>
      </div>
    </div>

    <div class="hd-toast" id="hd-toast" popover="manual" role="status" aria-live="polite">
      <span class="hd-toast-msg" id="hd-toast-msg"></span>
      <button type="button" class="hd-toast-action" id="hd-toast-action" style="display:none"></button>
    </div>
  `;

  function mountHost() {
    const parent = document.body || document.documentElement;
    if (!host.isConnected && parent) {
      parent.appendChild(host);
    }
  }
  mountHost();

  const pillEl = shadow.getElementById('hd-pill');
  const btnHuh = shadow.getElementById('hd-btn-huh');
  const btnDuh = shadow.getElementById('hd-btn-duh');
  const popoverEl = shadow.getElementById('hd-popover');
  const popToggle = shadow.getElementById('hd-pop-toggle');
  const popSwitch = shadow.getElementById('hd-pop-switch');
  const popCopy = shadow.getElementById('hd-pop-copy');
  const popRestore = shadow.getElementById('hd-pop-restore');
  const popMeta = shadow.getElementById('hd-pop-meta');
  const cardEl = shadow.getElementById('hd-card');
  const cardBadge = shadow.getElementById('hd-card-badge');
  const cardHeading = shadow.getElementById('hd-card-heading');
  const cardBody = shadow.getElementById('hd-card-body');
  const cardModel = shadow.getElementById('hd-card-model');
  const cardCopy = shadow.getElementById('hd-card-copy');
  const cardClose = shadow.getElementById('hd-card-close');
  const toastEl = shadow.getElementById('hd-toast');
  const toastMsg = shadow.getElementById('hd-toast-msg');
  const toastAction = shadow.getElementById('hd-toast-action');

  // --- Settings Sync ---
  function loadSettings() {
    if (!chrome?.runtime?.sendMessage) return;
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.ok && res.settings) {
        settings = res.settings;
      }
    });
  }
  loadSettings();

  if (chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.huhDuhSettings?.newValue) {
        settings = changes.huhDuhSettings.newValue;
      }
    });
  }

  // --- Top-Layer Popover Helpers (native Popover API with graceful fallback) ---
  function openTopLayer(el) {
    el.classList.add('visible');
    if (typeof el.showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) {
          el.showPopover();
        }
      } catch {
        // Fallback to .visible fixed positioning
      }
    }
  }

  function closeTopLayer(el) {
    el.classList.remove('visible');
    if (typeof el.hidePopover === 'function') {
      try {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // ignore
      }
    }
  }

  popoverEl.addEventListener('toggle', (e) => {
    if (e.newState === 'closed') {
      popoverEl.classList.remove('visible');
      activeMenuEntry = null;
    }
  });

  // --- Toast Helpers ---
  function showToast(message, { isError = false, actionLabel = null, onAction = null, duration = 4500 } = {}) {
    mountHost();
    clearTimeout(toastTimer);
    toastMsg.textContent = message;
    toastEl.classList.toggle('error', isError);
    if (actionLabel && onAction) {
      toastAction.textContent = actionLabel;
      toastAction.style.display = 'inline-block';
      toastAction.onclick = () => {
        hideToast();
        onAction();
      };
    } else {
      toastAction.style.display = 'none';
      toastAction.onclick = null;
    }
    openTopLayer(toastEl);
    toastTimer = setTimeout(hideToast, duration);
  }

  function hideToast() {
    closeTopLayer(toastEl);
  }

  // --- Positioning Helpers ---
  function clampPosition(left, top, width, height) {
    const pad = 10;
    const maxLeft = Math.max(pad, window.innerWidth - width - pad);
    const maxTop = Math.max(pad, window.innerHeight - height - pad);
    return {
      left: Math.min(Math.max(pad, left), maxLeft),
      top: Math.min(Math.max(pad, top), maxTop)
    };
  }

  function showPillForRect(rect) {
    if (!rect || (rect.width === 0 && rect.height === 0)) return;
    mountHost();
    openTopLayer(pillEl);
    const pillRect = pillEl.getBoundingClientRect();
    const preferredLeft = rect.left + rect.width / 2 - pillRect.width / 2;
    const aboveTop = rect.top - pillRect.height - 10;
    const preferredTop = aboveTop >= 8 ? aboveTop : rect.bottom + 10;
    const { left, top } = clampPosition(preferredLeft, preferredTop, pillRect.width, pillRect.height);
    pillEl.style.left = `${left}px`;
    pillEl.style.top = `${top}px`;
  }

  function hidePill() {
    closeTopLayer(pillEl);
  }

  function hidePopover() {
    closeTopLayer(popoverEl);
    activeMenuEntry = null;
  }

  function showPopoverForEntry(entry, anchorBtn) {
    mountHost();
    activeMenuEntry = entry;
    const modeLabel = entry.mode === 'huh' ? 'Huh?' : 'Duh!';
    const oppositeLabel = entry.mode === 'huh' ? 'Duh!' : 'Huh?';
    popToggle.textContent =
      entry.state === 'rewritten' ? 'Show original text' : `Show ${modeLabel} rewrite`;
    popSwitch.textContent = `Switch to ${oppositeLabel}`;
    popMeta.textContent = entry.meta
      ? `${entry.meta.providerLabel || 'AI'} · ${entry.meta.model || ''}`.replace(/\s*·\s*$/, '')
      : '';

    openTopLayer(popoverEl);
    const anchorRect = anchorBtn.getBoundingClientRect();
    const popRect = popoverEl.getBoundingClientRect();
    const preferredLeft = anchorRect.left - popRect.width + anchorRect.width;
    const preferredTop = anchorRect.bottom + 6;
    const { left, top } = clampPosition(preferredLeft, preferredTop, popRect.width, popRect.height);
    popoverEl.style.left = `${left}px`;
    popoverEl.style.top = `${top}px`;
  }

  function showFallbackCard({ mode, text, modelInfo, rect }) {
    mountHost();
    cardBadge.textContent = mode === 'huh' ? 'Huh?' : 'Duh!';
    cardBadge.className = `hd-card-badge ${mode}`;
    cardHeading.textContent = mode === 'huh' ? 'Simplified with context' : 'Concise summary';
    if (ns.renderRewrittenContent) {
      ns.renderRewrittenContent(cardBody, text, true, document);
    } else {
      cardBody.textContent = text;
    }
    cardModel.textContent = modelInfo || '';
    cardCopy.onclick = () => copyToClipboard(cardBody.textContent || text);

    openTopLayer(cardEl);
    const cardRect = cardEl.getBoundingClientRect();
    const baseLeft = rect ? rect.left : (window.innerWidth - cardRect.width) / 2;
    const baseTop = rect ? rect.bottom + 12 : 60;
    const { left, top } = clampPosition(baseLeft, baseTop, cardRect.width, cardRect.height);
    cardEl.style.left = `${left}px`;
    cardEl.style.top = `${top}px`;
  }

  function hideFallbackCard() {
    closeTopLayer(cardEl);
  }

  cardClose.addEventListener('click', hideFallbackCard);

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied rewrite to clipboard.', { duration: 2200 });
    } catch {
      showToast('Could not access clipboard on this page.', { isError: true, duration: 2800 });
    }
  }

  // --- Selection Tracking ---
  function captureCurrentSelection() {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'TEXTAREA' ||
        (active.tagName === 'INPUT' && /^(text|search|url|email)$/i.test(active.type)))
    ) {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? 0;
      const text = active.value.slice(start, end).trim();
      if (text.length >= 2) {
        return {
          range: null,
          text,
          rect: active.getBoundingClientRect(),
          editableEl: active
        };
      }
      // If the focused input has no selection, fall through to check window.getSelection()
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const text = sel.toString().trim();
    if (text.length < 2) return null;

    const range = sel.getRangeAt(0);
    // Ignore selections inside our own badge indicators
    const container =
      range.commonAncestorContainer.nodeType === 1
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
    if (container?.closest?.('#huh-duh-shadow-host, .hd-indicator-group')) {
      return null;
    }

    let rect = range.getBoundingClientRect();
    if ((!rect || (rect.width === 0 && rect.height === 0)) && typeof range.getClientRects === 'function') {
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 || r.height > 0);
      if (rects.length > 0) {
        rect = rects[0];
      }
    }
    return {
      range: range.cloneRange(),
      text,
      rect,
      editableEl: null
    };
  }

  let selectionDebounceTimer = null;

  function isExtensionAlive() {
    try {
      return Boolean(chrome?.runtime?.id);
    } catch {
      return false;
    }
  }

  function teardownStaleInstance() {
    clearTimeout(selectionDebounceTimer);
    clearTimeout(toastTimer);
    host.remove();
    document.removeEventListener('mouseup', onMouseUp);
    document.removeEventListener('selectionchange', onSelectionChange);
    document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('scroll', onScroll);
  }

  function handleSelectionChange() {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    if (!settings.showFloatingPill) {
      hidePill();
      return;
    }
    const captured = captureCurrentSelection();
    if (!captured) {
      savedSelection = null;
      hidePill();
      return;
    }
    savedSelection = captured;
    showPillForRect(captured.rect);
  }

  function onMouseUp(e) {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    if (host.contains(e.target) || e.composedPath?.().includes(host)) return;
    if (e.target?.closest?.('.hd-indicator-group')) return;
    clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(handleSelectionChange, 20);
  }

  function onSelectionChange() {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    if (isPillPressed) return;
    clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(handleSelectionChange, 150);
  }

  function onKeyUp(e) {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    if (e.key === 'Escape') {
      hidePill();
      hidePopover();
      hideFallbackCard();
      return;
    }
    if (e.shiftKey || e.key === 'Shift') {
      clearTimeout(selectionDebounceTimer);
      selectionDebounceTimer = setTimeout(handleSelectionChange, 25);
    }
  }

  function onMouseDown(e) {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (!path.includes(pillEl)) hidePill();
    if (!path.includes(popoverEl) && !e.target?.closest?.('.hd-indicator-menu')) {
      hidePopover();
    }
  }

  function onScroll() {
    if (!isExtensionAlive()) {
      teardownStaleInstance();
      return;
    }
    hidePill();
    hidePopover();
  }

  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousedown', onMouseDown);
  window.addEventListener('scroll', onScroll, { passive: true });

  // If text is already highlighted when the script is injected into an open tab, show the pill right away
  setTimeout(handleSelectionChange, 50);

  // --- Rewrite Execution Pipeline (Smart Free Auto + BYOK) ---
  function sendRuntimeMessage(payload) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(payload, (response) => {
          if (chrome.runtime.lastError) {
            const msg = chrome.runtime.lastError.message || 'Extension messaging error.';
            reject(
              new Error(
                /Extension context invalidated/i.test(msg)
                  ? 'Huh? Duh! was reloaded — refresh this page to reconnect.'
                  : msg
              )
            );
            return;
          }
          resolve(response);
        });
      } catch (err) {
        const msg = err?.message || 'Extension messaging error.';
        reject(
          new Error(
            /Extension context invalidated/i.test(msg)
              ? 'Huh? Duh! was reloaded — refresh this page to reconnect.'
              : msg
          )
        );
      }
    });
  }

  async function requestRewrite({
    mode,
    selectedText,
    pageContext,
    prestartedBuiltin,
    onProgress,
    onPartialText
  }) {
    const currentSettings = settings || { provider: 'free-auto' };
    const shouldTryLocalBuiltin =
      currentSettings.provider === 'free-auto' || currentSettings.provider === 'chrome-builtin';

    let triedLocalBuiltin = false;

    if (shouldTryLocalBuiltin && ns.builtinAI) {
      const avail = await ns.builtinAI.checkAvailability();
      if (avail.supported) {
        triedLocalBuiltin = true;
        try {
          const promptRes = await sendRuntimeMessage({
            type: 'BUILD_LOCAL_PROMPTS',
            mode,
            selectedText,
            pageContext
          });
          if (!promptRes?.ok) {
            throw new Error(promptRes?.error || 'Could not build local prompt');
          }
          const localRes = await ns.builtinAI.runWithPrompts({
            systemPrompt: promptRes.prompts.systemPrompt,
            userPrompt: promptRes.prompts.userPrompt,
            prestartedSessionPromise: prestartedBuiltin,
            onDownloadProgress: (pct) => {
              if (pct > 0 && pct < 100) {
                onProgress?.(`Downloading AI ${pct}%`);
              }
            },
            onThinking: () => onProgress?.(mode === 'huh' ? 'Huh? thinking…' : 'Duh! distilling…'),
            onPartialText
          });
          const cleanRes = await sendRuntimeMessage({
            type: 'SANITIZE_OUTPUT',
            rawText: localRes.text
          });
          return {
            text: cleanRes?.ok && cleanRes.text ? cleanRes.text : localRes.text,
            providerId: localRes.providerId,
            providerLabel: localRes.providerLabel,
            model: localRes.model
          };
        } catch (localErr) {
          // If Gemini Nano ran out of context tokens, retry once locally with compact surrounding context
          const isQuota =
            localErr?.name === 'QuotaExceededError' ||
            /quota|too large|token|context/i.test(localErr?.message || '');
          if (isQuota && pageContext?.pageText) {
            try {
              const compactPromptRes = await sendRuntimeMessage({
                type: 'BUILD_LOCAL_PROMPTS',
                mode,
                selectedText,
                pageContext: {
                  title: pageContext.title,
                  surroundingText: (pageContext.surroundingText || '').slice(0, 900),
                  pageText: ''
                }
              });
              if (compactPromptRes?.ok) {
                const retryRes = await ns.builtinAI.runWithPrompts({
                  systemPrompt: compactPromptRes.prompts.systemPrompt,
                  userPrompt: compactPromptRes.prompts.userPrompt,
                  onThinking: () =>
                    onProgress?.(mode === 'huh' ? 'Huh? thinking…' : 'Duh! distilling…'),
                  onPartialText
                });
                const cleanRetry = await sendRuntimeMessage({
                  type: 'SANITIZE_OUTPUT',
                  rawText: retryRes.text
                });
                return {
                  text: cleanRetry?.ok && cleanRetry.text ? cleanRetry.text : retryRes.text,
                  providerId: retryRes.providerId,
                  providerLabel: retryRes.providerLabel,
                  model: retryRes.model
                };
              }
            } catch (retryErr) {
              console.warn('[Huh? Duh!] Compact Built-in AI retry failed:', retryErr);
            }
          }

          console.warn('[Huh? Duh!] Built-in AI failed, checking fallback:', localErr);
          if (currentSettings.provider === 'chrome-builtin') {
            throw localErr;
          }
          onProgress?.(mode === 'huh' ? 'Huh? via cloud…' : 'Duh! via cloud…');
          // In free-auto mode, seamlessly fall through to background public free chain
        }
      } else if (currentSettings.provider === 'chrome-builtin') {
        throw new Error(
          'Chrome Built-in AI (Gemini Nano) is unavailable on this device or Chrome build. Switch to "Smart Free Auto" or a cloud provider in Settings.'
        );
      }
    }

    const bgRes = await sendRuntimeMessage({
      type: 'REWRITE_TEXT',
      mode,
      selectedText,
      pageContext,
      skipBuiltin: triedLocalBuiltin
    });

    if (!bgRes?.ok) {
      throw new Error(bgRes?.error || 'Rewrite failed.');
    }
    return bgRes;
  }

  async function runRewriteForSelection(mode, fromUserClick = false) {
    // Capture selection synchronously FIRST before starting any AI session or hiding the pill
    const selection = savedSelection || captureCurrentSelection();
    hidePill();
    hidePopover();

    if (!selection || !selection.text) {
      showToast('Highlight some text on the page first, then choose Huh? or Duh!', {
        duration: 3000
      });
      return;
    }

    // Capture gesture-bound Chrome Built-in AI session BEFORE any async awaits (only if downloadable)
    let pendingId = null;
    let prestartedBuiltin = null;
    if (
      fromUserClick &&
      (settings.provider === 'free-auto' || settings.provider === 'chrome-builtin') &&
      ns.builtinAI
    ) {
      prestartedBuiltin = ns.builtinAI.startSessionOnGesture({
        onDownloadProgress: (pct) => {
          if (pct > 0 && pct < 100) {
            if (pendingId) {
              replacer.setLoadingProgress(pendingId, `Downloading AI ${pct}%`);
            } else {
              showToast(`Downloading Chrome Built-in AI (${pct}%)…`, { duration: 3000 });
            }
          }
        }
      });
    }

    let pageContext = { title: document.title || '', pageText: '' };
    try {
      pageContext = ns.contextExtractor.extractPageContext(selection.range, document);
    } catch (ctxErr) {
      console.warn('[Huh? Duh!] Context extraction fallback:', ctxErr);
    }

    // Clear visual highlight so replaced text looks crisp immediately
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }

    // Attempt in-place DOM replacement first (guarded so DOM edge cases cleanly use fallback card)
    if (selection.range) {
      try {
        const pending = replacer.createPendingReplacement(selection.range, mode, selection.text, {
          onOpenMenu: (entry, anchorBtn) => showPopoverForEntry(entry, anchorBtn)
        });
        if (pending.ok) {
          pendingId = pending.id;
        }
      } catch (domErr) {
        console.warn('[Huh? Duh!] In-place replacement fallback:', domErr);
      }
    }

    if (!pendingId) {
      showFallbackCard({
        mode,
        text: mode === 'huh' ? 'Simplifying with page context…' : 'Summarizing concisely…',
        modelInfo: 'Working…',
        rect: selection.rect
      });
    }

    try {
      const res = await requestRewrite({
        mode,
        selectedText: selection.text,
        pageContext,
        prestartedBuiltin,
        onProgress: (label) => {
          if (pendingId) replacer.setLoadingProgress(pendingId, label);
        },
        onPartialText: (partial) => {
          if (pendingId) {
            replacer.setStreamingText(pendingId, partial);
          } else if (ns.renderRewrittenContent) {
            ns.renderRewrittenContent(cardBody, partial, true, document);
          } else {
            cardBody.textContent = partial;
          }
        }
      });

      if (pendingId) {
        replacer.applyRewrite(pendingId, res.text, {
          providerLabel: res.providerLabel,
          model: res.model
        });
      } else {
        showFallbackCard({
          mode,
          text: res.text,
          modelInfo: `${res.providerLabel}${res.model ? ` · ${res.model}` : ''}`,
          rect: selection.rect
        });
      }
    } catch (err) {
      if (pendingId) {
        replacer.restoreAndRemove(pendingId);
      } else {
        hideFallbackCard();
      }
      showToast(err?.message || 'Could not rewrite selection.', {
        isError: true,
        actionLabel: 'Settings',
        onAction: () => sendRuntimeMessage({ type: 'OPEN_OPTIONS' }).catch(() => {}),
        duration: 7500
      });
    } finally {
      savedSelection = null;
    }
  }

  async function switchModeForEntry(entry) {
    const nextMode = entry.mode === 'huh' ? 'duh' : 'huh';
    const prevMode = entry.mode;
    const prevText = entry.rewrittenText;
    const prevMeta = entry.meta;

    let prestartedBuiltin = null;
    if (
      (settings.provider === 'free-auto' || settings.provider === 'chrome-builtin') &&
      ns.builtinAI
    ) {
      prestartedBuiltin = ns.builtinAI.startSessionOnGesture();
    }

    replacer.setSwitchingMode(entry.id, nextMode);
    const pageContext = ns.contextExtractor.extractPageContext(null, document);

    try {
      const res = await requestRewrite({
        mode: nextMode,
        selectedText: entry.originalText,
        pageContext,
        prestartedBuiltin,
        onProgress: (label) => replacer.setLoadingProgress(entry.id, label),
        onPartialText: (partial) => replacer.setStreamingText(entry.id, partial)
      });
      replacer.applyRewrite(
        entry.id,
        res.text,
        { providerLabel: res.providerLabel, model: res.model },
        nextMode
      );
    } catch (err) {
      replacer.applyRewrite(entry.id, prevText, prevMeta, prevMode);
      showToast(err?.message || 'Could not switch mode.', {
        isError: true,
        actionLabel: 'Settings',
        onAction: () => sendRuntimeMessage({ type: 'OPEN_OPTIONS' }).catch(() => {}),
        duration: 7000
      });
    }
  }

  // --- Wire Floating Pill & Popover Buttons ---
  function onPillBtnMouseDown(e) {
    e.preventDefault();
    isPillPressed = true;
    clearTimeout(selectionDebounceTimer);
    window.addEventListener('mouseup', () => {
      isPillPressed = false;
    }, { once: true });
  }
  btnHuh.addEventListener('mousedown', onPillBtnMouseDown);
  btnDuh.addEventListener('mousedown', onPillBtnMouseDown);

  btnHuh.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    isPillPressed = false;
    runRewriteForSelection('huh', true);
  });

  btnDuh.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    isPillPressed = false;
    runRewriteForSelection('duh', true);
  });

  popToggle.addEventListener('click', () => {
    if (!activeMenuEntry) return;
    replacer.toggleReplacement(activeMenuEntry.id);
    hidePopover();
  });

  popSwitch.addEventListener('click', () => {
    const entry = activeMenuEntry;
    hidePopover();
    if (entry) switchModeForEntry(entry);
  });

  popCopy.addEventListener('click', () => {
    if (!activeMenuEntry) return;
    const cleanText =
      activeMenuEntry.state === 'rewritten' && activeMenuEntry.textSlot?.textContent
        ? activeMenuEntry.textSlot.textContent
        : activeMenuEntry.rewrittenText.replace(/[*_`]/g, '');
    copyToClipboard(cleanText);
    hidePopover();
  });

  popRestore.addEventListener('click', () => {
    if (!activeMenuEntry) return;
    replacer.restoreAndRemove(activeMenuEntry.id);
    hidePopover();
  });

  // --- Messages from Background Service Worker & Popup ---
  if (chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'TRIGGER_REWRITE_FROM_BACKGROUND') {
        runRewriteForSelection(message.mode, false);
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'RESTORE_ALL') {
        const count = replacer.restoreAll();
        hidePopover();
        hideFallbackCard();
        sendResponse({ ok: true, restoredCount: count });
        return false;
      }

      if (message.type === 'GET_PAGE_STATUS') {
        (async () => {
          const captured = captureCurrentSelection();
          const builtin = ns.builtinAI
            ? await ns.builtinAI.checkAvailability()
            : { supported: false, status: 'unavailable' };
          sendResponse({
            ok: true,
            stats: replacer.getStats(),
            hasSelection: Boolean(captured?.text),
            selectionPreview: captured?.text ? captured.text.slice(0, 90) : '',
            builtinAI: builtin
          });
        })();
        return true;
      }

      return false;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
