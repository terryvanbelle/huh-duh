import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { DEFAULT_SETTINGS, MODES, PROVIDERS, getContextBudgetForProvider } from '../src/shared/constants.js';
import { formatPageContext } from '../src/shared/context.js';
import { buildRewritePrompts, sanitizeRewriteOutput } from '../src/shared/prompts.js';
import { generateRewrite } from '../src/background/providers.js';

/**
 * Stubbed Wikipedia HTML page fixture (simulates a fetched webpage without any live network calls).
 */
const STUBBED_WIKI_PAGE = {
  url: 'https://en.wikipedia.org/wiki/Student%27s_t-test',
  title: "Student's t-test - Wikipedia",
  description: 'Statistical hypothesis test where the test statistic follows a Student t-distribution.',
  headings: ["Student's t-test", 'History', 'Assumptions', 'Calculations'],
  surroundingText:
    "The t-test is any statistical hypothesis test in which the test statistic follows a Student's t-distribution under the null hypothesis. Most t-test statistics have the form t = Z / s.",
  pageText: [
    "The t-test is any statistical hypothesis test in which the test statistic follows a Student's t-distribution under the null hypothesis.",
    'It is most commonly applied when the test statistic would follow a normal distribution if the value of a scaling term in the test statistic were known.',
    'When the scaling term is unknown and is replaced by an estimate based on the data, the test statistics follow a Student t distribution with n - 1 degrees of freedom.'
  ].join('\n\n')
};

function createJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

/**
 * Minimal DOM + replacer harness so Node E2E tests exercise the real replacer.js end-to-end.
 */
function createDomHarness() {
  class Node {
    constructor(nodeType, doc) {
      this.nodeType = nodeType;
      this.ownerDocument = doc;
      this.parentNode = null;
      this.childNodes = [];
    }
    get parentElement() {
      return this.parentNode?.nodeType === 1 ? this.parentNode : null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument.body) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    appendChild(child) {
      if (child.nodeType === 11) {
        for (const c of [...child.childNodes]) this.appendChild(c);
        return child;
      }
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.nodeType === 11) {
        for (const c of [...newNode.childNodes]) this.insertBefore(c, refNode);
        return newNode;
      }
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) this.childNodes.push(newNode);
      else this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx !== -1) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    normalize() {}
    get textContent() {
      if (this.nodeType === 3) return this.data;
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      if (this.nodeType === 3) {
        this.data = String(val);
        return;
      }
      this.childNodes.forEach((c) => (c.parentNode = null));
      this.childNodes = [];
      if (val !== '') this.appendChild(this.ownerDocument.createTextNode(String(val)));
    }
  }

  class Text extends Node {
    constructor(data, doc) {
      super(3, doc);
      this.data = String(data);
    }
    cloneNode() {
      return new Text(this.data, this.ownerDocument);
    }
  }

  class DocumentFragment extends Node {
    constructor(doc) {
      super(11, doc);
    }
    cloneNode(deep) {
      const copy = new DocumentFragment(this.ownerDocument);
      if (deep) for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
      return copy;
    }
  }

  class Element extends Node {
    constructor(tagName, doc) {
      super(1, doc);
      this.tagName = tagName.toUpperCase();
      this.dataset = {};
      this.attributes = {};
      this.listeners = {};
      this.isContentEditable = false;
      this._classes = new Set();
      this.classList = {
        add: (...names) => names.forEach((n) => this._classes.add(n)),
        remove: (...names) => names.forEach((n) => this._classes.delete(n)),
        contains: (n) => this._classes.has(n)
      };
    }
    get className() {
      return Array.from(this._classes).join(' ');
    }
    set className(val) {
      this._classes = new Set(String(val).split(/\s+/).filter(Boolean));
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    }
    getAttribute(k) {
      return this.attributes[k] ?? null;
    }
    addEventListener(type, fn) {
      (this.listeners[type] = this.listeners[type] || []).push(fn);
    }
    click() {
      for (const fn of this.listeners.click || []) fn({ preventDefault() {}, stopPropagation() {} });
    }
    closest(selector) {
      let cur = this;
      while (cur?.nodeType === 1) {
        if (selector === '.hd-replaced' && cur.classList.contains('hd-replaced')) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    cloneNode(deep) {
      const copy = new Element(this.tagName, this.ownerDocument);
      copy.className = this.className;
      copy.dataset = { ...this.dataset };
      copy.attributes = { ...this.attributes };
      if (deep) for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
      return copy;
    }
  }

  const doc = {
    body: null,
    createElement: (tag) => new Element(tag, doc),
    createTextNode: (text) => new Text(text, doc),
    createDocumentFragment: () => new DocumentFragment(doc)
  };
  doc.body = new Element('body', doc);

  const replacerSrc = fs.readFileSync(path.resolve('src/content/replacer.js'), 'utf8');
  const builtinSrc = fs.readFileSync(path.resolve('src/content/builtin-ai.js'), 'utf8');
  const sandbox = { globalThis: {}, console };
  sandbox.window = sandbox.globalThis;
  vm.runInNewContext(replacerSrc, sandbox);
  vm.runInNewContext(builtinSrc, sandbox);

  const replacer = sandbox.globalThis.__HUH_DUH__.createReplacer(doc);
  const builtinAI = sandbox.globalThis.__HUH_DUH__.builtinAI;

  function makeRange(parent, childNode) {
    return {
      collapsed: false,
      startContainer: childNode,
      endContainer: childNode,
      commonAncestorContainer: parent,
      extractContents() {
        const frag = doc.createDocumentFragment();
        frag.appendChild(childNode);
        return frag;
      },
      insertNode(node) {
        parent.appendChild(node);
      }
    };
  }

  return { doc, replacer, builtinAI, sandbox, makeRange };
}

test('E2E: stubbed page + stubbed LanguageModel streaming -> Huh? formatted in-place -> toggle -> restore', async () => {
  const { doc, replacer, builtinAI, sandbox, makeRange } = createDomHarness();
  const lmCalls = [];

  sandbox.globalThis.LanguageModel = {
    async availability(opts) {
      lmCalls.push({ op: 'availability', opts });
      return 'available';
    },
    async params() {
      return { defaultTopK: 3, maxTopK: 128, defaultTemperature: 1, maxTemperature: 2 };
    },
    async create(opts) {
      lmCalls.push({ op: 'create', opts });
      return {
        promptStreaming(input) {
          lmCalls.push({ op: 'promptStreaming', input });
          const chunks = [
            'A *t*-test compares two groups ',
            'of size *n* to see if the gap is **real**.'
          ];
          return {
            async *[Symbol.asyncIterator]() {
              for (const c of chunks) yield c;
            }
          };
        },
        destroy() {
          lmCalls.push({ op: 'destroy' });
        }
      };
    }
  };

  const p = doc.createElement('p');
  const orig = doc.createElement('span');
  orig.textContent =
    "The t-test is any statistical hypothesis test in which the test statistic follows a Student's t-distribution.";
  p.appendChild(orig);
  doc.body.appendChild(p);

  // 1. Start in-place pending replacement
  const pending = replacer.createPendingReplacement(makeRange(p, orig), MODES.HUH, orig.textContent);
  assert.equal(pending.ok, true);
  assert.equal(pending.entry.textSlot.getAttribute('aria-busy'), 'true');

  // 2. Build real prompts with stubbed Wikipedia page context
  const formattedContext = formatPageContext(
    STUBBED_WIKI_PAGE,
    orig.textContent,
    getContextBudgetForProvider(PROVIDERS.CHROME_BUILTIN)
  );
  const prompts = buildRewritePrompts({
    mode: MODES.HUH,
    selectedText: orig.textContent,
    formattedContext
  });

  // 3. Stream from stubbed Built-in AI straight into DOM
  const streamedSnapshots = [];
  const aiRes = await builtinAI.runWithPrompts({
    ...prompts,
    onPartialText: (partial) => {
      streamedSnapshots.push(partial);
      replacer.setStreamingText(pending.id, partial);
    }
  });

  // 4. Apply sanitized final rewrite
  replacer.applyRewrite(pending.id, sanitizeRewriteOutput(aiRes.text), {
    providerLabel: aiRes.providerLabel,
    model: aiRes.model
  });

  assert.equal(streamedSnapshots.length, 2);
  assert.equal(pending.entry.wrapper.dataset.hdState, 'rewritten');
  assert.equal(pending.entry.textSlot.getAttribute('aria-busy'), 'false');

  // Verify real <em> and <strong> elements (no raw asterisks)
  const formattedTags = pending.entry.textSlot.childNodes
    .filter((n) => n.nodeType === 1)
    .map((n) => `${n.tagName}:${n.textContent}`);
  assert.deepEqual(formattedTags, ['EM:t', 'EM:n', 'STRONG:real']);
  assert.ok(!pending.entry.textSlot.textContent.includes('*'));

  // Verify full stubbed page context was passed to LanguageModel
  const promptCall = lmCalls.find((c) => c.op === 'promptStreaming');
  assert.match(promptCall.input, /Student's t-test - Wikipedia/);
  assert.match(promptCall.input, /degrees of freedom/);

  // 5. Toggle to original & restore completely
  pending.entry.toggleBtn.click();
  assert.equal(pending.entry.wrapper.dataset.hdState, 'original');
  assert.equal(pending.entry.textSlot.textContent, orig.textContent);

  assert.equal(replacer.restoreAll(), 1);
  assert.equal(p.textContent, orig.textContent);
});

test('E2E: stubbed page fetch + Smart Free Auto cloud fallback (429 -> 200) -> Duh! rewrite', async () => {
  const { doc, replacer, makeRange } = createDomHarness();
  const fetchCalls = [];

  const stubbedFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    fetchCalls.push({ url, headers: init.headers, body });
    if (url.includes('api.llm7.io')) {
      return createJsonResponse({ error: { message: 'Too many requests' } }, 429);
    }
    return createJsonResponse({
      choices: [
        {
          message: {
            content: 'Here is the concise summary:\n\nUse `t = Z / s` with *n* - 1 degrees of freedom.'
          }
        }
      ]
    });
  };

  const p = doc.createElement('p');
  const txt = doc.createTextNode('Verbose paragraph explaining sample standard deviation estimation.');
  p.appendChild(txt);
  doc.body.appendChild(p);

  const pending = replacer.createPendingReplacement(makeRange(p, txt), MODES.DUH, txt.textContent);
  assert.equal(pending.ok, true);

  const res = await generateRewrite({
    mode: MODES.DUH,
    selectedText: txt.textContent,
    pageContext: STUBBED_WIKI_PAGE,
    settings: { ...DEFAULT_SETTINGS, provider: PROVIDERS.FREE_AUTO },
    builtinRunner: async () => {
      throw new Error('LanguageModel unavailable');
    },
    fetchImpl: stubbedFetch
  });

  replacer.applyRewrite(pending.id, res.text, {
    providerLabel: res.providerLabel,
    model: res.model
  });

  assert.equal(fetchCalls.length, 2);
  assert.match(fetchCalls[0].url, /api\.llm7\.io/);
  assert.match(fetchCalls[1].url, /text\.pollinations\.ai/);
  assert.match(fetchCalls[1].body.messages[0].content, /ALREADY knows the background/i);
  assert.match(fetchCalls[1].body.messages[1].content, /Student's t-test/);

  // Preamble stripped & inline code/italics rendered as real elements
  assert.equal(
    pending.entry.textSlot.textContent,
    'Use t = Z / s with n - 1 degrees of freedom.'
  );
  const tags = pending.entry.textSlot.childNodes
    .filter((n) => n.nodeType === 1)
    .map((n) => `${n.tagName}:${n.textContent}`);
  assert.deepEqual(tags, ['CODE:t = Z / s', 'EM:n']);
});

test('E2E: provider outage rolls back pending replacement cleanly', async () => {
  const { doc, replacer, makeRange } = createDomHarness();

  const p = doc.createElement('p');
  const orig = doc.createElement('strong');
  orig.textContent = 'Critical original text';
  p.appendChild(orig);
  doc.body.appendChild(p);

  const pending = replacer.createPendingReplacement(makeRange(p, orig), MODES.HUH, orig.textContent);
  assert.equal(pending.ok, true);

  await assert.rejects(
    () =>
      generateRewrite({
        mode: MODES.HUH,
        selectedText: orig.textContent,
        pageContext: STUBBED_WIKI_PAGE,
        settings: { ...DEFAULT_SETTINGS, provider: PROVIDERS.FREE_AUTO },
        builtinRunner: async () => {
          throw new Error('unavailable');
        },
        fetchImpl: async () => createJsonResponse({ error: { message: 'Down' } }, 503)
      }),
    /temporarily unavailable/i
  );

  // Rollback restores exact original DOM
  replacer.restoreAndRemove(pending.id);
  assert.equal(p.childNodes.length, 1);
  assert.equal(p.childNodes[0].tagName, 'STRONG');
  assert.equal(p.textContent, 'Critical original text');
});
