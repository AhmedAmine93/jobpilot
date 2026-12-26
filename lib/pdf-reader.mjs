// Texte d'un PDF, sans programme externe : pour les systèmes qui n'isolent pas Poppler (Windows) ou qui ne l'ont pas.
// Ce code ne tourne que dans le processus isolé (lib/isolated/documents.mjs). Il lit le texte, rien d'autre : ni image,
// ni formulaire, ni script, ni lien. Tout est borné : pages, objets, taille décompressée, profondeur.
import zlib from "node:zlib";
import { tidy } from "./pdf-text.mjs";

const MAX = {
  pages: 30,
  objects: 60000,
  inflated: 48 * 1024 * 1024,
  stream: 16 * 1024 * 1024,
  depth: 40,
  text: 200000,
};
const refuse = (message) => {
  throw Error(message);
};
const SPACE = new Set([0, 9, 10, 12, 13, 32]);
const DELIMITER = new Set([..."()<>[]{}/%"].map((c) => c.charCodeAt(0)));

// Valeurs : nombre, booléen, null, Name, Text (octets), Ref, tableau, dictionnaire (Map), Stream.
class Name {
  constructor(value) {
    this.value = value;
  }
}
class Text {
  constructor(bytes) {
    this.bytes = bytes;
  }
}
class Ref {
  constructor(id) {
    this.id = id;
  }
}
class Stream {
  constructor(dict, start, end) {
    Object.assign(this, { dict, start, end });
  }
}
class Word {
  constructor(value) {
    this.value = value;
  }
}
const END = Symbol("fin");

/** Lecteur de jetons sur une chaîne où un caractère vaut un octet. */
class Lexer {
  constructor(source, at = 0) {
    this.source = source;
    this.at = at;
  }
  skip() {
    const { source } = this;
    for (;;) {
      const c = source.charCodeAt(this.at);
      if (SPACE.has(c)) this.at++;
      else if (c === 37) {
        while (this.at < source.length && !/[\r\n]/.test(source[this.at])) this.at++;
      } else return;
    }
  }
  regular() {
    const from = this.at;
    while (this.at < this.source.length) {
      const c = this.source.charCodeAt(this.at);
      if (SPACE.has(c) || DELIMITER.has(c)) break;
      this.at++;
    }
    return this.source.slice(from, this.at);
  }
  next(depth = 0) {
    if (depth > MAX.depth) refuse("PDF trop imbriqué.");
    this.skip();
    const { source } = this;
    if (this.at >= source.length) return END;
    const c = source[this.at];
    if (c === "/") {
      this.at++;
      return new Name(this.regular().replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
    }
    if (c === "(") return this.literal();
    if (c === "<") {
      if (source[this.at + 1] === "<") return this.dictionary(depth);
      const end = source.indexOf(">", this.at);
      if (end < 0) return END;
      const hex = source.slice(this.at + 1, end).replace(/[^0-9A-Fa-f]/g, "");
      this.at = end + 1;
      return new Text((hex.length % 2 ? hex + "0" : hex).replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))));
    }
    if (c === "[") {
      this.at++;
      const items = [];
      for (;;) {
        const item = this.next(depth + 1);
        if (item === END || (item instanceof Word && item.value === "]")) return items;
        reference(items, item);
      }
    }
    if ("]{}>)".includes(c)) {
      this.at += c === ">" && source[this.at + 1] === ">" ? 2 : 1;
      return new Word(c === ">" ? ">>" : c);
    }
    const word = this.regular();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(word)) return Number(word);
    if (word === "true" || word === "false") return word === "true";
    return word === "null" ? null : new Word(word);
  }
  literal() {
    const { source } = this;
    let out = "",
      open = 1;
    this.at++;
    while (this.at < source.length) {
      const c = source[this.at++];
      if (c === "(") open++;
      else if (c === ")" && --open === 0) break;
      if (c !== "\\") {
        out += c;
        continue;
      }
      const e = source[this.at++];
      const octal = /^[0-7]{1,3}/.exec(source.slice(this.at - 1, this.at + 2));
      if (octal) {
        this.at += octal[0].length - 1;
        out += String.fromCharCode(parseInt(octal[0], 8) & 255);
      } else if (e === "\r") {
        if (source[this.at] === "\n") this.at++;
      } else if (e !== "\n") out += { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[e] ?? e ?? "";
    }
    return new Text(out);
  }
  dictionary(depth) {
    this.at += 2;
    const map = new Map(),
      items = [];
    for (;;) {
      const item = this.next(depth + 1);
      if (item === END || (item instanceof Word && item.value === ">>")) break;
      reference(items, item);
    }
    for (let i = 0; i + 1 < items.length; i += 2) if (items[i] instanceof Name) map.set(items[i].value, items[i + 1]);
    return map;
  }
}
// « 12 0 R » arrive en trois jetons.
function reference(items, item) {
  if (item instanceof Word) {
    if (item.value === "R" && items.length >= 2 && Number.isInteger(items.at(-2)))
      items.splice(-2, 2, new Ref(items.at(-2)));
    return;
  }
  items.push(item);
}

class Document {
  constructor(bytes) {
    this.source = bytes.toString("latin1");
    this.objects = new Map();
    this.budget = MAX.inflated;
    this.trailers = [];
    this.scan();
    for (const value of [...this.objects.values()])
      if (value instanceof Stream && this.name(value.dict, "Type") === "ObjStm") this.unpack(value);
    if (this.trailers.some((t) => t.has("Encrypt")) || this.streams("XRef").some((s) => s.dict.has("Encrypt")))
      refuse("PDF protégé : enregistre-le sans protection, ou copie le texte.");
  }
  /** Les objets sont cherchés dans le fichier, pas dans sa table : une table abîmée ne gêne pas. La dernière version compte. */
  scan() {
    const { source } = this,
      find = /(?:^|[\s>])(\d{1,8})\s+(\d{1,5})\s+obj\b|\btrailer\b/g;
    for (let m; (m = find.exec(source));) {
      const lexer = new Lexer(source, find.lastIndex);
      const value = lexer.next();
      if (!m[1]) {
        if (value instanceof Map) this.trailers.push(value);
        continue;
      }
      if (this.objects.size >= MAX.objects) refuse("PDF trop complexe.");
      if (!(value instanceof Map)) {
        this.objects.set(Number(m[1]), value);
        find.lastIndex = Math.max(find.lastIndex, lexer.at);
        continue;
      }
      lexer.skip();
      if (!source.startsWith("stream", lexer.at)) {
        this.objects.set(Number(m[1]), value);
        find.lastIndex = Math.max(find.lastIndex, lexer.at);
        continue;
      }
      let start = lexer.at + 6;
      if (source[start] === "\r") start++;
      if (source[start] === "\n") start++;
      const announced = value.get("Length");
      let end = Number.isInteger(announced) ? start + announced : -1;
      if (end < start || !/^\s{0,2}endstream/.test(source.slice(end, end + 12)))
        end = source.indexOf("endstream", start);
      if (end < 0) end = source.length;
      this.objects.set(Number(m[1]), new Stream(value, start, end));
      find.lastIndex = end;
    }
  }
  unpack(stream) {
    const body = this.decode(stream),
      count = this.number(stream.dict, "N"),
      first = this.number(stream.dict, "First"),
      head = new Lexer(body);
    for (let i = 0; i < Math.min(count, MAX.objects - this.objects.size); i++) {
      const id = head.next(),
        offset = head.next();
      if (!Number.isInteger(id) || !Number.isInteger(offset)) return;
      const known = this.objects.get(id);
      // Un objet écrit après coup hors du paquet remplace celui du paquet.
      if (known === undefined || known === null) this.objects.set(id, new Lexer(body, first + offset).next());
    }
  }
  get(value) {
    for (let i = 0; value instanceof Ref; i++) {
      if (i > 20) return null;
      value = this.objects.get(value.id);
    }
    return value ?? null;
  }
  field(dict, key) {
    return dict instanceof Map ? this.get(dict.get(key)) : null;
  }
  name(dict, key) {
    const value = this.field(dict, key);
    return value instanceof Name ? value.value : null;
  }
  number(dict, key, fallback = 0) {
    const value = this.field(dict, key);
    return typeof value === "number" ? value : fallback;
  }
  dict(value) {
    const found = this.get(value);
    return found instanceof Stream ? found.dict : found instanceof Map ? found : new Map();
  }
  streams(type) {
    return [...this.objects.values()].filter((v) => v instanceof Stream && this.name(v.dict, "Type") === type);
  }
  decode(stream) {
    if (stream.decoded !== undefined) return stream.decoded;
    let data = Buffer.from(this.source.slice(stream.start, stream.end), "latin1");
    const list = (key) => {
      const value = this.field(stream.dict, key);
      return (Array.isArray(value) ? value : value === null ? [] : [value]).map((v) => this.get(v));
    };
    const parms = list("DecodeParms");
    list("Filter").forEach((filter, i) => {
      const kind = filter instanceof Name ? filter.value : "";
      if (kind === "FlateDecode" || kind === "Fl") data = predict(this.inflate(data), this.dict(parms[i]), this);
      else if (kind === "ASCIIHexDecode" || kind === "AHx")
        data = Buffer.from(
          data
            .toString("latin1")
            .split(">")[0]
            .replace(/[^0-9A-Fa-f]/g, ""),
          "hex",
        );
      else if (kind === "ASCII85Decode" || kind === "A85") data = ascii85(data.toString("latin1"));
      else data = Buffer.alloc(0);
    });
    return (stream.decoded = data.toString("latin1"));
  }
  inflate(data) {
    if (this.budget <= 0) refuse("PDF trop lourd une fois ouvert.");
    let out;
    try {
      // Une fin manquante est tolérée ; une taille démesurée, non.
      out = zlib.inflateSync(data, {
        finishFlush: zlib.constants.Z_SYNC_FLUSH,
        maxOutputLength: Math.min(MAX.stream, this.budget),
      });
    } catch (error) {
      if (error.code === "ERR_BUFFER_TOO_LARGE") refuse("PDF trop lourd une fois ouvert.");
      return Buffer.alloc(0);
    }
    this.budget -= out.length;
    return out;
  }
  pages() {
    const roots = this.trailers.map((t) => this.dict(t.get("Root")));
    for (const s of this.streams("XRef")) roots.push(this.dict(s.dict.get("Root")));
    for (const v of this.objects.values()) if (this.name(v, "Type") === "Catalog") roots.push(v);
    const root = roots.reverse().find((r) => this.dict(r.get("Pages")).size) ?? new Map();
    const pages = [],
      seen = new Set();
    const visit = (value, inherited, depth) => {
      const node = this.get(value);
      if (!(node instanceof Map) || seen.has(node) || depth > MAX.depth || pages.length >= MAX.pages) return;
      seen.add(node);
      const resources = node.has("Resources") ? this.dict(node.get("Resources")) : inherited;
      const kids = this.field(node, "Kids");
      if (Array.isArray(kids)) for (const kid of kids) visit(kid, resources, depth + 1);
      else pages.push({ node, resources });
    };
    visit(root.get("Pages"), new Map(), 0);
    return pages;
  }
}
/** Prédicteurs PNG : chaque ligne est codée par rapport à la précédente. */
function predict(data, parms, doc) {
  if (doc.number(parms, "Predictor", 1) < 10) return data;
  const width = Math.max(1, (doc.number(parms, "Colors", 1) * doc.number(parms, "BitsPerComponent", 8)) >> 3),
    row = Math.ceil(
      (doc.number(parms, "Colors", 1) * doc.number(parms, "BitsPerComponent", 8) * doc.number(parms, "Columns", 1)) / 8,
    );
  if (row > 1_000_000) return Buffer.alloc(0);
  const rows = Math.floor(data.length / (row + 1)),
    out = Buffer.alloc(rows * row);
  for (let y = 0; y < rows; y++) {
    const type = data[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const left = x >= width ? out[y * row + x - width] : 0,
        up = y ? out[(y - 1) * row + x] : 0,
        corner = y && x >= width ? out[(y - 1) * row + x - width] : 0;
      const p = left + up - corner,
        [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][type] ?? 0;
      out[y * row + x] = data[y * (row + 1) + 1 + x] + guess;
    }
  }
  return out;
}
function ascii85(text) {
  const out = [];
  let group = [];
  for (const c of text.split("~>")[0].replace(/\s/g, "")) {
    if (c === "z" && !group.length) {
      out.push(0, 0, 0, 0);
      continue;
    }
    group.push(c.charCodeAt(0) - 33);
    if (group.length === 5) {
      const n = group.reduce((a, b) => a * 85 + b, 0);
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      group = [];
    }
  }
  if (group.length > 1) {
    const kept = group.length - 1;
    while (group.length < 5) group.push(84);
    const n = group.reduce((a, b) => a * 85 + b, 0);
    out.push(...[(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].slice(0, kept));
  }
  return Buffer.from(out);
}

// Noms de glyphes : base + accent, puis les signes usuels.
const ACCENTS = { grave: "\u0300", acute: "\u0301", circumflex: "\u0302", tilde: "\u0303", dieresis: "\u0308" };
Object.assign(ACCENTS, { ring: "\u030a", caron: "\u030c", cedilla: "\u0327", ogonek: "\u0328", macron: "\u0304" });
const SIGNS = Object.fromEntries(
  `space:20 exclam:21 quotedbl:22 numbersign:23 dollar:24 percent:25 ampersand:26 quotesingle:27 parenleft:28 parenright:29
  asterisk:2A plus:2B comma:2C hyphen:2D period:2E slash:2F zero:30 one:31 two:32 three:33 four:34 five:35 six:36 seven:37
  eight:38 nine:39 colon:3A semicolon:3B less:3C equal:3D greater:3E question:3F at:40 bracketleft:5B backslash:5C
  bracketright:5D asciicircum:5E underscore:5F grave:60 braceleft:7B bar:7C braceright:7D asciitilde:7E exclamdown:A1 cent:A2
  sterling:A3 yen:A5 section:A7 dieresis:A8 copyright:A9 ordfeminine:AA guillemotleft:AB registered:AE degree:B0 plusminus:B1
  acute:B4 mu:B5 paragraph:B6 periodcentered:B7 cedilla:B8 ordmasculine:BA guillemotright:BB onequarter:BC onehalf:BD
  threequarters:BE questiondown:BF AE:C6 ae:E6 OE:152 oe:153 Oslash:D8 oslash:F8 germandbls:DF Eth:D0 eth:F0 Thorn:DE thorn:FE
  dotlessi:131 Lslash:141 lslash:142 quoteleft:2018 quoteright:2019 quotesinglbase:201A quotedblleft:201C quotedblright:201D
  quotedblbase:201E bullet:2022 endash:2013 emdash:2014 ellipsis:2026 guilsinglleft:2039 guilsinglright:203A Euro:20AC
  trademark:2122 minus:2212 multiply:D7 divide:F7 fraction:2044 dagger:2020 daggerdbl:2021 nbspace:A0 sfthyphen:AD
  ff:FB00 fi:FB01 fl:FB02 ffi:FB03 ffl:FB04 arrowright:2192 checkbold:2713`
    .split(/\s+/)
    .map((pair) => pair.split(":"))
    .map(([name, code]) => [name, String.fromCodePoint(parseInt(code, 16))]),
);
function glyph(name) {
  if (Object.hasOwn(SIGNS, name)) return SIGNS[name];
  if (/^[A-Za-z]$/.test(name)) return name;
  const code = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{4,6}))/.exec(name);
  if (code) return safeCode(parseInt(code[1] ?? code[2], 16));
  const [, base, accent] = /^([A-Za-z])([a-z]+)$/.exec(name) ?? [];
  if (accent && Object.hasOwn(ACCENTS, accent)) return (base + ACCENTS[accent]).normalize("NFC");
  return name.includes(".") && !name.startsWith(".") ? glyph(name.split(".")[0]) : "";
}
const safeCode = (n) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");
const utf16 = (hex) => {
  const units = hex.replace(/\s/g, "").match(/.{4}/g) ?? [hex.replace(/\s/g, "").padStart(4, "0")];
  return String.fromCharCode(...units.slice(0, 16).map((u) => parseInt(u, 16)));
};
/** Table « code du document → texte » jointe à la police. */
function unicodeMap(text) {
  const map = new Map(),
    H = "<([0-9A-Fa-f\\s]+)>\\s*",
    int = (h) => parseInt(h.replace(/\s/g, ""), 16);
  for (const [, block] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, from, to] of block.matchAll(new RegExp(H + H, "g"))) map.set(int(from), utf16(to));
  for (const [, block] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const m of block.matchAll(new RegExp(H + H + "(?:" + H + "|\\[([^\\]]*)\\])", "g"))) {
      const [low, high] = [int(m[1]), int(m[2])];
      const each = m[4] && [...m[4].matchAll(new RegExp(H, "g"))].map((x) => utf16(x[1]));
      const start = m[3] && utf16(m[3]);
      for (let c = low; c <= Math.min(high, low + 65535) && map.size < 100000; c++) {
        const value = each
          ? each[c - low]
          : start.slice(0, -1) + String.fromCharCode(start.charCodeAt(start.length - 1) + c - low);
        if (value) map.set(c, value);
      }
    }
  return map;
}
// Polices standard sans largeurs : une estimation suffit pour reconnaître un espace entre deux mots.
const guessWidth = (char) =>
  /[ilj.,:;'|!()[\]ftI \u00a0]/.test(char) ? 290 : /[mwMW@%—]/.test(char) ? 860 : /[A-Z]/.test(char) ? 690 : 540;

function loadFont(doc, dict) {
  const composite = doc.name(dict, "Subtype") === "Type0",
    base = composite ? doc.dict((doc.field(dict, "DescendantFonts") ?? [])[0]) : dict,
    stream = doc.field(dict, "ToUnicode"),
    unicode = stream instanceof Stream ? unicodeMap(doc.decode(stream)) : new Map(),
    widths = new Map();
  let fallback = null,
    codes = null;
  if (composite) {
    fallback = doc.number(base, "DW", 1000);
    const list = (doc.field(base, "W") ?? []).map((v) => doc.get(v));
    for (let i = 0; i < list.length && widths.size < 70000;) {
      if (Array.isArray(list[i + 1])) {
        list[i + 1].forEach((w, n) => widths.set(list[i] + n, doc.get(w)));
        i += 2;
      } else {
        for (let c = list[i]; c <= Math.min(list[i + 1], list[i] + 65535); c++) widths.set(c, list[i + 2]);
        i += 3;
      }
    }
  } else {
    const first = doc.number(base, "FirstChar");
    (doc.field(base, "Widths") ?? []).slice(0, 256).forEach((w, n) => widths.set(first + n, doc.get(w)));
    const encoding = doc.field(dict, "Encoding"),
      name = encoding instanceof Name ? encoding.value : doc.name(encoding, "BaseEncoding");
    const decoder = new TextDecoder(name === "MacRomanEncoding" ? "macintosh" : "windows-1252");
    codes = Array.from({ length: 256 }, (_, c) => (c < 32 ? "" : decoder.decode(Uint8Array.of(c))));
    let at = 0;
    for (const item of doc.field(encoding, "Differences") ?? []) {
      if (typeof item === "number") at = item;
      else if (item instanceof Name) codes[at++] = glyph(item.value);
    }
  }
  // Police de symboles dessinée (Type3) : ses largeurs sont dans une autre unité.
  const matrix = doc.name(dict, "Subtype") === "Type3" ? doc.field(dict, "FontMatrix") : null,
    unit = Array.isArray(matrix) && typeof matrix[0] === "number" ? Math.abs(matrix[0]) : 0.001;
  return {
    /** Caractères d'une chaîne : texte, largeur relative à la taille, et si le code vaut un espace. */
    read(bytes) {
      const out = [];
      for (let i = 0; i + (composite ? 1 : 0) < bytes.length; i += composite ? 2 : 1) {
        const code = composite ? (bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1) : bytes.charCodeAt(i);
        const text = unicode.get(code) ?? codes?.[code] ?? "";
        const width = widths.get(code) ?? fallback ?? guessWidth(text);
        out.push({ text, width: (typeof width === "number" ? width : 500) * unit, blank: !composite && code === 32 });
      }
      return out;
    },
  };
}

const multiply = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];
const IDENTITY = [1, 0, 0, 1, 0, 0];

/** Suit les ordres d'affichage d'une page et rend les morceaux de texte avec leur place. */
function show(doc, body, resources, page, ctm = IDENTITY, depth = 0) {
  const lexer = new Lexer(body),
    fonts = doc.dict(resources.get("Font")),
    objects = doc.dict(resources.get("XObject")),
    saved = [];
  let state = { ctm, font: null, size: 0, gap: 0, word: 0, scale: 1, leading: 0, rise: 0 },
    line = IDENTITY,
    matrix = IDENTITY,
    stack = [];
  const move = (x, y) => (matrix = line = multiply([1, 0, 0, 1, x, y], line));
  const write = (bytes) => {
    if (!state.font) return;
    for (const { text, width, blank } of state.font.read(bytes)) {
      const place = multiply([state.size * state.scale, 0, 0, state.size, 0, state.rise], multiply(matrix, state.ctm));
      const advance = (width * state.size + state.gap + (blank ? state.word : 0)) * state.scale;
      const after = multiply([1, 0, 0, 1, advance - state.gap * state.scale, 0], multiply(matrix, state.ctm));
      page.glyphs++;
      if (!text) page.unknown++;
      page.add(text, place[4], place[5], after[4], Math.hypot(place[2], place[3]) || 1);
      matrix = multiply([1, 0, 0, 1, advance, 0], matrix);
    }
  };
  const number = (i) => (typeof stack.at(i) === "number" ? stack.at(i) : 0);
  const six = () => stack.slice(-6).map((v) => (typeof v === "number" ? v : 0));
  for (;;) {
    const item = lexer.next();
    if (item === END || page.full()) return;
    if (!(item instanceof Word)) {
      stack.push(item);
      if (stack.length > 512) stack = stack.slice(-64);
      continue;
    }
    switch (item.value) {
      case "q":
        if (saved.length < 512) saved.push({ ...state });
        break;
      case "Q":
        state = saved.pop() ?? state;
        break;
      case "cm":
        if (stack.length >= 6) state.ctm = multiply(six(), state.ctm);
        break;
      case "BT":
        matrix = line = IDENTITY;
        break;
      case "Tf": {
        const name = stack.at(-2);
        const dict = name instanceof Name ? doc.dict(fonts.get(name.value)) : new Map();
        if (!page.fonts.has(dict)) page.fonts.set(dict, loadFont(doc, dict));
        state.font = page.fonts.get(dict);
        state.size = number(-1);
        break;
      }
      case "Tc":
        state.gap = number(-1);
        break;
      case "Tw":
        state.word = number(-1);
        break;
      case "Tz":
        state.scale = number(-1) / 100 || 1;
        break;
      case "TL":
        state.leading = number(-1);
        break;
      case "Ts":
        state.rise = number(-1);
        break;
      case "Td":
        move(number(-2), number(-1));
        break;
      case "TD":
        state.leading = -number(-1);
        move(number(-2), number(-1));
        break;
      case "Tm":
        if (stack.length >= 6) matrix = line = six();
        break;
      case "T*":
        move(0, -state.leading);
        break;
      case "'":
      case '"':
        if (item.value === '"') [state.word, state.gap] = [number(-3), number(-2)];
        move(0, -state.leading);
        if (stack.at(-1) instanceof Text) write(stack.at(-1).bytes);
        break;
      case "Tj":
        if (stack.at(-1) instanceof Text) write(stack.at(-1).bytes);
        break;
      case "TJ":
        for (const part of Array.isArray(stack.at(-1)) ? stack.at(-1) : [])
          if (part instanceof Text) write(part.bytes);
          else if (typeof part === "number")
            matrix = multiply([1, 0, 0, 1, (-part / 1000) * state.size * state.scale, 0], matrix);
        break;
      case "Do": {
        const name = stack.at(-1);
        const form = name instanceof Name ? doc.get(objects.get(name.value)) : null;
        if (!(form instanceof Stream) || doc.name(form.dict, "Subtype") !== "Form" || depth >= 8) break;
        const own = doc.field(form.dict, "Matrix");
        const inner = Array.isArray(own) && own.length === 6 ? multiply(own.map(Number), state.ctm) : state.ctm;
        const used = form.dict.has("Resources") ? doc.dict(form.dict.get("Resources")) : resources;
        show(doc, doc.decode(form), used, page, inner, depth + 1);
        break;
      }
      case "ID": {
        // Image dans le texte de la page : ses octets ne sont pas des ordres.
        const end = /\sEI(?=[\s]|$)/g;
        end.lastIndex = lexer.at;
        const found = end.exec(body);
        lexer.at = found ? found.index + 3 : body.length;
      }
    }
    stack = [];
  }
}
/** Assemble les caractères dans l'ordre du document : espaces et lignes viennent de leur position. */
function writer(budget) {
  let out = "",
    last = null;
  return {
    fonts: new Map(),
    glyphs: 0,
    unknown: 0,
    full: () => out.length > budget,
    text: () => out,
    add(text, x, y, end, size) {
      if (last) {
        const height = Math.max(size, last.size),
          down = Math.abs(y - last.y),
          gap = x - last.end;
        if (down > height * 0.55 || gap < -height * 1.5) out += down > height * 1.9 ? "\n\n" : "\n";
        else if (gap > height * 2.5) out += "   ";
        else if (gap > height * 0.17 && !/\s$/.test(out) && text !== " ") out += " ";
      }
      out += text;
      last = { y, end, size };
    },
  };
}

/** Anciens fichiers LaTeX : l'accent est dessiné à part, avant sa lettre (la cédille, après). */
const LOOSE = { "´": "\u0301", ˆ: "\u0302", "¨": "\u0308", "˜": "\u0303", "`": "\u0300" };
const accents = (text) =>
  text
    .replace(/([´ˆ¨˜])[ ]?([A-Za-zı])/g, (_, a, c) => (c === "ı" ? "i" : c) + LOOSE[a])
    .replace(/`[ ]?([AEUaeu])/g, "$1\u0300")
    .replace(/([cC])[ ]?¸/g, "$1\u0327")
    .normalize("NFC");

/** `null` si le PDF n'a pas de texte lisible : page scannée, ou police sans correspondance avec des lettres. */
export function readPdf(bytes) {
  const doc = new Document(bytes),
    pages = doc.pages();
  if (!pages.length) refuse("PDF illisible : aucune page trouvée.");
  const parts = [];
  let glyphs = 0,
    unknown = 0,
    length = 0;
  for (const { node, resources } of pages) {
    const page = writer(MAX.text - length);
    const contents = doc.field(node, "Contents");
    const body = (Array.isArray(contents) ? contents : [contents])
      .map((c) => doc.get(c))
      .filter((c) => c instanceof Stream)
      .map((c) => doc.decode(c))
      .join("\n");
    show(doc, body, resources, page);
    glyphs += page.glyphs;
    unknown += page.unknown;
    length += page.text().length;
    parts.push(page.text());
    if (length >= MAX.text) break;
  }
  const text = tidy(accents(parts.join("\n\n")).normalize("NFKC").replaceAll("\t", " "));
  if (!text || unknown > glyphs * 0.2) return null;
  return { text, pages: pages.length };
}
