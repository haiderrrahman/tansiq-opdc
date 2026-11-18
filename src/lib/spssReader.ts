/**
 * قارئ ملفات SPSS (.sav) داخل المتصفح — بلا خادم وبلا برنامج SPSS.
 * يدعم: الملفات المضغوطة وغير المضغوطة، الأسماء الطويلة، النصوص الطويلة جداً (>255)،
 * تسميات القيم (Value Labels)، التواريخ، الترميز العربي (UTF-8 أو windows-1256).
 * لا يدعم صيغة zsav (المضغوطة بـ zlib) — تُحفظ من SPSS بصيغة .sav العادية.
 */

export type SpssVariable = {
  name: string;          // الاسم (الطويل إن وُجد)
  shortName: string;
  label: string;         // التسمية الوصفية
  type: 'numeric' | 'string';
  width: number;         // عرض النص
  format: number;        // نوع صيغة العرض (تاريخ/رقم...)
  decimals: number;
  valueLabels?: Map<string, string>;
};

export type SpssData = {
  variables: SpssVariable[];
  rows: (string | number | null)[][]; // القيم الخام (أرقام أو نصوص)
  encoding: string;
  fileLabel: string;
  caseCount: number;
};

const SYSMIS_HI = 0xffefffff; // -DBL_MAX
const DATE_FORMATS = new Set([20, 22, 23, 24, 28, 29, 30, 38, 39, 41]);
const DATETIME_FORMATS = new Set([22, 41]);
const TIME_FORMATS = new Set([21, 25, 40]);

function codepageToLabel(cp: number): string {
  if (cp === 65001) return 'utf-8';
  if (cp === 1256) return 'windows-1256';
  if (cp === 1252) return 'windows-1252';
  if (cp === 28596) return 'iso-8859-6';
  if (cp === 708) return 'iso-8859-6';
  if (cp === 2 || cp === 3) return 'windows-1252';
  return 'utf-8';
}

class Reader {
  pos = 0;
  le = true;
  constructor(public view: DataView, public bytes: Uint8Array) {}
  i32() { const v = this.view.getInt32(this.pos, this.le); this.pos += 4; return v; }
  f64() { const v = this.view.getFloat64(this.pos, this.le); this.pos += 8; return v; }
  raw(n: number) { const b = this.bytes.subarray(this.pos, this.pos + n); this.pos += n; return b; }
  skip(n: number) { this.pos += n; }
  eof() { return this.pos >= this.bytes.length; }
}

export async function readSpssFile(file: File | Blob): Promise<SpssData> {
  const buf = new Uint8Array(await file.arrayBuffer());
  return parseSpss(buf);
}

export function parseSpss(bytes: Uint8Array): SpssData {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const r = new Reader(view, bytes);
  const magic = String.fromCharCode(...Array.from(bytes.subarray(0, 4)));
  if (magic === '$FL3') throw new Error('الملف بصيغة SPSS المضغوطة (zsav). احفظه من SPSS بصيغة .sav عادية (بدون ضغط) ثم أعد المحاولة.');
  if (magic !== '$FL2') throw new Error('هذا ليس ملف SPSS صالح (.sav).');

  // الترويسة 176 بايت
  r.pos = 64;
  const layoutLE = view.getInt32(64, true);
  r.le = layoutLE === 2 || layoutLE === 3;
  r.pos = 68;
  r.i32(); // nominal_case_size
  const compression = r.i32();
  r.i32(); // weight index
  const ncases = r.i32();
  const bias = r.f64();
  r.skip(9 + 8);
  const fileLabelRaw = r.raw(64);
  r.skip(3);
  if (compression === 2) throw new Error('الملف مضغوط بصيغة zlib. احفظه من SPSS بصيغة .sav عادية ثم أعد المحاولة.');

  type RawVar = { type: number; shortName: string; nameBytes?: Uint8Array; label: Uint8Array | null; print: number; isCont: boolean };
  const rawVars: RawVar[] = [];
  const labelSets: { pairs: { value: Uint8Array; label: Uint8Array }[]; varIdx: number[] }[] = [];
  let encodingLabel = '';
  let codepage = 0;
  let longNamesRaw: Uint8Array | null = null;
  let veryLongRaw: Uint8Array | null = null;
  const longStringLabelsRaw: Uint8Array[] = [];

  // السجلات حتى نهاية القاموس (999)
  for (;;) {
    if (r.eof()) throw new Error('الملف ناقص أو تالف.');
    const recType = r.i32();
    if (recType === 2) {
      const type = r.i32();
      const hasLabel = r.i32();
      const nMissing = r.i32();
      const print = r.i32();
      r.i32(); // write
      const name = r.raw(8);
      let label: Uint8Array | null = null;
      if (hasLabel === 1) {
        const len = r.i32();
        label = r.raw(len);
        r.skip((4 - (len % 4)) % 4);
      }
      if (nMissing !== 0) r.skip(Math.abs(nMissing) * 8);
      rawVars.push({ type, shortName: '', nameBytes: new Uint8Array(name), label, print, isCont: type === -1 } as any);
    } else if (recType === 3) {
      const count = r.i32();
      const pairs: { value: Uint8Array; label: Uint8Array }[] = [];
      for (let i = 0; i < count; i++) {
        const value = r.raw(8);
        const len = bytes[r.pos]; r.skip(1);
        const label = r.raw(len);
        r.skip((8 - ((len + 1) % 8)) % 8);
        pairs.push({ value, label });
      }
      const rec4 = r.i32();
      if (rec4 !== 4) throw new Error('بنية تسميات القيم غير متوقعة في الملف.');
      const n = r.i32();
      const varIdx: number[] = [];
      for (let i = 0; i < n; i++) varIdx.push(r.i32());
      labelSets.push({ pairs, varIdx });
    } else if (recType === 6) {
      const n = r.i32();
      r.skip(n * 80);
    } else if (recType === 7) {
      const subtype = r.i32();
      const size = r.i32();
      const count = r.i32();
      const data = r.raw(size * count);
      if (subtype === 3 && count >= 8) {
        const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
        codepage = dv.getInt32(7 * 4, r.le);
      } else if (subtype === 13) longNamesRaw = data;
      else if (subtype === 14) veryLongRaw = data;
      else if (subtype === 20) encodingLabel = new TextDecoder('ascii').decode(data).trim();
      else if (subtype === 21) longStringLabelsRaw.push(data);
    } else if (recType === 999) {
      r.i32();
      break;
    } else {
      throw new Error(`سجل غير معروف في الملف (${recType}).`);
    }
  }

  const enc = (encodingLabel || codepageToLabel(codepage) || 'utf-8').toLowerCase();
  let decoder: TextDecoder;
  try { decoder = new TextDecoder(enc); } catch { decoder = new TextDecoder('utf-8'); }
  const dec = (b: Uint8Array) => decoder.decode(b).replace(/\u0000/g, '').replace(/\s+$/, '');
  rawVars.forEach((rv) => { if (rv.nameBytes) rv.shortName = dec(rv.nameBytes).trim(); });
  const sameName = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

  // المتغيرات الفعلية (بلا سجلات الاستمرار) وموقع كل منها في السطر
  type Seg = { varIndex: number; elements: number; isString: boolean };
  const segs: Seg[] = [];
  const vars: (SpssVariable & { dictIndex: number })[] = [];
  rawVars.forEach((rv, dictIdx) => {
    if (rv.isCont) { if (segs.length) segs[segs.length - 1].elements += 1; return; }
    const fmt = (rv.print >> 16) & 0xff;
    vars.push({
      name: rv.shortName, shortName: rv.shortName,
      label: rv.label ? dec(rv.label) : '',
      type: rv.type === 0 ? 'numeric' : 'string',
      width: rv.type > 0 ? rv.type : 0,
      format: fmt, decimals: rv.print & 0xff,
      dictIndex: dictIdx + 1,
    });
    segs.push({ varIndex: vars.length - 1, elements: 1, isString: rv.type > 0 });
  });

  // الأسماء الطويلة
  if (longNamesRaw) {
    dec(longNamesRaw).split('\t').forEach((pair) => {
      const [short, long] = pair.split('=');
      const v = vars.find((x) => sameName(x.shortName, short || ''));
      if (v && long) v.name = long.trim();
    });
  }

  // تسميات القيم
  const varByDict = new Map(vars.map((v) => [v.dictIndex, v]));
  labelSets.forEach((set) => {
    set.varIdx.forEach((di) => {
      const v = varByDict.get(di);
      if (!v) return;
      const m = v.valueLabels || new Map<string, string>();
      set.pairs.forEach(({ value, label }) => {
        let key: string;
        if (v.type === 'numeric') {
          const dv = new DataView(value.buffer, value.byteOffset, 8);
          key = String(dv.getFloat64(0, r.le));
        } else key = dec(value);
        m.set(key, dec(label));
      });
      v.valueLabels = m;
    });
  });
  // تسميات قيم النصوص الطويلة (subtype 21)
  longStringLabelsRaw.forEach((data) => {
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let p = 0;
    while (p + 4 <= data.length) {
      const nameLen = dv.getInt32(p, r.le); p += 4;
      const vname = dec(data.subarray(p, p + nameLen)); p += nameLen;
      p += 4; // width
      const n = dv.getInt32(p, r.le); p += 4;
      const v = vars.find((x) => sameName(x.shortName, vname) || x.name === vname);
      const m = v?.valueLabels || new Map<string, string>();
      for (let i = 0; i < n; i++) {
        const vl = dv.getInt32(p, r.le); p += 4;
        const val = dec(data.subarray(p, p + vl)); p += vl;
        const ll = dv.getInt32(p, r.le); p += 4;
        const lab = dec(data.subarray(p, p + ll)); p += ll;
        m.set(val, lab);
      }
      if (v) v.valueLabels = m;
    }
  });

  // النصوص الطويلة جداً (>255): تُجمع من عدة متغيرات مقطعية
  const merge: { head: number; parts: number[]; width: number }[] = [];
  if (veryLongRaw) {
    dec(veryLongRaw).split(/[\t\u0000]+/).forEach((pair) => {
      const [short, w] = pair.split('=');
      if (!short || !w) return;
      const idx = vars.findIndex((x) => sameName(x.shortName, short));
      if (idx < 0) return;
      const width = parseInt(w, 10);
      const nseg = Math.ceil(width / 252);
      merge.push({ head: idx, parts: Array.from({ length: nseg - 1 }, (_, k) => idx + 1 + k), width });
      vars[idx].width = width;
    });
  }
  const dropped = new Set<number>();
  merge.forEach((m) => m.parts.forEach((p) => dropped.add(p)));

  // قراءة البيانات
  const totalElements = segs.reduce((n, s) => n + s.elements, 0);
  const rows: (string | number | null)[][] = [];
  const readCaseElements = makeElementReader(r, bytes, compression, bias);
  const maxCases = ncases >= 0 ? ncases : Number.MAX_SAFE_INTEGER;
  for (let c = 0; c < maxCases; c++) {
    const els = readCaseElements(totalElements);
    if (!els) break;
    const raw: (string | number | null)[] = new Array(vars.length);
    const strBytes: (Uint8Array | null)[] = new Array(vars.length).fill(null);
    let e = 0;
    segs.forEach((s) => {
      if (s.isString) {
        const parts = els.slice(e, e + s.elements);
        const b = new Uint8Array(parts.length * 8);
        parts.forEach((p, i) => b.set(p.bytes || new Uint8Array(8).fill(32), i * 8));
        const w = Math.min(vars[s.varIndex].width > 255 ? 255 : vars[s.varIndex].width, b.length);
        strBytes[s.varIndex] = b.subarray(0, w);
      } else {
        raw[s.varIndex] = els[e].num;
      }
      e += s.elements;
    });
    // دمج مقاطع النص الطويل جداً على مستوى البايت (كل مقطع 255 بايت) ثم فك الترميز
    const SEG = 255;
    merge.forEach((m) => {
      const pieces = [m.head, ...m.parts].map((i) => strBytes[i] || new Uint8Array(0));
      const total = new Uint8Array(pieces.reduce((n, p, i) => n + (i < pieces.length - 1 ? SEG : p.length), 0));
      let off = 0;
      pieces.forEach((p, i) => {
        const take = i < pieces.length - 1 ? p.subarray(0, SEG) : p;
        total.set(take, off); off += take.length;
        if (i < pieces.length - 1 && take.length < SEG) { total.fill(32, off, off + (SEG - take.length)); off += SEG - take.length; }
      });
      strBytes[m.head] = total;
    });
    strBytes.forEach((b, i) => { if (b) raw[i] = dec(b); });
    rows.push(dropped.size ? raw.filter((_, i) => !dropped.has(i)) : raw);
  }

  const outVars: SpssVariable[] = vars.filter((_, i) => !dropped.has(i)).map(({ dictIndex: _d, ...v }) => v);
  return {
    variables: outVars,
    rows,
    encoding: enc,
    fileLabel: dec(fileLabelRaw),
    caseCount: rows.length,
  };
}

type El = { num: number | null; bytes: Uint8Array | null };

function makeElementReader(r: Reader, bytes: Uint8Array, compression: number, bias: number) {
  const SPACES = new Uint8Array(8).fill(32);
  const readRawNum = (b: Uint8Array): number | null => {
    const dv = new DataView(b.buffer, b.byteOffset, 8);
    const hi = r.le ? dv.getUint32(4, true) : dv.getUint32(0, false);
    const lo = r.le ? dv.getUint32(0, true) : dv.getUint32(4, false);
    if (hi === SYSMIS_HI && lo === 0xffffffff) return null;
    const v = dv.getFloat64(0, r.le);
    return Number.isFinite(v) && v > -1.7e308 ? v : null;
  };
  if (compression === 0) {
    return (n: number): El[] | null => {
      if (r.pos + n * 8 > bytes.length) return null;
      const out: El[] = [];
      for (let i = 0; i < n; i++) {
        const b = r.raw(8);
        out.push({ num: readRawNum(b), bytes: b });
      }
      return out;
    };
  }
  let cmds: number[] = [];
  let ended = false;
  return (n: number): El[] | null => {
    if (ended) return null;
    const out: El[] = [];
    while (out.length < n) {
      if (cmds.length === 0) {
        if (r.pos + 8 > bytes.length) { ended = true; return null; }
        cmds = Array.from(r.raw(8));
      }
      const code = cmds.shift()!;
      if (code === 0) continue;
      if (code === 252) { ended = true; return null; }
      if (code === 253) {
        if (r.pos + 8 > bytes.length) { ended = true; return null; }
        const b = r.raw(8);
        out.push({ num: readRawNum(b), bytes: b });
      } else if (code === 254) out.push({ num: null, bytes: SPACES });
      else if (code === 255) out.push({ num: null, bytes: null });
      else {
        const v = code - bias;
        const b = new Uint8Array(8);
        new DataView(b.buffer).setFloat64(0, v, r.le);
        out.push({ num: v, bytes: b });
      }
    }
    return out;
  };
}

/** تحويل قيمة إلى نص للعرض/التصدير (تسميات القيم + التواريخ + أرقام كاملة بلا صيغة علمية) */
export function spssDisplayValue(v: SpssVariable, raw: string | number | null, useLabels = true): string {
  if (raw === null || raw === undefined) return '';
  if (v.type === 'string') {
    const s = String(raw);
    if (useLabels && v.valueLabels?.has(s)) return v.valueLabels.get(s)!;
    return s;
  }
  const n = raw as number;
  if (useLabels && v.valueLabels?.has(String(n))) return v.valueLabels.get(String(n))!;
  if (DATE_FORMATS.has(v.format)) {
    // الثواني منذ 14 تشرين الأول 1582
    const ms = (n - 12219379200) * 1000;
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return String(n);
    const ymd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    if (DATETIME_FORMATS.has(v.format)) return `${ymd} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    return ymd;
  }
  if (TIME_FORMATS.has(v.format)) {
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  if (Number.isInteger(n)) return BigInt(Math.round(n)).toString();
  return n.toFixed(Math.min(Math.max(v.decimals, 0), 6)).replace(/\.?0+$/, '');
}

/** جدول جاهز للعرض والتصدير: عناوين (التسمية أو الاسم) + صفوف نصية */
export function spssToTable(data: SpssData, useLabels = true): { header: string[]; rows: string[][] } {
  const header = data.variables.map((v) => (v.label || v.name).trim() || v.name);
  const rows = data.rows.map((row) => data.variables.map((v, i) => spssDisplayValue(v, row[i], useLabels)));
  return { header, rows };
}
