// Excel format: ONE ROW PER TEST CASE. The Steps cell holds one step per line ("1. ...", "2. ...");
// the Step Expected Results cell uses the same numbers. Test case ids are assigned automatically, so the
// template has no TC ID column (an export has one for reference; import ignores it).
export const HEADERS = ['Application', 'Module Path', 'Description', 'Expected Result', 'Status', 'Steps', 'Step Expected Results', 'Type'];
export const exportHeaders = () => ['TC ID', 'Description', 'Steps', 'Expected Result', 'Status', 'Application', 'Module Path', 'Step Expected Results', 'Type'];

const flat = (s) => String(s || '').replace(/\s*\r?\n\s*/g, ' ').trim();
const numbered = (list) => list.map(([n, text]) => `${n}. ${flat(text)}`).join('\n');

// Export: TC ID first (import ignores it). Template (withId=false): the same columns without TC ID.
export function casesToRows(cases, withId = true) {
  return cases.map((t) => [...(withId ? [t.tc_code] : []), t.description, numbered(t.steps.map((s, i) => [i + 1, s.action])), t.expected_result,
    t.status, t.application, t.module_path, numbered(t.steps.map((s, i) => [i + 1, s.expected]).filter(([, text]) => flat(text))), t.type || '']);
}

// "1. a\n2. b" -> Map(1->'a', 2->'b'). Without any numbers, each line is its own step.
export function parseNumbered(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const any = lines.some((l) => /^\d+\s*[.)]/.test(l));
  const out = new Map();
  let last = 0;
  for (const line of lines) {
    const m = /^(\d+)\s*[.)]\s*(.*)$/.exec(line);
    if (m) { last = Number(m[1]); out.set(last, m[2]); }
    else if (any && last) out.set(last, `${out.get(last)} ${line}`.trim());
    else { last = out.size + 1; out.set(last, line); }
  }
  return out;
}

// rows: arrays of strings, header row first. Returns { cases, errors }.
export function rowsToCases(rows) {
  const errors = [], cases = [];
  const head = (rows[0] || []).map((h) => String(h).trim().toLowerCase());
  const col = Object.fromEntries([...HEADERS, 'TC ID'].map((h) => [h, head.indexOf(h.toLowerCase())]));
  for (const h of ['Application', 'Description']) if (col[h] < 0) errors.push(`Missing column "${h}" in row 1`);
  if (errors.length) return { cases, errors };
  const get = (r, h) => (col[h] < 0 ? '' : String(r[col[h]] ?? '').trim());
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    if (r.every((c) => !String(c ?? '').trim())) return;
    if (!get(r, 'Description')) return errors.push(`Row ${line}: Description is required`);
    if (!get(r, 'Application')) return errors.push(`Row ${line}: Application is required`);
    const actions = parseNumbered(get(r, 'Steps')), expected = parseNumbered(get(r, 'Step Expected Results'));
    const nums = [...new Set([...actions.keys(), ...expected.keys()])].sort((a, b) => a - b);
    cases.push({ line, application: get(r, 'Application'), modulePath: get(r, 'Module Path'), description: get(r, 'Description'),
      expected_result: get(r, 'Expected Result'), type: get(r, 'Type'), status: get(r, 'Status') || 'Draft',
      steps: nums.map((n) => ({ action: actions.get(n) || '', expected: expected.get(n) || '' })) });
  });
  if (!cases.length && !errors.length) errors.push('No test cases found');
  return { cases, errors };
}

// Thin exceljs wrappers (exceljs is loaded only when needed).
export async function buildWorkbook(headers, rows) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Test Cases');
  ws.addRow(headers).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  headers.forEach((h, i) => {
    ws.getColumn(i + 1).width = ['Description', 'Steps', 'Step Expected Results', 'Expected Result'].includes(h) ? 46 : 18;
    ws.getColumn(i + 1).alignment = { wrapText: true, vertical: 'top' };
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export async function readRows(buffer) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const rows = [];
  wb.worksheets[0]?.eachRow({ includeEmpty: false }, (row) => rows.push(Array.from({ length: 12 }, (_, n) => row.getCell(n + 1).text)));
  return rows;
}
