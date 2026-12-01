(function (global) {
  'use strict';

  const ns = (global.__HUH_DUH__ = global.__HUH_DUH__ || {});

  const BLOCK_TAGS = new Set([
    'P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'LI', 'BLOCKQUOTE',
    'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TD', 'TH', 'DD', 'DT', 'FIGCAPTION'
  ]);

  const STRIP_SELECTOR = [
    'script',
    'style',
    'noscript',
    'template',
    'svg',
    'canvas',
    'iframe',
    'nav',
    'footer',
    'header[role="banner"]',
    '[aria-hidden="true"]',
    '#huh-duh-shadow-host',
    '.hd-indicator-group'
  ].join(',');

  function cleanWhitespace(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function sanitizeUrl(href) {
    try {
      const u = new URL(href);
      return `${u.origin}${u.pathname}`;
    } catch {
      return String(href || '').slice(0, 200);
    }
  }

  function closestBlock(node) {
    let cur = node?.nodeType === 1 ? node : node?.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (BLOCK_TAGS.has(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return cur || document.body;
  }

  function extractSurroundingText(range) {
    if (!range) return '';
    try {
      const startBlock = closestBlock(range.startContainer);
      const endBlock = closestBlock(range.endContainer);
      const chunks = [];

      let prev = startBlock?.previousElementSibling;
      let prevCount = 0;
      const before = [];
      while (prev && prevCount < 2) {
        const t = cleanWhitespace(prev.innerText || prev.textContent);
        if (t && t.length > 15) {
          before.unshift(t);
          prevCount++;
        }
        prev = prev.previousElementSibling;
      }
      chunks.push(...before);

      const currentText = cleanWhitespace(startBlock?.innerText || startBlock?.textContent || '');
      if (currentText) chunks.push(currentText);
      if (endBlock && endBlock !== startBlock) {
        const endText = cleanWhitespace(endBlock.innerText || endBlock.textContent || '');
        if (endText) chunks.push(endText);
      }

      let next = endBlock?.nextElementSibling;
      let nextCount = 0;
      while (next && nextCount < 2) {
        const t = cleanWhitespace(next.innerText || next.textContent);
        if (t && t.length > 15) {
          chunks.push(t);
          nextCount++;
        }
        next = next.nextElementSibling;
      }

      return cleanWhitespace(chunks.join('\n\n'));
    } catch {
      return '';
    }
  }

  function extractMainPageText(doc = document) {
    const root =
      doc.querySelector('article') ||
      doc.querySelector('main') ||
      doc.querySelector('[role="main"]') ||
      doc.body;

    if (!root) return '';

    const clone = root.cloneNode(true);
    if (clone.querySelectorAll) {
      clone.querySelectorAll(STRIP_SELECTOR).forEach((el) => el.remove());
    }

    const raw = clone.innerText || clone.textContent || '';
    return cleanWhitespace(raw);
  }

  function extractHeadings(doc = document) {
    const nodes = doc.querySelectorAll('h1, h2, h3');
    const out = [];
    for (const h of nodes) {
      if (h.closest('#huh-duh-shadow-host')) continue;
      const text = cleanWhitespace(h.innerText || h.textContent);
      if (text && text.length <= 160) {
        out.push(text);
        if (out.length >= 20) break;
      }
    }
    return out;
  }

  function extractPageContext(range, doc = document) {
    const descMeta =
      doc.querySelector('meta[name="description"]')?.getAttribute('content') ||
      doc.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
      '';

    return {
      title: cleanWhitespace(doc.title || ''),
      url: sanitizeUrl(doc.location?.href || ''),
      description: cleanWhitespace(descMeta),
      headings: extractHeadings(doc),
      surroundingText: extractSurroundingText(range),
      pageText: extractMainPageText(doc)
    };
  }

  ns.contextExtractor = {
    extractPageContext,
    extractMainPageText,
    extractHeadings,
    extractSurroundingText
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
