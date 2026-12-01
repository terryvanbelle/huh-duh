/**
 * Normalizes whitespace in extracted text while preserving paragraph breaks.
 */
export function normalizePageText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Truncates text cleanly near a sentence or word boundary.
 */
export function smartTruncate(text, maxChars, { fromEnd = false } = {}) {
  if (!text || text.length <= maxChars) return text || '';
  if (maxChars <= 20) return text.slice(0, maxChars);

  if (fromEnd) {
    const slice = text.slice(text.length - maxChars);
    const firstSpace = slice.indexOf(' ');
    return '…' + (firstSpace > 0 && firstSpace < 60 ? slice.slice(firstSpace + 1) : slice);
  }

  const slice = text.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('. '), slice.lastIndexOf(' '));
  const cut = lastBreak > maxChars * 0.7 ? slice.slice(0, lastBreak + 1) : slice;
  return cut.trimEnd() + '…';
}

/**
 * Formats extracted page context within a target character budget, prioritizing:
 * 1. Page metadata (title, URL path, description)
 * 2. Headings outline
 * 3. Immediate surrounding context around the selection
 * 4. Full-page body (head + window around selection + tail if very long)
 */
export function formatPageContext(pageContext, selectedText, maxChars = 12000) {
  if (!pageContext || typeof pageContext !== 'object') {
    return '';
  }

  const sections = [];
  const headerLines = [];

  if (pageContext.title) {
    headerLines.push(`Title: ${normalizePageText(pageContext.title).slice(0, 200)}`);
  }
  if (pageContext.url) {
    headerLines.push(`URL: ${String(pageContext.url).slice(0, 220)}`);
  }
  if (pageContext.description) {
    headerLines.push(`Summary: ${smartTruncate(normalizePageText(pageContext.description), 300)}`);
  }

  if (headerLines.length) {
    sections.push(headerLines.join('\n'));
  }

  if (Array.isArray(pageContext.headings) && pageContext.headings.length > 0) {
    const cleanHeadings = pageContext.headings
      .map((h) => normalizePageText(h))
      .filter(Boolean)
      .slice(0, 18);
    if (cleanHeadings.length) {
      sections.push(`Section Outline:\n- ${cleanHeadings.join('\n- ')}`);
    }
  }

  const surrounding = normalizePageText(pageContext.surroundingText || '');
  const fullText = normalizePageText(pageContext.pageText || '');
  const cleanSelection = normalizePageText(selectedText || '');

  const usedSoFar = sections.join('\n\n').length;
  const remaining = Math.max(400, maxChars - usedSoFar);

  if (surrounding) {
    const surroundingBudget = Math.min(surrounding.length, Math.floor(remaining * 0.35));
    sections.push(`Immediate Surrounding Context:\n${smartTruncate(surrounding, surroundingBudget)}`);
  }

  const afterSurroundingRemaining = Math.max(250, maxChars - sections.join('\n\n').length - 40);

  if (fullText) {
    let bodyChunk;
    if (fullText.length <= afterSurroundingRemaining) {
      bodyChunk = fullText;
    } else {
      // Try to center part of the budget around where the selection appears in the full document
      const needle = cleanSelection.slice(0, 80);
      const matchIdx = needle ? fullText.indexOf(needle) : -1;

      if (matchIdx >= 0) {
        const introBudget = Math.floor(afterSurroundingRemaining * 0.3);
        const localBudget = Math.floor(afterSurroundingRemaining * 0.5);
        const tailBudget = Math.max(150, afterSurroundingRemaining - introBudget - localBudget);

        const intro = smartTruncate(fullText, introBudget);
        const localStart = Math.max(0, matchIdx - Math.floor(localBudget * 0.5));
        const localEnd = Math.min(fullText.length, localStart + localBudget);
        const localSlice = fullText.slice(localStart, localEnd).trim();
        const tail = smartTruncate(fullText, tailBudget, { fromEnd: true });

        const pieces = [intro];
        if (localStart > introBudget * 0.75) {
          pieces.push('[...]\n' + localSlice);
        }
        if (localEnd < fullText.length - tailBudget * 0.75) {
          pieces.push('[...]\n' + tail);
        }
        bodyChunk = pieces.join('\n\n');
      } else {
        const headBudget = Math.floor(afterSurroundingRemaining * 0.7);
        const tailBudget = afterSurroundingRemaining - headBudget;
        bodyChunk =
          smartTruncate(fullText, headBudget) +
          '\n\n[...]\n\n' +
          smartTruncate(fullText, tailBudget, { fromEnd: true });
      }
    }

    sections.push(`Page Content:\n${bodyChunk}`);
  }

  return sections.join('\n\n').trim();
}
