// A stand-in page, just large enough to run the thread board in plain Node.
// It has no network, no storage and no BB. Tests post snapshots as BB would.
const vm = require('node:vm');

const CHANNEL = 'software-factory/v1';
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
const camel = name => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

class Element {
  constructor(page, tag, id = '') {
    Object.assign(this, { page, tagName: tag.toUpperCase(), id, hidden: false, open: false, disabled: false, value: '', title: '', label: '', tabIndex: 0, scrollTop: 0, clientWidth: 0 });
    this.dataset = {}; this.attributes = {}; this.listeners = {}; this.items = []; this.markup = ''; this.words = '';
    this.style = { setProperty(name, value) { this[name] = value; }, removeProperty(name) { delete this[name]; } };
    const classes = new Set();
    this.classList = { add: (...n) => n.forEach(x => classes.add(x)), remove: (...n) => n.forEach(x => classes.delete(x)), contains: n => classes.has(n), toggle: (n, on) => (on ? classes.add(n) : classes.delete(n)) };
  }
  get innerHTML() { return this.markup; }
  set innerHTML(html) { this.markup = String(html); this.words = ''; this.items = []; }
  get textContent() { return this.words || this.markup.replace(/<[^>]*>/g, ''); }
  set textContent(text) { this.words = String(text); this.markup = ''; this.items = []; }
  get children() { return this.items; }
  get parentElement() { return this.parent ?? (this.parent = new Element(this.page, 'div')); }
  getAttribute(name) { return name.startsWith('data-') ? this.dataset[camel(name.slice(5))] ?? null : this.attributes[name] ?? null; }
  setAttribute(name, value) { if (name.startsWith('data-')) this.dataset[camel(name.slice(5))] = String(value); else this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  append(...nodes) { for (const node of nodes) { this.items.push(...(node.fragment ? node.items : [node])); node.parent = this; } }
  appendChild(node) { this.append(node); return node; }
  insertAdjacentHTML(where, html) { this.markup = where === 'afterbegin' ? html + this.markup : this.markup + html; }
  replaceChildren(...nodes) { this.items = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.items = this.parent.items.filter(node => node !== this); }
  contains(node) { return node === this || this.items.some(item => item.contains?.(node)); }
  closest() { return this; }
  matches() { return false; }
  querySelectorAll(selector) {
    const slot = /^\[data-slot(?:="?([\w-]+)"?)?\]$/.exec(selector);
    return slot ? this.items.filter(item => 'slot' in item.dataset && (!slot[1] || item.dataset.slot === slot[1])) : [];
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, run) { (this.listeners[type] ??= []).push(run); }
  removeEventListener(type, run) { this.listeners[type] = (this.listeners[type] ?? []).filter(item => item !== run); }
  fire(type, event = {}) { for (const run of this.listeners[type] ?? []) run({ type, target: this, preventDefault() {}, stopPropagation() {}, ...event }); }
  getBoundingClientRect() { return rect(); }
  getContext() { return null; }
  getTotalLength() { return 100; }
  getPointAtLength(at) { return { x: at, y: at }; }
  focus() { this.page.document.activeElement = this; }
  blur() {}
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

/** Loads the board's own page and returns the handles a test needs. */
module.exports = function openBoard(source) {
  const page = {}, elements = new Map(), posted = [], timers = new Map();
  const ids = [...source.matchAll(/<[a-z][^>]*\sid="([\w-]+)"/gi)].map(match => match[1]);
  const byId = id => {
    if (!elements.has(id)) elements.set(id, new Element(page, 'div', id));
    return elements.get(id);
  };
  const document = Object.assign(new Element(page, 'document'), {
    hidden: false, visibilityState: 'visible', documentElement: new Element(page, 'html'), body: new Element(page, 'body'), activeElement: null,
    getElementById: byId, createElement: tag => new Element(page, tag), createElementNS: (_, tag) => new Element(page, tag),
    createDocumentFragment: () => Object.assign(new Element(page, 'fragment'), { fragment: true }),
    querySelector: selector => byId('query ' + selector), querySelectorAll: () => [],
  });
  page.document = document;
  const outside = { postMessage: message => posted.push(JSON.parse(JSON.stringify(message))) };
  const listeners = {};
  let serial = 0;
  const scope = {
    document, parent: outside, console, Intl, URL, innerHeight: 900, innerWidth: 1200, devicePixelRatio: 1,
    addEventListener: (type, run) => (listeners[type] ??= []).push(run), removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout: (run, ms) => { timers.set(++serial, { run, ms }); return serial; }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => 0 },
    Option: function Option(text, value) { return Object.assign(new Element(page, 'option'), { textContent: text, value }); },
  };
  scope.window = scope;
  vm.createContext(scope);
  for (const [, code] of source.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(code, scope);

  const deliver = (message, from = outside) => { for (const run of listeners.message ?? []) run({ source: from, data: message }); };
  const draw = element => ({
    html: element.markup, text: element.words, hidden: element.hidden, title: element.title, label: element.getAttribute('aria-label'), open: element.open,
    disabled: element.disabled, style: Object.fromEntries(Object.entries(element.style).filter(([, value]) => typeof value !== 'function')), value: String(element.value), data: { ...element.dataset }, items: element.items.map(item => [item.tagName, item.label, item.words || item.markup, String(item.value ?? ''), item.title, item.hidden, { ...item.dataset },
      item.items.map(inner => [inner.words, String(inner.value)])]),
  });
  return {
    posted, ids, document, deliver,
    at: byId,
    snapshot: (data, live = true, theme = 'dark') => deliver({ channel: CHANNEL, type: 'snapshot', data, live, theme }),
    say: (type, more = {}) => deliver({ channel: CHANNEL, type, ...more }),
    click: id => byId(id).fire('click'),
    /** Presses a button that the board drew inside `id`. */
    press: (id, dataset) => {
      const button = Object.assign(new Element(page, 'button'), { dataset });
      byId(id).fire('click', { target: button });
    },
    follow: href => {
      const link = new Element(page, 'a');
      link.setAttribute('href', href);
      document.fire('click', { target: link });
    },
    /** Runs the timers that are waiting now, oldest first. */
    tick: () => { for (const [id, { run }] of [...timers]) if (timers.delete(id)) run(); },
    state: () => Object.fromEntries(ids.map(id => [id, draw(byId(id))])),
  };
};
