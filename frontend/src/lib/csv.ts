const BOM = '\uFEFF'; // faz o Excel abrir os acentos corretamente

export function toCsv(header: string[], rows: (string | null)[][]) {
  const cell = (value: string | null) => {
    let text = value ?? '';
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // evita que o Excel interprete como fórmula
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return BOM + [header, ...rows].map((row) => row.map(cell).join(';')).join('\r\n');
}

export function downloadCsv(name: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
