(function (global) {
  'use strict';

  const ns = (global.__HUH_DUH__ = global.__HUH_DUH__ || {});

  const BLOCK_TAGS = new Set([
    'P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'LI', 'UL', 'OL', 'BLOCKQUOTE',
    'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'FIGURE', 'ASIDE', 'HEADER', 'FOOTER'
  ]);

  const NON_REPLACEABLE_TAGS = new Set([
    'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE'
  ]);

  const TABLE_STRUCTURAL_TAGS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR']);

  function isEditableOrRestricted(node) {
    let cur = node?.nodeType === 1 ? node : node?.parentElement;
    while (cur) {
      if (NON_REPLACEABLE_TAGS.has(cur.tagName)) return true;
      if (cur.isContentEditable) return true;
      if (cur.id === 'huh-duh-shadow-host') return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function findClosestTableCell(node) {
    let cur = node?.nodeType === 1 ? node : node?.parentElement;
    while (cur) {
      if (cur.tagName === 'TD' || cur.tagName === 'TH') return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function containsBlockElement(fragment) {
    if (!fragment || !fragment.childNodes) return false;
    for (const child of fragment.childNodes) {
      if (child.nodeType === 1 && BLOCK_TAGS.has(child.tagName)) {
        return true;
      }
    }
    return false;
  }

  function cloneFragmentNodes(fragment) {
    const doc = fragment.ownerDocument || document;
    const copy = doc.createDocumentFragment();
    for (const child of fragment.childNodes) {
      copy.appendChild(child.cloneNode(true));
    }
    return copy;
  }

  // Safe inline Markdown -> DOM renderer (no innerHTML).
  // Handles `code`, ***bold italic***, **bold**, __bold__, *italic* (including *n*, *t*-test),
  // and _italic_ while leaving math (2 * 3 * 4) and identifiers (snake_case_name) untouched.
  const INLINE_MD_RE =
    /`([^`\n]+)`|\*\*\*([^*\s\n](?:[^*\n]*?[^*\s\n])?)\*\*\*|\*\*([^*\s\n](?:[^*\n]*?[^*\s\n])?)\*\*|(?<!\w)__([^_\s\n](?:[^_\n]*?[^_\s\n])?)__(?!\w)|\*([^*\s\n](?:[^*\n]*?[^*\s\n])?)\*|(?<!\w)_([^_\s\n](?:[^_\n]*?[^_\s\n])?)_(?!\w)/g;

  function appendFormattedInline(parent, text, doc, depth = 0) {
    if (!text) return;
    if (depth > 3) {
      parent.appendChild(doc.createTextNode(text));
      return;
    }

    const re = new RegExp(INLINE_MD_RE.source, 'g');
    let lastIndex = 0;
    let match;

    while ((match = re.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)));
      }

      if (match[1] !== undefined) {
        const code = doc.createElement('code');
        code.className = 'hd-inline-code';
        code.textContent = match[1];
        parent.appendChild(code);
      } else if (match[2] !== undefined) {
        const strong = doc.createElement('strong');
        const em = doc.createElement('em');
        appendFormattedInline(em, match[2], doc, depth + 1);
        strong.appendChild(em);
        parent.appendChild(strong);
      } else if (match[3] !== undefined || match[4] !== undefined) {
        const strong = doc.createElement('strong');
        appendFormattedInline(strong, match[3] ?? match[4], doc, depth + 1);
        parent.appendChild(strong);
      } else if (match[5] !== undefined || match[6] !== undefined) {
        const em = doc.createElement('em');
        appendFormattedInline(em, match[5] ?? match[6], doc, depth + 1);
        parent.appendChild(em);
      }

      lastIndex = re.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(doc.createTextNode(text.slice(lastIndex)));
    }
  }

  function normalizeLinePrefix(line) {
    return line
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*[-*]\s+/, '• ');
  }

  function renderRewrittenContent(container, text, isBlock, doc) {
    container.textContent = '';
    const trimmed = String(text || '').trim();
    if (!trimmed) return;

    const paragraphs = trimmed
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (isBlock && paragraphs.length > 1) {
      paragraphs.forEach((para, idx) => {
        const p = doc.createElement('span');
        p.className = 'hd-paragraph';
        const subLines = para.split('\n');
        subLines.forEach((subLine, sIdx) => {
          appendFormattedInline(p, normalizeLinePrefix(subLine), doc);
          if (sIdx < subLines.length - 1) {
            p.appendChild(doc.createElement('br'));
          }
        });
        container.appendChild(p);
        if (idx < paragraphs.length - 1) {
          container.appendChild(doc.createElement('br'));
        }
      });
      return;
    }

    const lines = trimmed.split('\n');
    lines.forEach((line, idx) => {
      appendFormattedInline(container, normalizeLinePrefix(line), doc);
      if (idx < lines.length - 1) {
        container.appendChild(doc.createElement('br'));
      }
    });
  }

  function createReplacer(doc = document) {
    const registry = new Map();
    let idCounter = 0;

    function canReplaceInPlace(range) {
      if (!range || range.collapsed) {
        return { replaceable: false, reason: 'collapsed' };
      }
      if (isEditableOrRestricted(range.startContainer) || isEditableOrRestricted(range.endContainer)) {
        return { replaceable: false, reason: 'editable-or-code' };
      }
      const startCell = findClosestTableCell(range.startContainer);
      const endCell = findClosestTableCell(range.endContainer);
      if (startCell !== endCell) {
        return { replaceable: false, reason: 'cross-table-cell' };
      }
      const ancestor = range.commonAncestorContainer;
      if (ancestor?.nodeType === 1 && TABLE_STRUCTURAL_TAGS.has(ancestor.tagName)) {
        return { replaceable: false, reason: 'table-structure' };
      }
      const existingStart =
        (range.startContainer.nodeType === 1
          ? range.startContainer
          : range.startContainer.parentElement
        )?.closest?.('.hd-replaced');
      const existingEnd =
        (range.endContainer.nodeType === 1
          ? range.endContainer
          : range.endContainer.parentElement
        )?.closest?.('.hd-replaced');
      if (existingStart || existingEnd) {
        return { replaceable: false, reason: 'already-replaced' };
      }
      return { replaceable: true, reason: null };
    }

    function createPendingReplacement(range, mode, originalText, callbacks = {}) {
      const check = canReplaceInPlace(range);
      if (!check.replaceable) {
        return { ok: false, reason: check.reason };
      }

      const id = `hd-${Date.now().toString(36)}-${++idCounter}`;
      let originalFragment;
      try {
        originalFragment = range.extractContents();
      } catch {
        return { ok: false, reason: 'extract-failed' };
      }

      const isBlock = containsBlockElement(originalFragment);

      // Avoid inserting a <div> directly inside an inline-only element like <p> or <a>
      const ancestorEl =
        range.commonAncestorContainer?.nodeType === 1
          ? range.commonAncestorContainer
          : range.commonAncestorContainer?.parentElement;
      const useBlockWrapper =
        isBlock && ancestorEl && !['P', 'A', 'SPAN', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(ancestorEl.tagName);

      const wrapper = doc.createElement(useBlockWrapper ? 'div' : 'span');
      wrapper.className = `hd-replaced hd-loading${useBlockWrapper ? ' hd-replaced-block' : ''}`;
      wrapper.dataset.hdId = id;
      wrapper.dataset.hdMode = mode;
      wrapper.dataset.hdState = 'loading';

      const textSlot = doc.createElement('span');
      textSlot.className = 'hd-replaced-text';
      textSlot.setAttribute('aria-live', 'polite');
      textSlot.setAttribute('aria-busy', 'true');
      textSlot.appendChild(cloneFragmentNodes(originalFragment));

      const indicatorGroup = doc.createElement('span');
      indicatorGroup.className = 'hd-indicator-group';
      indicatorGroup.setAttribute('contenteditable', 'false');

      const toggleBtn = doc.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'hd-indicator hd-indicator-loading';
      toggleBtn.textContent = mode === 'huh' ? 'Huh? thinking…' : 'Duh! distilling…';
      toggleBtn.title = 'Rewriting… click × to cancel';

      const cancelBtn = doc.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'hd-indicator-menu';
      cancelBtn.textContent = '×';
      cancelBtn.title = 'Cancel rewrite and restore original';
      cancelBtn.setAttribute('aria-label', 'Cancel rewrite');

      indicatorGroup.appendChild(toggleBtn);
      indicatorGroup.appendChild(cancelBtn);

      wrapper.appendChild(textSlot);
      wrapper.appendChild(indicatorGroup);

      try {
        range.insertNode(wrapper);
      } catch {
        // Put original nodes back if insertNode failed
        try {
          range.insertNode(originalFragment);
        } catch {
          // ignore
        }
        return { ok: false, reason: 'insert-failed' };
      }

      const entry = {
        id,
        mode,
        state: 'loading',
        isBlock: useBlockWrapper,
        originalText: String(originalText || '').trim(),
        rewrittenText: '',
        meta: null,
        originalFragment,
        wrapper,
        textSlot,
        indicatorGroup,
        toggleBtn,
        menuBtn: cancelBtn,
        cancelled: false
      };

      registry.set(id, entry);

      cancelBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (entry.state === 'loading') {
          entry.cancelled = true;
          restoreAndRemove(id);
          callbacks.onCancel?.(id);
        } else {
          callbacks.onOpenMenu?.(entry, cancelBtn);
        }
      });

      toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (entry.state === 'loading') return;
        toggleReplacement(id);
        callbacks.onToggle?.(entry);
      });

      return { ok: true, id, entry };
    }

    function setLoadingProgress(id, statusLabel) {
      const entry = registry.get(id);
      if (!entry || entry.state !== 'loading') return;
      entry.toggleBtn.textContent = statusLabel;
    }

    function setStreamingText(id, partialText) {
      const entry = registry.get(id);
      if (!entry || entry.cancelled || entry.state !== 'loading' || !entry.wrapper.isConnected) {
        return;
      }
      renderRewrittenContent(entry.textSlot, partialText, entry.isBlock, doc);
    }

    function applyRewrite(id, rewrittenText, meta = {}, newMode = null) {
      const entry = registry.get(id);
      if (!entry || entry.cancelled) return false;
      if (!entry.wrapper.isConnected) {
        registry.delete(id);
        return false;
      }

      if (newMode) {
        entry.mode = newMode;
        entry.wrapper.dataset.hdMode = newMode;
      }

      entry.rewrittenText = String(rewrittenText || '').trim();
      entry.meta = meta;
      entry.state = 'rewritten';

      entry.wrapper.classList.remove('hd-loading', 'hd-showing-original');
      entry.wrapper.dataset.hdState = 'rewritten';

      renderRewrittenContent(entry.textSlot, entry.rewrittenText, entry.isBlock, doc);
      entry.textSlot.setAttribute('aria-busy', 'false');

      const label = entry.mode === 'huh' ? 'Huh?' : 'Duh!';
      entry.toggleBtn.className = `hd-indicator hd-indicator-${entry.mode}`;
      entry.toggleBtn.textContent = label;
      entry.toggleBtn.setAttribute('aria-pressed', 'true');
      entry.toggleBtn.title = `Rewritten by ${label} (${meta.providerLabel || 'AI'}) — click to show original`;

      entry.menuBtn.textContent = '▾';
      entry.menuBtn.title = 'More options (switch mode, copy, restore)';
      entry.menuBtn.setAttribute('aria-label', 'More rewrite options');

      return true;
    }

    function setSwitchingMode(id, nextMode) {
      const entry = registry.get(id);
      if (!entry || !entry.wrapper.isConnected) return false;
      entry.mode = nextMode;
      entry.state = 'loading';
      entry.wrapper.dataset.hdMode = nextMode;
      entry.wrapper.dataset.hdState = 'loading';
      entry.wrapper.classList.add('hd-loading');
      entry.textSlot.setAttribute('aria-busy', 'true');
      entry.toggleBtn.className = 'hd-indicator hd-indicator-loading';
      entry.toggleBtn.textContent = nextMode === 'huh' ? 'Huh? …' : 'Duh! …';
      entry.menuBtn.textContent = '×';
      entry.menuBtn.title = 'Cancel';
      return true;
    }

    function toggleReplacement(id) {
      const entry = registry.get(id);
      if (!entry || entry.state === 'loading' || !entry.wrapper.isConnected) return null;

      if (entry.state === 'rewritten') {
        entry.state = 'original';
        entry.wrapper.dataset.hdState = 'original';
        entry.wrapper.classList.add('hd-showing-original');
        entry.textSlot.textContent = '';
        entry.textSlot.appendChild(cloneFragmentNodes(entry.originalFragment));
        entry.toggleBtn.textContent = 'Original';
        entry.toggleBtn.className = 'hd-indicator hd-indicator-original';
        entry.toggleBtn.setAttribute('aria-pressed', 'false');
        entry.toggleBtn.title = `Showing original text — click to show ${
          entry.mode === 'huh' ? 'Huh?' : 'Duh!'
        } rewrite`;
      } else {
        entry.state = 'rewritten';
        entry.wrapper.dataset.hdState = 'rewritten';
        entry.wrapper.classList.remove('hd-showing-original');
        renderRewrittenContent(entry.textSlot, entry.rewrittenText, entry.isBlock, doc);
        const label = entry.mode === 'huh' ? 'Huh?' : 'Duh!';
        entry.toggleBtn.textContent = label;
        entry.toggleBtn.className = `hd-indicator hd-indicator-${entry.mode}`;
        entry.toggleBtn.setAttribute('aria-pressed', 'true');
        entry.toggleBtn.title = `Rewritten by ${label} — click to show original`;
      }

      return entry.state;
    }

    function restoreAndRemove(id) {
      const entry = registry.get(id);
      if (!entry) return false;
      registry.delete(id);

      const wrapper = entry.wrapper;
      if (wrapper && wrapper.parentNode) {
        const parent = wrapper.parentNode;
        const restored = cloneFragmentNodes(entry.originalFragment);
        parent.insertBefore(restored, wrapper);
        parent.removeChild(wrapper);
        if (typeof parent.normalize === 'function') {
          parent.normalize();
        }
      }
      return true;
    }

    function restoreAll() {
      const ids = Array.from(registry.keys());
      let count = 0;
      for (const id of ids) {
        if (restoreAndRemove(id)) count++;
      }
      return count;
    }

    function getEntry(id) {
      return registry.get(id) || null;
    }

    function getStats() {
      let total = 0;
      let showingRewritten = 0;
      let showingOriginal = 0;
      for (const entry of registry.values()) {
        if (!entry.wrapper?.isConnected) {
          registry.delete(entry.id);
          continue;
        }
        total++;
        if (entry.state === 'rewritten') showingRewritten++;
        else if (entry.state === 'original') showingOriginal++;
      }
      return { total, showingRewritten, showingOriginal };
    }

    return {
      canReplaceInPlace,
      createPendingReplacement,
      setLoadingProgress,
      setStreamingText,
      applyRewrite,
      setSwitchingMode,
      toggleReplacement,
      restoreAndRemove,
      restoreAll,
      getEntry,
      getStats
    };
  }

  ns.createReplacer = createReplacer;
  ns.renderRewrittenContent = renderRewrittenContent;
})(typeof globalThis !== 'undefined' ? globalThis : window);
