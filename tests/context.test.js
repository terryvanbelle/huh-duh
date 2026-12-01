import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPageContext, normalizePageText, smartTruncate } from '../src/shared/context.js';

test('normalizePageText collapses excessive blank lines and spaces', () => {
  const raw = '  Hello   world \r\n\r\n\r\n\r\n   Second\t\tparagraph  ';
  assert.equal(normalizePageText(raw), 'Hello world\n\nSecond paragraph');
});

test('smartTruncate preserves word boundaries when cutting long text', () => {
  const text = 'Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda.';
  const cut = smartTruncate(text, 30);
  assert.ok(cut.endsWith('…'));
  assert.ok(cut.length <= 32);
  assert.ok(!cut.includes('epsil…'));
});

test('formatPageContext includes metadata, outline, surrounding text, and stays within budget', () => {
  const longIntro = 'Introductory context paragraph. '.repeat(80);
  const target = 'TARGET_SENTENCE_ABOUT_SURFACE_CODES_AND_SYNDROMES';
  const longTail = 'Concluding remarks on scalability. '.repeat(80);

  const formatted = formatPageContext(
    {
      title: 'Fault-Tolerant Quantum Computing',
      url: 'https://example.org/quantum',
      description: 'Overview of logical qubits.',
      headings: ['Introduction', 'Surface Codes', 'Scaling Outlook'],
      surroundingText: `Before paragraph. ${target} After paragraph.`,
      pageText: `${longIntro}\n\n${target}\n\n${longTail}`
    },
    target,
    2000
  );

  assert.match(formatted, /Title: Fault-Tolerant Quantum Computing/);
  assert.match(formatted, /Section Outline:/);
  assert.match(formatted, /Surface Codes/);
  assert.match(formatted, /Immediate Surrounding Context:/);
  assert.match(formatted, /TARGET_SENTENCE_ABOUT_SURFACE_CODES_AND_SYNDROMES/);
  assert.ok(formatted.length <= 2400, `Expected budgeted context, got ${formatted.length} chars`);
});
