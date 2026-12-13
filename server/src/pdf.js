// Tiny dependency-free PDF writer (A4, Helvetica) used for test run reports. No package needed.
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const width = (s, size, bold) => [...s].reduce((n, ch) => { const c = ch.charCodeAt(0); return n + ((bold ? WB : W)[c - 32] ?? 556); }, 0) * size / 1000;
const clean = (s) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7e]/g, '?');
const esc = (s) => s.replace(/[\\()]/g, (m) => '\\' + m);
const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');

export class Pdf {
  constructor() { this.pages = []; this.w = 595; this.h = 842; this.m = 44; this.addPage(); }
  addPage() { this.ops = []; this.pages.push(this.ops); this.y = this.m; }
  need(h) { if (this.y + h > this.h - this.m) this.addPage(); }
  // y is measured from the top of the page
  text(s, x, y, { size = 10, bold = false, color = '#222222' } = {}) {
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${x.toFixed(1)} ${(this.h - y - size).toFixed(1)} Td (${esc(clean(s))}) Tj ET`);
  }
  rect(x, y, w, h, color) { this.ops.push(`${rgb(color)} rg ${x.toFixed(1)} ${(this.h - y - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`); }
  line(x1, y, x2, color = '#cccccc') { this.ops.push(`${rgb(color)} RG 0.5 w ${x1} ${(this.h - y).toFixed(1)} m ${x2} ${(this.h - y).toFixed(1)} l S`); }
  wrap(s, maxW, size, bold) {
    const out = []; let cur = '';
    for (const word of clean(s).split(' ')) {
      const t = cur ? cur + ' ' + word : word;
      if (width(t, size, bold) <= maxW || !cur) cur = t; else { out.push(cur); cur = word; }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }
  fit(s, maxW, size, bold) { s = clean(s); while (s.length > 1 && width(s, size, bold) > maxW) s = s.slice(0, -2) + '.'; return s; }
  heading(s, size = 14) { this.need(size + 14); this.y += 8; this.text(s, this.m, this.y, { size, bold: true }); this.y += size + 6; }
  para(s, { size = 10, color } = {}) {
    for (const l of this.wrap(s, this.w - 2 * this.m, size)) { this.need(size + 4); this.text(l, this.m, this.y, { size, color }); this.y += size + 4; }
  }
  // cols: [{ label, w (share), align }], rows: arrays of strings (or { t, color } cells)
  table(cols, rows) {
    const total = this.w - 2 * this.m, sum = cols.reduce((n, c) => n + c.w, 0);
    const xs = []; let x = this.m;
    for (const c of cols) { xs.push(x); x += total * c.w / sum; }
    const cw = (i) => total * cols[i].w / sum - 6;
    const put = (cell, i, y, opt) => {
      const t = this.fit(typeof cell === 'object' ? cell.t : cell, cw(i), opt.size, opt.bold);
      const dx = cols[i].align === 'right' ? cw(i) - width(t, opt.size, opt.bold) : 0;
      this.text(t, xs[i] + 3 + dx, y, { ...opt, color: (typeof cell === 'object' && cell.color) || opt.color });
    };
    const head = () => { this.need(40); this.rect(this.m, this.y, total, 16, '#eef1f5'); cols.forEach((c, i) => put(c.label, i, this.y + 3, { size: 9, bold: true, color: '#444444' })); this.y += 18; };
    head();
    for (const r of rows) {
      if (this.y + 15 > this.h - this.m) { this.addPage(); head(); }
      r.forEach((cell, i) => put(cell, i, this.y + 2, { size: 9, color: '#222222' }));
      this.y += 15; this.line(this.m, this.y, this.w - this.m);
    }
    this.y += 6;
  }
  bar(label, value, max, color, total) {
    this.need(18);
    this.text(label, this.m, this.y + 2, { size: 9 });
    const x0 = this.m + 90, full = 280;
    this.rect(x0, this.y + 2, full, 9, '#eef1f5');
    if (max) this.rect(x0, this.y + 2, Math.max(value ? 2 : 0, full * value / max), 9, color);
    this.text(`${value}${total ? '  (' + Math.round(100 * value / total) + '%)' : ''}`, x0 + full + 8, this.y + 2, { size: 9 });
    this.y += 16;
  }
  footer(left) {
    this.pages.forEach((ops, i) => {
      const t = `${clean(left)}   Page ${i + 1} of ${this.pages.length}`;
      ops.push(`BT /F1 8 Tf 0.5 0.5 0.5 rg ${this.m} 24 Td (${esc(t)}) Tj ET`);
    });
  }
  build() {
    const objs = [];
    const add = (s) => objs.push(s) && objs.length;
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(''); // pages placeholder
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const ids = this.pages.map((ops) => {
      const body = ops.join('\n');
      const content = add(`<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`);
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`);
    });
    objs[1] = `<< /Type /Pages /Count ${ids.length} /Kids [${ids.map((i) => i + ' 0 R').join(' ')}] >>`;
    let out = '%PDF-1.4\n'; const offs = [];
    objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = Buffer.byteLength(out);
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(out, 'latin1');
  }
}
