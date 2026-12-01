import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES } from '../src/shared/constants.js';
import { buildRewritePrompts, sanitizeRewriteOutput } from '../src/shared/prompts.js';

test('buildRewritePrompts generates ELI5-inspired Huh? prompt with accuracy rules and context', () => {
  const { systemPrompt, userPrompt } = buildRewritePrompts({
    mode: MODES.HUH,
    selectedText: 'Syndrome measurements detect bit-flip errors without collapsing superposition.',
    formattedContext: 'Title: Quantum Error Correction\nPage Content: Logical qubits use surface codes.',
    huhStyle: 'eli5'
  });

  assert.match(systemPrompt, /explainlikeimfive/i);
  assert.match(systemPrompt, /NON-NEGOTIABLE ACCURACY RULES/);
  assert.match(systemPrompt, /Preserve every factual claim/i);
  assert.match(userPrompt, /FULL PAGE CONTEXT/);
  assert.match(userPrompt, /Quantum Error Correction/);
  assert.match(userPrompt, /Syndrome measurements detect bit-flip errors/);
});

test('buildRewritePrompts generates concise expert Duh! prompt', () => {
  const { systemPrompt, userPrompt } = buildRewritePrompts({
    mode: MODES.DUH,
    selectedText: 'A long verbose explanation of HTTP caching headers.',
    formattedContext: 'Title: Web Caching Basics',
    duhStyle: 'bullets'
  });

  assert.match(systemPrompt, /ALREADY knows the background/i);
  assert.match(systemPrompt, /bullet points/i);
  assert.match(systemPrompt, /NON-NEGOTIABLE ACCURACY RULES/);
  assert.match(userPrompt, /Summarize ONLY the selected text/i);
});

test('buildRewritePrompts rejects empty selection or unknown mode', () => {
  assert.throws(() => buildRewritePrompts({ mode: MODES.HUH, selectedText: '   ' }), /empty/i);
  assert.throws(
    () => buildRewritePrompts({ mode: 'invalid', selectedText: 'hello world' }),
    /unsupported mode/i
  );
});

test('sanitizeRewriteOutput strips chatty preambles, fences, and wrapping quotes', () => {
  assert.equal(
    sanitizeRewriteOutput('Here is the simplified version:\n\nPlants turn light into food.'),
    'Plants turn light into food.'
  );
  assert.equal(
    sanitizeRewriteOutput('```text\nCache headers avoid redundant downloads.\n```'),
    'Cache headers avoid redundant downloads.'
  );
  assert.equal(
    sanitizeRewriteOutput('"Exact quote wrapped output."'),
    'Exact quote wrapped output.'
  );
  // Internal quotes must NOT be stripped
  assert.equal(
    sanitizeRewriteOutput('"Short" and "sweet" stay intact.'),
    '"Short" and "sweet" stay intact.'
  );
});
