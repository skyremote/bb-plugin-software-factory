// BB's colours in the board frame. No browser and no BB data are used here.
//
// What these tests cannot show, to check by eye in the SDK harness or BB after `npm run build`:
//  1. Set macOS to light and BB to dark, then the reverse. Page, gutters, footer, lanes, cards, task rows,
//     checks and the detail dialog follow BB both times. Nothing white shows on load, retry or reload.
//  2. Open a detail, scroll, and pause a replay part way. Switch light to dark, then to another palette of the
//     same mode. Selection, scroll and replay stay put, and only one "theme" message is posted per switch.
//  3. Switch the palette while the tab is hidden, then return. The colours are right when it shows.
//  4. Repeat 2 with reduced motion on. The colours still change.
//  5. In the frame's inspector, <html> carries only color-scheme and the names in THEME_COLORS.
//  6. Tab through the board. Focus rings match BB's. Factory photo, orbs and floor signs look as before.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { MODE_COLORS, THEME_COLORS, isFlatColor, postTheme, readTheme, watchTheme } = require('../theme.ts');

const read = (...name) => fs.readFileSync(path.join(__dirname, '..', ...name), 'utf8');
const CHANNEL = 'software-factory/v1';
const CHARCOAL = {
  background: 'rgb(24, 25, 26)', card: 'rgb(32, 34, 35)', 'surface-recessed': 'rgb(19, 20, 21)',
  foreground: 'rgb(236, 237, 238)', 'muted-foreground': 'rgb(166, 170, 174)', 'subtle-foreground': 'rgb(140, 144, 148)',
  border: 'rgba(255, 255, 255, 0.1)', ring: 'rgb(74, 190, 120)', brand: 'oklch(0.72 0.17 152)',
  success: 'rgb(74, 190, 120)', warning: 'rgb(240, 180, 80)', 'warning-text': 'rgb(240, 190, 110)',
  destructive: 'rgb(224, 92, 84)', 'destructive-text': 'rgb(245, 140, 132)',
};
const PAPER = {
  background: 'rgb(247, 243, 234)', card: 'rgb(253, 251, 246)', 'surface-recessed': 'rgb(240, 235, 224)',
  foreground: 'rgb(38, 35, 30)', 'muted-foreground': 'rgb(98, 92, 82)', 'subtle-foreground': 'rgb(112, 105, 94)',
  border: 'rgb(222, 214, 198)', ring: 'rgb(150, 110, 60)', brand: 'rgb(34, 197, 94)',
  success: 'rgb(34, 160, 90)', warning: 'rgb(230, 160, 40)', destructive: 'rgb(196, 50, 39)',
};

// ---------- host side ----------
function hostPage(t, tokens) {
  const page = { tokens, posted: [], frames: [] };
  const element = () => {
    const listeners = {}, style = {};
    return {
      children: [], listeners, style: { set: style, setProperty: (k, v, p) => { style[k] = [v, p]; } },
      append(child) { this.children.push(child); }, replaceChildren() { this.children = []; },
      addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: type => { delete listeners[type]; },
    };
  };
  page.probe = Object.assign(element(), { ownerDocument: { createElement: element } });
  page.frame = { style: {}, contentWindow: { postMessage: (data, origin) => page.posted.push(structuredClone({ data, origin })) } };
  page.fire = (type, n = 1) => {
    let stopped = 0;
    for (let i = 0; i < n; i++) page.probe.listeners[type]?.({ type, stopPropagation: () => stopped++ });
    return stopped;
  };
  page.paint = () => { for (const fn of page.frames.splice(0)) fn?.(); };
  const globals = {
    getComputedStyle: el => ({ backgroundColor: page.tokens[/^var\(--(.+)\)$/.exec(el.style.set['background-color'][0])[1]] ?? 'rgba(0, 0, 0, 0)' }),
    requestAnimationFrame: fn => page.frames.push(fn), cancelAnimationFrame: id => { if (id) page.frames[id - 1] = null; },
  };
  const before = Object.fromEntries(Object.keys(globals).map(k => [k, globalThis[k]]));
  Object.assign(globalThis, globals);
  t.after(() => Object.assign(globalThis, before));
  return page;
}

test('Only finished colours count as colours', () => {
  for (const ok of ['rgb(1, 2, 3)', 'rgba(255, 255, 255, 0.1)', 'oklch(0.72 0.17 152)', 'oklch(0.72 0.17 152 / 0.5)', 'oklab(0.5 -0.1 1e-7)',
    'color(srgb 0.1 0.2 0.3 / 0.4)', 'color(display-p3 1 0 0)', 'lab(50 none -3.2)']) assert.ok(isFlatColor(ok), ok);
  for (const bad of ['', 'red', 'url(https://example.com/a)', 'var(--card)', 'light-dark(rgb(0, 0, 0), rgb(1, 1, 1))', 'rgb(1, 2, 3); color: red',
    'rgb(1, 2, 3) url(x)', 'color(url 1 2 3)', 'rgb(1, 2, var(--x))', 'rgb(1, 2, 3)}', 'rgb(1, 2, 3)\n', `rgb(1, 2, ${'3'.repeat(99)})`, 7, null, ['rgb(1, 2, 3)']]) assert.ok(!isFlatColor(bad), String(bad));
});

test('The palette decides the mode, and BB decides when the palette cannot', t => {
  const page = hostPage(t, CHARCOAL);
  watchTheme(page.probe, () => {});
  assert.deepEqual(readTheme(page.probe, 'light'), { mode: 'dark', colors: CHARCOAL });
  page.tokens = PAPER;
  assert.deepEqual(readTheme(page.probe, 'dark'), { mode: 'light', colors: PAPER });
  page.tokens = { background: 'oklch(0.2 0.01 250)', foreground: 'oklab(0.95 0 0)' };
  assert.equal(readTheme(page.probe, 'light').mode, 'dark');
  page.tokens = { card: 'url(https://example.com/a)' };
  for (const mode of ['light', 'dark']) assert.deepEqual(readTheme(page.probe, mode), { mode, colors: {} });
});

test('The header reads two colours and follows a palette BB has not reported', t => {
  const page = hostPage(t, PAPER), modes = [];
  const stop = watchTheme(page.probe, () => modes.push(readTheme(page.probe, 'light', MODE_COLORS).mode), MODE_COLORS);
  assert.equal(page.probe.children.length, 2);
  assert.deepEqual(readTheme(page.probe, 'dark', MODE_COLORS),
    { mode: 'light', colors: { background: PAPER.background, foreground: PAPER.foreground } });
  page.tokens = CHARCOAL;
  page.fire('transitionrun', 2); page.paint();
  assert.deepEqual(modes, ['dark'], 'One switch is one update, although BB still says light');
  page.tokens = {};
  assert.equal(readTheme(page.probe, 'dark', MODE_COLORS).mode, 'dark');
  stop();
  assert.equal(page.probe.children.length, 0);
});

test('Both outer screens take the measured mode, not the reported one', () => {
  for (const file of ['app.tsx', 'Frame.tsx']) {
    const source = read(file);
    assert.match(source, /className="sf-root [^>]*data-theme=\{mode\}[^>]*>\s*<Styles \/>\s*\{probe\}/, file);
    assert.doesNotMatch(source, /data-theme=\{(?!mode\})/, file);
  }
});

test('Each real change is posted once, also within one mode and after a reload', t => {
  const page = hostPage(t, PAPER);
  let last = '', boot = 1;
  const send = () => { last = postTheme(page.frame, page.probe, CHANNEL, boot, 'light', last); };
  const stop = watchTheme(page.probe, send);
  send(); send();
  assert.equal(page.posted.length, 1);
  assert.deepEqual(Object.keys(page.posted[0].data).sort(), ['channel', 'colors', 'mode', 'type']);
  // One palette switch makes every cell report. They share one frame and one message.
  page.tokens = { ...PAPER, card: 'rgb(255, 255, 250)' };
  assert.equal(page.fire('transitionrun', 14), 14, 'BB never sees these events');
  page.fire('transitionend', 14);
  assert.equal(page.frames.length, 1);
  page.paint();
  assert.equal(page.posted.length, 2);
  assert.equal(page.posted[1].data.colors.card, 'rgb(255, 255, 250)');
  page.tokens = CHARCOAL;
  page.fire('transitionrun'); page.paint();
  assert.equal(page.posted[2].data.mode, 'dark');
  assert.equal(page.frame.style.colorScheme, 'dark');
  page.fire('transitionrun'); page.paint();
  assert.equal(page.posted.length, 3);
  boot = 2; send();
  assert.equal(page.posted.length, 4);
  page.fire('transitionrun'); stop(); page.paint();
  assert.equal(page.posted.length, 4);
  assert.equal(page.probe.children.length, 0);
});

test('The theme travels alone, ahead of the first snapshot', () => {
  const source = read('Frame.tsx');
  assert.match(source, /type: "snapshot", data: floor, live \}, "\*"\);\n  \}, \[boot, floor, live\]\);/);
  assert.ok(source.indexOf('postTheme(frame.current') < source.indexOf('type: "snapshot"'));
  assert.match(source, /sandbox="allow-scripts"\n/);
  for (const file of ['theme.ts', 'Frame.tsx']) assert.doesNotMatch(read(file), /setInterval|MutationObserver|cssText|innerHTML|insertRule/);
});

// ---------- frame side ----------
function boardPage() {
  const style = {}, sent = [], calls = [], frames = [], on = {};
  const parent = { postMessage: data => sent.push(data) };
  const window = { addEventListener: (type, fn) => { on[type] = fn; } };
  const root = { dataset: {}, style: { setProperty: (k, v) => { style[k] = v; }, removeProperty: k => { delete style[k]; }, set colorScheme(v) { style['color-scheme'] = v; } } };
  const programme = `calls.push('mount');return {threadId:first.thread.id,visible(){},chatResult(){},update(){calls.push('update')}}`;
  vm.runInNewContext(read('display', 'listener.js').replace('/* programme */', () => programme),
    { parent, window, calls, document: { documentElement: root, addEventListener() {} }, requestAnimationFrame: fn => frames.push(fn) });
  const post = (data, source = parent) => on.message({ source, data: { channel: CHANNEL, ...data } });
  return { style, sent, calls, post, paint: () => { for (const fn of frames.splice(0)) fn(); } };
}

test('The frame takes the fixed list and nothing else', () => {
  const { style, post } = boardPage();
  post({ type: 'theme', mode: 'dark', colors: CHARCOAL }, {});
  post({ type: 'theme', mode: 'dark', colors: CHARCOAL, channel: 'other' });
  for (const bad of [{ mode: 'dark' }, { mode: 'dark', colors: null }, { mode: 'dark', colors: 'red' }, { mode: 'blue', colors: CHARCOAL }]) post({ type: 'theme', ...bad });
  assert.deepEqual(style, {});
  post({ type: 'theme', mode: 'dark', colors: CHARCOAL });
  assert.deepEqual(Object.keys(style).sort(), ['color-scheme', ...THEME_COLORS.map(n => '--' + n)].sort());
  post({ type: 'theme', mode: 'light', cssText: 'x', colors: { card: 'rgb(9, 9, 9)', ring: 'url(https://example.com/a)', border: 'var(--card)', brand: { a: 1 }, shadow: 'rgb(1, 2, 3)', __proto__: { success: 'rgb(1, 2, 3)' } } });
  assert.deepEqual(style, { 'color-scheme': 'light', '--card': 'rgb(9, 9, 9)' });
});

test('A theme never touches the board, and BB learns when it has been painted', () => {
  const { sent, calls, post, paint } = boardPage();
  const data = { thread: { id: 'thr_example1' }, linked: [], work: {} };
  const types = () => sent.map(m => m.type);
  post({ type: 'theme', mode: 'dark', colors: CHARCOAL });
  assert.deepEqual(calls, []);
  post({ type: 'snapshot', data, live: true });
  assert.deepEqual(types(), ['ready', 'mounted']);
  paint();
  assert.deepEqual(types(), ['ready', 'mounted']);
  paint();
  assert.deepEqual(types(), ['ready', 'mounted', 'painted']);
  post({ type: 'theme', mode: 'light', colors: PAPER });
  assert.deepEqual(calls, ['mount']);
  assert.equal(sent.length, 3);
});

// ---------- the real style sheet, worked out for a palette ----------
const CSS = /<style>([\s\S]*?)<\/style>/.exec(read('display', 'floor.html'))[1].replace('/* native-css */', () => read('display', 'native.css')).replace(/\/\*[\s\S]*?\*\//g, '');
function topRules(css) {
  const rules = [];
  for (let i = 0, start = 0, open = 0, depth = 0; i < css.length; i++) {
    if (css[i] === '{' && !depth++) open = i;
    if (css[i] === '}' && !--depth) { rules.push([css.slice(start, open).trim(), css.slice(open + 1, i)]); start = i + 1; }
  }
  return rules;
}
const RULES = topRules(CSS);
function split(text, at = ',') {
  const out = ['']; let depth = 0;
  for (const c of text) { depth += (c === '(') - (c === ')'); if (c === at && !depth) out.push(''); else out[out.length - 1] += c; }
  return out.map(s => s.trim()).filter(Boolean);
}
const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
function fromOklch([L, C, h]) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map(v => v ** 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(toGamma);
}
function toOklch(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A) * 180 / Math.PI];
}
/** Returns name => [r, g, b, a] as the board would compute it. */
function board(mode, colors) {
  const vars = {};
  for (const [selector, body] of RULES) if (selector === ':root' || selector === '.station')
    for (const line of split(body, ';')) { const m = /^(--[\w-]+)\s*:\s*([\s\S]+)$/.exec(line); if (m) vars[m[1]] = m[2].trim(); }
  for (const [name, value] of Object.entries(colors)) vars['--' + name] = value;
  const colour = text => {
    if (text === 'Canvas') return mode === 'dark' ? [0.07, 0.07, 0.07, 1] : [1, 1, 1, 1];
    if (text === 'CanvasText') return mode === 'dark' ? [1, 1, 1, 1] : [0, 0, 0, 1];
    if (text === 'transparent') return [0, 0, 0, 0];
    if (/^#[0-9a-f]{6}$/.test(text)) return [1, 3, 5].map(i => parseInt(text.slice(i, i + 2), 16) / 255).concat(1);
    const [, fn, body] = /^([a-z-]+)\(([\s\S]*)\)$/.exec(text) ?? assert.fail(`Unreadable colour ${text}`);
    const args = split(body);
    if (fn === 'var') return args[0] in vars ? colour(vars[args[0]]) : colour(args.slice(1).join(','));
    if (fn === 'light-dark') return colour(args[mode === 'dark' ? 1 : 0]);
    if (fn === 'rgb' || fn === 'rgba') return args.slice(0, 3).map(v => v / 255).concat(Number(args[3] ?? 1));
    if (fn === 'color-mix') {
      assert.equal(args[0], 'in srgb');
      const [, a, share] = /^([\s\S]+?) ([\d.]+)%$/.exec(args[1]), x = colour(a), y = colour(args[2]), p = share / 100;
      const alpha = x[3] * p + y[3] * (1 - p);
      return [0, 1, 2].map(i => (x[i] * x[3] * p + y[i] * y[3] * (1 - p)) / (alpha || 1)).concat(alpha);
    }
    assert.equal(fn, 'oklch');
    const clamp = /^from ([\s\S]+) (min|max)\(l,([\d.]+)\) c h \/ 1$/.exec(body);
    if (!clamp) return fromOklch(body.split(' ').map(Number)).concat(1);
    const [l, c, h] = toOklch(colour(clamp[1]).slice(0, 3));
    return fromOklch([Math[clamp[2]](l, Number(clamp[3])), c, h]).concat(1);
  };
  return name => colour(`var(--${name})`);
}
const light = c => { const [r, g, b] = c.map(toLinear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const near = (a, b, why) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.004, `${why}: ${a} and ${b}`));

test('Board surfaces and text are exactly the colours BB sent', () => {
  for (const [mode, colors] of [['dark', CHARCOAL], ['light', PAPER]]) {
    const at = board(mode, colors);
    for (const [ours, theirs] of [['page', 'background'], ['surf', 'card'], ['well', 'surface-recessed'], ['b-lane', 'surface-recessed'], ['ink', 'foreground'],
      ['mut', 'muted-foreground'], ['ink-3', 'subtle-foreground'], ['line', 'border'], ['b-hair', 'border'], ['outline', 'ring']]) near(at(ours), at(theirs), `${mode} ${ours}`);
  }
  near(board('dark', CHARCOAL)('focus'), board('dark', CHARCOAL)('brand'), 'A readable accent is used unchanged');
});

test('Text stays readable in light, dark, loud accents and with no colours at all', () => {
  const loud = { lime: 'rgb(190, 242, 60)', yellow: 'rgb(250, 204, 21)', navy: 'rgb(20, 24, 90)', pink: 'rgb(255, 120, 200)' };
  const cases = [['dark', CHARCOAL], ['light', PAPER], ['dark', {}], ['light', {}]];
  for (const brand of Object.values(loud)) cases.push(['dark', { ...CHARCOAL, brand }], ['light', { ...PAPER, brand }]);
  for (const [mode, colors] of cases) {
    const at = board(mode, colors);
    for (const text of ['ink', 'ink-2', 'mut', 'quiet', 'focus', 'safe', 'pass', 'fix', 'danger', 'b-amber', 'b-safe', 'sense', 'accent-board'])
      for (const back of ['page', 'surf', 'well', 'wash', 'hold']) {
        const ratio = contrast(at(text).slice(0, 3), at(back).slice(0, 3));
        assert.ok(ratio >= 4.5, `${mode} ${colors.brand ?? 'no colours'}: ${text} on ${back} is ${ratio.toFixed(2)}`);
      }
  }
});

test('Fixes stay amber and passes stay green, whatever the accent', () => {
  for (const [mode, colors] of [['dark', { ...CHARCOAL, brand: 'rgb(120, 90, 255)' }], ['light', { ...PAPER, brand: 'rgb(120, 90, 255)' }], ['dark', {}], ['light', {}]]) {
    const hue = name => (toOklch(board(mode, colors)(name).slice(0, 3))[2] + 360) % 360;
    for (const name of ['fix', 'b-amber', 'route', 'warn-bar']) assert.ok(hue(name) > 35 && hue(name) < 100, `${mode} ${name} ${hue(name)}`);
    for (const name of ['safe', 'b-safe', 'pass', 'ok-bar']) assert.ok(hue(name) > 135 && hue(name) < 175, `${mode} ${name} ${hue(name)}`);
  }
});

test('The page is painted, and neither the computer setting nor a filter can tint it', () => {
  assert.doesNotMatch(CSS, /prefers-color-scheme/);
  assert.doesNotMatch(CSS, /background:\s*transparent\s*!important/);
  assert.ok(RULES.some(([s, body]) => s === 'html' && body.trim() === 'background:var(--page)'));
  const whole = /^(html|body|main|\.station|\.screen|#(app|flowPanel|boardPanel|tasksPanel|checksPanel|lanes))(\[[^\]]*\])*$/;
  for (const [selectors, body] of RULES) for (const s of split(selectors)) if (whole.test(s.split(' ').at(-1))) assert.doesNotMatch(body, /(^|;)\s*(opacity|filter|mix-blend-mode|backdrop-filter)\s*:/, s);
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(read('display', 'floor.html'))[1];
  assert.equal(policy, "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'");
});
