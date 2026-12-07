export interface CsvWorkerRequest {
  headers: string[];
  rows: Array<Array<string | number | boolean | null | undefined>>;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

self.onmessage = (event: MessageEvent<CsvWorkerRequest>): void => {
  const { headers, rows } = event.data;
  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }

  self.postMessage(lines.join('\n'));
};
