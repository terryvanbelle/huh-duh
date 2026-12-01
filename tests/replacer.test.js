import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

/**
 * Minimal DOM harness for testing replacer.js in pure Node without external deps.
 */
function createMiniDom() {
  class Node {
    constructor(nodeType, ownerDocument) {
      this.nodeType = nodeType;
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.childNodes = [];
    }
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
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
        const items = [...child.childNodes];
        for (const item of items) this.appendChild(item);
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
        const items = [...newNode.childNodes];
        for (const item of items) this.insertBefore(item, refNode);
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
      if (val !== '') {
        this.appendChild(this.ownerDocument.createTextNode(String(val)));
      }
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
      if (deep) {
        for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
      }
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
      for (const fn of this.listeners.click || []) {
        fn({ preventDefault() {}, stopPropagation() {} });
      }
    }
    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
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
      if (deep) {
        for (const c of this.childNodes) copy.appendChild(c.cloneNode(true));
      }
      return copy;
    }
  }

  const doc = {
    body: null,
    createElement(tag) {
      return new Element(tag, doc);
    },
    createTextNode(text) {
      return new Text(text, doc);
    },
    createDocumentFragment() {
      return new DocumentFragment(doc);
    }
  };
  doc.body = new Element('body', doc);

  function createRangeForNode(parent, childNode) {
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

  return { doc, createRangeForNode };
}

function loadReplacerFactory() {
  const src = fs.readFileSync(
    path.resolve('src/content/replacer.js'),
    'utf8'
  );
  const sandbox = { globalThis: {} };
  sandbox.window = sandbox.globalThis;
  vm.runInNewContext(src, sandbox);
  return sandbox.globalThis.__HUH_DUH__.createReplacer;
}

test('replacer replaces in-place, toggles original <-> rewritten, and restores cleanly', () => {
  const createReplacer = loadReplacerFactory();
  const { doc, createRangeForNode } = createMiniDom();
  const replacer = createReplacer(doc);

  const p = doc.createElement('p');
  const originalSpan = doc.createElement('em');
  originalSpan.textContent = 'Complex jargon passage';
  p.appendChild(originalSpan);
  doc.body.appendChild(p);

  const range = createRangeForNode(p, originalSpan);
  const pending = replacer.createPendingReplacement(range, 'huh', 'Complex jargon passage');
  assert.equal(pending.ok, true);
  assert.equal(pending.entry.wrapper.dataset.hdState, 'loading');
  assert.equal(pending.entry.textSlot.getAttribute('aria-live'), 'polite');
  assert.equal(pending.entry.textSlot.getAttribute('aria-busy'), 'true');

  replacer.applyRewrite(pending.id, 'Simple everyday explanation.', {
    providerLabel: 'Chrome Built-in AI (Free)',
    model: 'gemini-nano'
  });

  assert.equal(pending.entry.wrapper.dataset.hdState, 'rewritten');
  assert.equal(pending.entry.textSlot.getAttribute('aria-busy'), 'false');
  assert.equal(pending.entry.textSlot.textContent, 'Simple everyday explanation.');
  assert.equal(pending.entry.toggleBtn.textContent, 'Huh?');
  assert.deepEqual(replacer.getStats(), { total: 1, showingRewritten: 1, showingOriginal: 0 });

  // Clicking the indicator pill toggles back to exact original DOM
  pending.entry.toggleBtn.click();
  assert.equal(pending.entry.wrapper.dataset.hdState, 'original');
  assert.equal(pending.entry.textSlot.textContent, 'Complex jargon passage');
  assert.equal(pending.entry.textSlot.childNodes[0].tagName, 'EM');
  assert.equal(pending.entry.toggleBtn.textContent, 'Original');

  // Clicking again toggles back to rewritten text
  pending.entry.toggleBtn.click();
  assert.equal(pending.entry.wrapper.dataset.hdState, 'rewritten');
  assert.equal(pending.entry.textSlot.textContent, 'Simple everyday explanation.');

  // Restore all unwraps back to untouched original DOM
  const restored = replacer.restoreAll();
  assert.equal(restored, 1);
  assert.equal(p.childNodes.length, 1);
  assert.equal(p.childNodes[0].tagName, 'EM');
  assert.equal(p.textContent, 'Complex jargon passage');
  assert.deepEqual(replacer.getStats(), { total: 0, showingRewritten: 0, showingOriginal: 0 });
});

test('replacer rejects editable elements and cross-table-cell selections cleanly', () => {
  const createReplacer = loadReplacerFactory();
  const { doc } = createMiniDom();
  const replacer = createReplacer(doc);

  const textarea = doc.createElement('textarea');
  const txt = doc.createTextNode('Editable text');
  textarea.appendChild(txt);
  doc.body.appendChild(textarea);

  const editableCheck = replacer.canReplaceInPlace({
    collapsed: false,
    startContainer: txt,
    endContainer: txt,
    commonAncestorContainer: textarea
  });
  assert.equal(editableCheck.replaceable, false);
  assert.equal(editableCheck.reason, 'editable-or-code');

  const tr = doc.createElement('tr');
  const td1 = doc.createElement('td');
  const td2 = doc.createElement('td');
  const t1 = doc.createTextNode('A');
  const t2 = doc.createTextNode('B');
  td1.appendChild(t1);
  td2.appendChild(t2);
  tr.appendChild(td1);
  tr.appendChild(td2);
  doc.body.appendChild(tr);

  const tableCheck = replacer.canReplaceInPlace({
    collapsed: false,
    startContainer: t1,
    endContainer: t2,
    commonAncestorContainer: tr
  });
  assert.equal(tableCheck.replaceable, false);
  assert.equal(tableCheck.reason, 'cross-table-cell');
});

test('replacer converts inline markdown (*n*, **bold**, `code`) to real HTML elements', () => {
  const createReplacer = loadReplacerFactory();
  const { doc, createRangeForNode } = createMiniDom();
  const replacer = createReplacer(doc);

  const p = doc.createElement('p');
  const txt = doc.createTextNode('Original passage');
  p.appendChild(txt);
  doc.body.appendChild(p);

  const range = createRangeForNode(p, txt);
  const pending = replacer.createPendingReplacement(range, 'huh', 'Original passage');
  replacer.applyRewrite(
    pending.id,
    'The *t*-test checks sample size *n* with **strong confidence** using `ETag` (not 2 * 3 * 4 or snake_case_name).',
    { providerLabel: 'Test' }
  );

  const slot = pending.entry.textSlot;
  const tags = slot.childNodes.filter((n) => n.nodeType === 1).map((n) => `${n.tagName}:${n.textContent}`);
  assert.deepEqual(tags, ['EM:t', 'EM:n', 'STRONG:strong confidence', 'CODE:ETag']);
  assert.equal(
    slot.textContent,
    'The t-test checks sample size n with strong confidence using ETag (not 2 * 3 * 4 or snake_case_name).'
  );
});
