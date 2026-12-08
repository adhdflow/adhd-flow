import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const indexUrl = new URL('../dist/index.html', import.meta.url);
const appUrl = new URL('../dist/app.mjs', import.meta.url);

function createElement(attrs = {}) {
  const attributes = new Map(Object.entries(attrs));
  const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
  const listeners = new Map();
  const dataset = {};
  for (const [key, value] of attributes) {
    if (key.startsWith('data-')) {
      const prop = key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      dataset[prop] = value;
    }
  }
  return {
    dataset,
    style: {},
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    onclick: null,
    onchange: null,
    oninput: null,
    onsubmit: null,
    classList: {
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) { classes.delete(name); return false; }
          classes.add(name); return true;
        }
        if (force) classes.add(name); else classes.delete(name);
        return Boolean(force);
      },
      contains(name) { return classes.has(name); }
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    focus() {},
    showModal() {},
    close() {},
    scrollIntoView() {},
    click() { if (typeof this.onclick === 'function') this.onclick(); }
  };
}

function parseTimeButtons(html) {
  const buttons = [];
  const tagRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
  for (const match of html.matchAll(tagRe)) {
    const attrText = match[1];
    if (!/\bdata-time=/.test(attrText)) continue;
    const attrs = {};
    for (const attr of attrText.matchAll(/([a-zA-Z0-9:-]+)(?:="([^"]*)")?/g)) {
      attrs[attr[1]] = attr[2] ?? '';
    }
    buttons.push(createElement(attrs));
  }
  return buttons;
}

async function mountApp(t, savedState = null) {
  const html = await readFile(indexUrl, 'utf8');
  const timeButtons = parseTimeButtons(html);
  assert.ok(timeButtons.length > 0, 'expected [data-time] buttons in dist/index.html');

  const elements = new Map();
  const getById = id => {
    if (!elements.has(id)) elements.set(id, createElement({id}));
    return elements.get(id);
  };

  const storage = new Map();
  if (savedState !== null) storage.set('adhd-flow-v1', JSON.stringify(savedState));

  const intervals = [];
  const orig = {
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    setInterval: globalThis.setInterval
  };

  globalThis.localStorage = {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  };
  globalThis.document = {
    getElementById: getById,
    querySelectorAll(selector) {
      if (selector === '[data-time]') return timeButtons;
      return [];
    },
    querySelector() { return createElement(); },
    addEventListener() {},
    dispatchEvent() { return true; }
  };
  globalThis.setInterval = (...args) => {
    const handle = orig.setInterval(...args);
    intervals.push(handle);
    return handle;
  };

  t.after(() => {
    for (const handle of intervals) clearInterval(handle);
    if (orig.document === undefined) delete globalThis.document; else globalThis.document = orig.document;
    if (orig.localStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = orig.localStorage;
    globalThis.setInterval = orig.setInterval;
  });

  const nonce = `${Date.now()}-${Math.random()}`;
  await import(`${appUrl.href}?test=${nonce}`);

  return {timeButtons, getById, storage};
}

function assertSelectedMinutes(timeButtons, expectedMinutes) {
  const pressed = timeButtons.filter(b => b.getAttribute('aria-pressed') === 'true');
  assert.equal(pressed.length, 1, `expected exactly one button with aria-pressed="true", got ${pressed.length}`);
  assert.equal(Number(pressed[0].dataset.time), expectedMinutes);

  for (const button of timeButtons) {
    const isExpected = Number(button.dataset.time) === expectedMinutes;
    assert.equal(button.getAttribute('aria-pressed'), String(isExpected));
    assert.equal(button.classList.contains('selected'), isExpected);
  }
}

test('index.html exposes time-choice group name and initial aria-pressed state', async () => {
  const html = await readFile(indexUrl, 'utf8');
  const groupMatch = html.match(/<div\b[^>]*\bid="time-options"[^>]*>/);
  assert.ok(groupMatch, 'expected #time-options container');
  assert.match(groupMatch[0], /\brole="group"/);

  const labelledBy = groupMatch[0].match(/\baria-labelledby="([^"]+)"/);
  assert.ok(labelledBy, 'expected #time-options to have aria-labelledby');
  const labelId = labelledBy[1];
  assert.match(html, new RegExp(`id="${labelId}"[^>]*>\\s*Time I have\\s*<`));

  const buttons = parseTimeButtons(html);
  assert.ok(buttons.length >= 2);
  assertSelectedMinutes(buttons, 15);
});

test('initial render and clicking time buttons keep aria-pressed synchronized with selected minutes', async t => {
  const {timeButtons, storage} = await mountApp(t);

  // Initial render defaults to 15 minutes
  assertSelectedMinutes(timeButtons, 15);

  // Changing selection updates aria-pressed, selected class, and persisted minutes
  for (const targetMinutes of [5, 25, 60, 15]) {
    const button = timeButtons.find(b => Number(b.dataset.time) === targetMinutes);
    assert.ok(button, `missing button for ${targetMinutes} minutes`);
    button.click();
    assertSelectedMinutes(timeButtons, targetMinutes);
    const persisted = JSON.parse(storage.get('adhd-flow-v1'));
    assert.equal(persisted.minutes, targetMinutes);
  }
});

test('persisted minutes and choose()/state changes keep aria-pressed synchronized', async t => {
  const saved = {
    tasks: [
      {id: 't1', title: 'Quick reply', minutes: 5, energy: 1, priority: 1, value: 3, why: '', step: 'Open thread', note: '', done: false},
      {id: 't2', title: 'Deep draft', minutes: 60, energy: 2, priority: 1, value: 5, why: '', step: 'Write heading', note: '', done: false}
    ],
    minutes: 60,
    energy: 2,
    active: null,
    timer: null,
    dump: ''
  };

  const {timeButtons, getById} = await mountApp(t, saved);

  // Startup runs choose() because active is null and open tasks exist
  assertSelectedMinutes(timeButtons, 60);

  // Changing selection to 5 minutes runs choose() and updates aria-pressed
  timeButtons.find(b => Number(b.dataset.time) === 5).click();
  assertSelectedMinutes(timeButtons, 5);

  // Triggering choose() via "Choose another" and energy change keeps aria-pressed accurate
  getById('another').click();
  assertSelectedMinutes(timeButtons, 5);

  getById('energy').onchange({target: {value: '3'}});
  assertSelectedMinutes(timeButtons, 5);
});
