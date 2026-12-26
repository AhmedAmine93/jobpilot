/** Lecture d'un CSV d'offres : séparateur « ; » ou « , », guillemets doublés, colonnes title et company obligatoires. */
export function parseCsv(input: string): Record<string, string>[] {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = text.split(/\r?\n/, 1)[0].includes(';') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = (): void => {
    row.push(cell);
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delimiter && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cell += c;
  }
  if (quoted) throw new Error('CSV invalide : guillemets non fermés');
  if (cell || row.length) endRow();
  const headers = (rows.shift() ?? []).map((h) => h.trim());
  if (!headers.includes('title') || !headers.includes('company'))
    throw new Error('Le CSV doit contenir title et company.');
  return rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] || ''])));
}

/** Écriture d'un CSV lisible par un tableur. Une cellule commençant par = + - @ est neutralisée. */
export function toCsv(keys: readonly string[], rows: Record<string, unknown>[]): string {
  const cell = (value: unknown): string => {
    const text = typeof value === 'object' ? '' : String((value as string | number | boolean | undefined) ?? '');
    return '"' + (/^[=+\-@]/.test(text) ? "'" + text : text).replace(/"/g, '""') + '"';
  };
  return '\ufeff' + [keys.join(';'), ...rows.map((r) => keys.map((k) => cell(r[k])).join(';'))].join('\r\n');
}
