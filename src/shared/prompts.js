import { MODES } from './constants.js';

const HUH_STYLE_INSTRUCTIONS = {
  eli5: 'Write in the spirit of r/explainlikeimfive: warm, clear, approachable prose aimed at a smart layperson (not condescending baby talk). Unpack jargon and add brief helpful background so the passage makes intuitive sense.',
  plain: 'Use crisp, plain everyday English. Define any technical terms inline and spell out implied assumptions without using extended analogies.',
  analogy: 'Use plain language paired with one concrete everyday analogy that accurately illuminates the core mechanism without distorting the facts.'
};

const DUH_STYLE_INSTRUCTIONS = {
  crisp: 'Write a tight, high-signal, expert-level summary in clean prose (typically 1–3 concise sentences, much shorter than the original).',
  bullets: 'Distill into ultra-concise bullet points (using "• " prefix) capturing only the core facts, mechanisms, and caveats.',
  headline: 'Compress to the single densest, sharpest takeaway sentence possible while keeping exact accuracy.'
};

/**
 * Builds system and user prompts for "Huh?" or "Duh!" modes.
 * Always enforces strict factual accuracy and leverages full-page context.
 */
export function buildRewritePrompts({
  mode,
  selectedText,
  formattedContext,
  huhStyle = 'eli5',
  duhStyle = 'crisp'
}) {
  const cleanSelected = String(selectedText || '').trim();
  if (!cleanSelected) {
    throw new Error('Selected text is empty.');
  }

  const isHuh = mode === MODES.HUH;
  const isDuh = mode === MODES.DUH;
  if (!isHuh && !isDuh) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const accuracyBlock = [
    'NON-NEGOTIABLE ACCURACY RULES:',
    '1. Preserve every factual claim, number, date, direction of causality, and important qualifier accurately.',
    '2. Never invent statistics, quotes, citations, or claims not supported by the selected text, the surrounding page context, or well-established general definitions of terms.',
    '3. Resolve pronouns, acronyms, and domain references using the full page context so the rewrite fits seamlessly into the article.',
    '4. Output ONLY the rewritten text ready to replace the selected passage in-place on the webpage. Do NOT add meta-commentary, preamble (no "Here is...", "Sure!", "In simple terms:"), Markdown headings (#), code fences, or surrounding quotation marks. Use formatting sparingly (italics only for genuine emphasis or math variables like *n* or *t*).'
  ].join('\n');

  let systemPrompt;
  if (isHuh) {
    const styleGuide = HUH_STYLE_INSTRUCTIONS[huhStyle] || HUH_STYLE_INSTRUCTIONS.eli5;
    systemPrompt = [
      'You are "Huh?", an expert explainer embedded in a web browser.',
      'Your job is to rewrite a selected passage from a webpage so someone WITHOUT the domain background can immediately understand it.',
      '',
      'STYLE & GOALS:',
      `- ${styleGuide}`,
      '- Supply the missing background context needed to grasp WHY this passage matters in the context of the full page.',
      '- Translate dense jargon, acronyms, or opaque phrasing into clear everyday concepts (keeping key technical terms in parentheses only when helpful for reading the rest of the page).',
      '- Keep the rewrite focused, readable, and naturally proportioned to sit in-place inside the document.',
      '',
      accuracyBlock
    ].join('\n');
  } else {
    const styleGuide = DUH_STYLE_INSTRUCTIONS[duhStyle] || DUH_STYLE_INSTRUCTIONS.crisp;
    systemPrompt = [
      'You are "Duh!", a razor-sharp technical editor embedded in a web browser.',
      'Your job is to summarize a selected passage from a webpage for a reader who ALREADY knows the background and wants zero hand-holding.',
      '',
      'STYLE & GOALS:',
      `- ${styleGuide}`,
      '- Cut introductory fluff, obvious definitions, repetitive caveats, and basic background explanations.',
      '- Retain precise domain terminology, concrete figures, mechanisms, exceptions, and causal relationships.',
      '- Aim to be significantly shorter and denser than the original text.',
      '',
      accuracyBlock
    ].join('\n');
  }

  const userParts = [];
  if (formattedContext && formattedContext.trim()) {
    userParts.push('=== FULL PAGE CONTEXT (for reference & disambiguation only — do NOT rewrite the whole page) ===');
    userParts.push(formattedContext.trim());
    userParts.push('');
  }

  userParts.push(
    isHuh
      ? '=== SELECTED TEXT TO REWRITE ("Huh?" — simpler + helpful background) ==='
      : '=== SELECTED TEXT TO SUMMARIZE ("Duh!" — concise for knowledgeable reader) ==='
  );
  userParts.push(cleanSelected);
  userParts.push('');
  userParts.push(
    isHuh
      ? 'Rewrite ONLY the selected text above so a newcomer understands it effortlessly while preserving full factual accuracy:'
      : 'Summarize ONLY the selected text above concisely for someone who already knows the background, preserving full factual accuracy:'
  );

  return {
    systemPrompt,
    userPrompt: userParts.join('\n')
  };
}

/**
 * Cleans occasional LLM wrapper artifacts (leading preamble, wrapping quotes/code fences)
 * while preserving the genuine rewritten prose.
 */
export function sanitizeRewriteOutput(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return '';
  }

  let text = rawText.trim();

  // Strip wrapping markdown code fence if the whole output was fenced
  const fenceMatch = text.match(/^```(?:\w+)?\s*\n([\s\S]*?)\n```$/);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }

  // Strip common chatty single-line preambles (e.g. "Here is the simplified version:\n")
  text = text.replace(
    /^(?:here(?:'s| is)\s+(?:the\s+|a\s+)?(?:simplified|rewritten|concise|summarized|eli5|clearer|shorter)[^:\n]{0,60}:\s*\n+)/i,
    ''
  );
  text = text.replace(/^(?:sure[!,.]?\s+(?:here(?:'s| is)[^:\n]{0,60}:\s*\n+))/i, '');

  // Strip wrapping quotes ONLY if the entire output starts and ends with matching quotes
  if (
    (text.startsWith('"') && text.endsWith('"') && text.indexOf('"', 1) === text.length - 1) ||
    (text.startsWith('“') && text.endsWith('”') && text.indexOf('”', 1) === text.length - 1)
  ) {
    text = text.slice(1, -1).trim();
  }

  return text;
}
