// Formatting Test helpers: turn a .docx into formatted HTML, keep that HTML safe,
// read the plain text out of it, and compare the formatting of two passages
// (the source passage and what the student typed).
import JSZip from 'jszip';

// ─── Safe HTML ────────────────────────────────────────────────────────────────
const TAGS = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'sub', 'sup', 'span', 'div', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'table', 'tbody', 'tr', 'td', 'th', 'font']);
const STYLES = new Set(['font-weight', 'font-style', 'text-decoration', 'text-align', 'color', 'background-color', 'font-size', 'font-family', 'text-indent', 'margin-left', 'vertical-align']);
const BLOCKS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote', 'tr', 'ul', 'ol', 'table']);

const parseHtml = (html) => new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html').body;

/** Keeps formatting tags and a short list of style properties; everything else is dropped. */
export function sanitizeHtml(html) {
  const body = parseHtml(html);
  const clean = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) return;
      if (child.nodeType !== 1) { child.remove(); return; }
      const tag = child.tagName.toLowerCase();
      if (!TAGS.has(tag)) {
        if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math'].includes(tag)) { child.remove(); return; }
        clean(child);
        child.replaceWith(...child.childNodes); // unknown tag: keep its text, lose the tag
        return;
      }
      const keep = {};
      (child.getAttribute('style') || '').split(';').forEach((decl) => {
        const i = decl.indexOf(':');
        if (i < 1) return;
        const prop = decl.slice(0, i).trim().toLowerCase();
        const val = decl.slice(i + 1).trim();
        if (STYLES.has(prop) && !/url\(|expression|javascript|[<>]|@import/i.test(val)) keep[prop] = val;
      });
      const color = tag === 'font' ? child.getAttribute('color') : null;
      [...child.attributes].forEach((a) => child.removeAttribute(a.name));
      if (color && /^#?[0-9a-z]+$/i.test(color)) child.setAttribute('color', color);
      const style = Object.entries(keep).map(([k, v]) => `${k}:${v}`).join(';');
      if (style) child.setAttribute('style', style);
      clean(child);
    });
  };
  clean(body);
  return body.innerHTML;
}

// ─── Plain text ───────────────────────────────────────────────────────────────
/** The passage as plain text: one paragraph per line. */
export function htmlToText(html) {
  const body = parseHtml(html);
  let out = '';
  const newline = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const walk = (node) => {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { out += n.nodeValue; return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { out += '\n'; return; }
      const block = BLOCKS.has(tag);
      if (block) newline();
      walk(n);
      if (block) newline();
    });
  };
  walk(body);
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ─── Formatting of every word ─────────────────────────────────────────────────
const NAMED = { black: '', red: '#ff0000', blue: '#0000ff', green: '#008000', yellow: '#ffff00', white: '#ffffff', orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080' };
export function normColor(value) {
  let v = String(value || '').trim().toLowerCase();
  if (!v || v === 'auto' || v === 'none' || v === 'transparent' || v === 'inherit' || v === 'initial' || v === 'windowtext') return '';
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(v);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) === 0) return '';
    v = `#${[rgb[1], rgb[2], rgb[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  }
  if (v in NAMED) v = NAMED[v];
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return v === '#000000' ? '' : v;
}

const ATTRS = ['bold', 'italic', 'underline', 'strike', 'sup', 'sub', 'color', 'highlight', 'align'];
export const ATTR_LABEL = { bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough', sup: 'Superscript', sub: 'Subscript', color: 'Text colour', highlight: 'Highlight colour', align: 'Alignment' };

function styleMap(el) {
  const m = {};
  (el.getAttribute('style') || '').split(';').forEach((decl) => {
    const i = decl.indexOf(':');
    if (i > 0) m[decl.slice(0, i).trim().toLowerCase()] = decl.slice(i + 1).trim().toLowerCase();
  });
  return m;
}

function applyElement(el, ctx) {
  const tag = el.tagName.toLowerCase();
  const next = { ...ctx };
  const st = styleMap(el);
  if (tag === 'b' || tag === 'strong') next.bold = true;
  if (tag === 'i' || tag === 'em') next.italic = true;
  if (tag === 'u') next.underline = true;
  if (tag === 's' || tag === 'strike') next.strike = true;
  if (tag === 'sup') next.sup = true;
  if (tag === 'sub') next.sub = true;
  if (tag === 'font' && el.getAttribute('color')) next.color = normColor(el.getAttribute('color'));
  if (st['font-weight']) next.bold = st['font-weight'] === 'bold' || st['font-weight'] === 'bolder' || Number(st['font-weight']) >= 600;
  if (st['font-style']) next.italic = st['font-style'].includes('italic') || st['font-style'].includes('oblique');
  if (st['text-decoration'] || st['text-decoration-line']) {
    const td = st['text-decoration'] || st['text-decoration-line'];
    if (td.includes('underline')) next.underline = true;
    else if (td.includes('none')) next.underline = false;
    next.strike = td.includes('line-through') ? true : (td.includes('none') ? false : next.strike);
  }
  if (st['vertical-align']) { next.sup = st['vertical-align'] === 'super'; next.sub = st['vertical-align'] === 'sub'; }
  if (st.color) next.color = normColor(st.color);
  if (st['background-color']) next.highlight = normColor(st['background-color']);
  const align = st['text-align'] || el.getAttribute('align');
  if (align) next.align = ['center', 'right', 'justify'].includes(align) ? align : 'left';
  return next;
}

const BASE = { bold: false, italic: false, underline: false, strike: false, sup: false, sub: false, color: '', highlight: '', align: 'left' };

/** [{ word, fmt }] — the formatting of every word of a passage, in reading order. */
export function wordFormats(html) {
  const body = typeof html === 'string' ? parseHtml(html) : html;
  const chars = []; // { ch, f }
  const walk = (node, ctx) => {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) { for (const ch of n.nodeValue) chars.push({ ch, f: ctx }); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') { chars.push({ ch: '\n', f: ctx }); return; }
      const next = applyElement(n, ctx);
      const block = BLOCKS.has(tag);
      if (block) chars.push({ ch: '\n', f: next });
      walk(n, next);
      if (block) chars.push({ ch: '\n', f: next });
    });
  };
  walk(body, BASE);

  const words = [];
  let cur = [];
  let paraStart = true; // the next word opens a paragraph
  const flush = () => {
    if (!cur.length) return;
    const fmt = {};
    ATTRS.forEach((a) => {
      const vals = new Set(cur.map((c) => c.f[a]));
      // A word that is half bold counts as "mixed": it only matches an identical mix.
      fmt[a] = vals.size === 1 ? [...vals][0] : `mixed:${cur.map((c) => c.f[a]).join(',')}`;
    });
    // Alignment is a property of the paragraph: take it from the first letter.
    fmt.align = cur[0].f.align;
    words.push({ word: cur.map((c) => c.ch).join(''), fmt, paraStart });
    paraStart = false;
    cur = [];
  };
  chars.forEach((c) => { if (/\s/.test(c.ch)) { flush(); if (c.ch === '\n') paraStart = true; } else cur.push(c); });
  flush();
  return words;
}

/**
 * Compares the formatting of the words the student typed with the source passage.
 * Words are matched by their text first (longest common run), so one wrong or
 * missing word does not shift the formatting of everything after it.
 * Returns { refMistakes: Map(refIndex → [attrs]), total, byAttr }.
 */
export function compareFormatting(refWords, typedWords) {
  const n = refWords.length;
  const m = typedWords.length;
  const refMistakes = new Map();
  const byAttr = {};
  if (!n || !m) return { refMistakes, total: 0, byAttr };
  const same = (a, b) => a.word === b.word;
  // Longest common subsequence of the words.
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] = same(refWords[i], typedWords[j]) ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (same(refWords[i], typedWords[j]) && dp[i * w + j] === dp[(i + 1) * w + j + 1] + 1) {
      if (!refWords[i].fmt) { i++; j++; continue; } // no source formatting for this word
      // Alignment belongs to the paragraph: it is judged once, on the paragraph's first word.
      const bad = ATTRS.filter((a) => (a !== 'align' || refWords[i].paraStart) && refWords[i].fmt[a] !== typedWords[j].fmt[a]);
      if (bad.length) { refMistakes.set(i, bad); bad.forEach((a) => { byAttr[a] = (byAttr[a] || 0) + 1; }); }
      i++; j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return { refMistakes, total: refMistakes.size, byAttr };
}

// ─── .docx → HTML ─────────────────────────────────────────────────────────────
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const HIGHLIGHT = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000' };
const JC = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' };

const child = (el, name) => [...(el?.children || [])].find((c) => c.nodeName === name) || null;
const attr = (el, name) => el?.getAttribute(`w:${name}`);
const on = (el) => !!el && !['0', 'false', 'off', 'none'].includes(String(attr(el, 'val') ?? '1').toLowerCase());

/** Reads direct formatting from a w:rPr (or null) into a partial format. */
function readRunProps(rPr) {
  const f = {};
  if (!rPr) return f;
  const b = child(rPr, 'w:b'); if (b) f.bold = on(b);
  const i = child(rPr, 'w:i'); if (i) f.italic = on(i);
  const u = child(rPr, 'w:u'); if (u) f.underline = on(u);
  const s = child(rPr, 'w:strike') || child(rPr, 'w:dstrike'); if (s) f.strike = on(s);
  const va = child(rPr, 'w:vertAlign');
  if (va) { f.sup = attr(va, 'val') === 'superscript'; f.sub = attr(va, 'val') === 'subscript'; }
  const c = child(rPr, 'w:color'); if (c) f.color = normColor(`#${attr(c, 'val')}`.replace('#auto', ''));
  const h = child(rPr, 'w:highlight'); if (h) f.highlight = HIGHLIGHT[attr(h, 'val')] || '';
  const shd = child(rPr, 'w:shd'); if (shd && !h && attr(shd, 'fill') && attr(shd, 'fill') !== 'auto') f.highlight = normColor(`#${attr(shd, 'fill')}`);
  const sz = child(rPr, 'w:sz'); if (sz) f.size = Number(attr(sz, 'val')) / 2;
  return f;
}

function readStyles(xml) {
  const styles = {};
  if (!xml) return { styles, defaults: {} };
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const defaults = readRunProps(child(child(child(doc.documentElement, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr'));
  [...doc.getElementsByTagName('w:style')].forEach((st) => {
    const pPr = child(st, 'w:pPr');
    styles[attr(st, 'styleId')] = {
      basedOn: attr(child(st, 'w:basedOn'), 'val'),
      run: readRunProps(child(st, 'w:rPr')),
      align: JC[attr(child(pPr, 'w:jc'), 'val')] || (child(pPr, 'w:jc') ? 'left' : undefined),
      isDefault: attr(st, 'default') === '1' && attr(st, 'type') === 'paragraph',
    };
  });
  return { styles, defaults };
}

function resolveStyle(styles, id) {
  const chain = [];
  for (let sid = id, guard = 0; sid && styles[sid] && guard < 12; sid = styles[sid].basedOn, guard++) chain.unshift(styles[sid]);
  return chain.reduce((acc, s) => ({ run: { ...acc.run, ...s.run }, align: s.align ?? acc.align }), { run: {}, align: undefined });
}

/** Converts a Word document (.docx) to formatted HTML. Throws when it isn't one. */
export async function docxToHtml(arrayBuffer) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('Not a Word document.');
  const { styles, defaults } = readStyles(await zip.file('word/styles.xml')?.async('string'));
  const doc = new DOMParser().parseFromString(await docFile.async('string'), 'application/xml');
  const defaultParaStyle = Object.keys(styles).find((k) => styles[k].isDefault);
  const html = [];

  [...doc.getElementsByTagName('w:p')].forEach((p) => {
    // Paragraphs inside a text box that repeats the body text are skipped.
    const pPr = child(p, 'w:pPr');
    const ps = resolveStyle(styles, attr(child(pPr, 'w:pStyle'), 'val') || defaultParaStyle);
    const jc = child(pPr, 'w:jc');
    const align = jc ? (JC[attr(jc, 'val')] || 'left') : (ps.align || 'left');
    const ind = child(pPr, 'w:ind');
    const first = Number(attr(ind, 'firstLine') || 0);
    const pStyle = [`text-align:${align}`, first > 0 ? `text-indent:${Math.round(first / 20)}pt` : ''].filter(Boolean).join(';');

    let inner = '';
    const run = (r) => {
      const rs = resolveStyle(styles, attr(child(child(r, 'w:rPr'), 'w:rStyle'), 'val'));
      const f = { ...defaults, ...ps.run, ...rs.run, ...readRunProps(child(r, 'w:rPr')) };
      let text = '';
      [...r.children].forEach((c) => {
        if (c.nodeName === 'w:t') text += esc(c.textContent);
        else if (c.nodeName === 'w:tab') text += '\t';
        else if (c.nodeName === 'w:br' && attr(c, 'type') !== 'page') text += '<br>';
        else if (c.nodeName === 'w:noBreakHyphen') text += '-';
      });
      if (!text) return;
      let out = text;
      const css = [f.color ? `color:${f.color}` : '', f.highlight ? `background-color:${f.highlight}` : '', f.size ? `font-size:${f.size}pt` : ''].filter(Boolean).join(';');
      if (css) out = `<span style="${css}">${out}</span>`;
      if (f.sup) out = `<sup>${out}</sup>`; else if (f.sub) out = `<sub>${out}</sub>`;
      if (f.strike) out = `<s>${out}</s>`;
      if (f.underline) out = `<u>${out}</u>`;
      if (f.italic) out = `<i>${out}</i>`;
      if (f.bold) out = `<b>${out}</b>`;
      inner += out;
    };
    const walk = (node) => [...node.children].forEach((c) => {
      if (c.nodeName === 'w:r') run(c);
      else if (['w:hyperlink', 'w:smartTag', 'w:sdt', 'w:sdtContent', 'w:ins'].includes(c.nodeName)) walk(c);
    });
    walk(p);
    html.push(`<p style="${pStyle}">${inner || '<br>'}</p>`);
  });

  // Merge consecutive runs that ended up with identical wrappers is not needed:
  // the comparison works on characters, so split runs compare the same.
  return html.join('');
}
