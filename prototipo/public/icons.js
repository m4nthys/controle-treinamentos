// Ícones da interface: um único conjunto, todos em traço, na mesma grade (24×24),
// com a mesma espessura e na cor do texto. Novo ícone? Siga o mesmo padrão.
const PATHS = {
  progresso: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  livro: '<path d="M12 6.5v14"/><path d="M12 6.5C10.5 4.8 8 4 3 4v13.5c5 0 7.5.8 9 3 1.5-2.2 4-3 9-3V4c-5 0-7.5.8-9 2.5z"/>',
  enviar: '<path d="M20 15v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4"/><path d="M12 15V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/>',
  baixar: '<path d="M20 15v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4"/><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/>',
  painel: '<rect x="3.5" y="3.5" width="7" height="9" rx="1"/><rect x="13.5" y="3.5" width="7" height="5" rx="1"/><rect x="13.5" y="11.5" width="7" height="9" rx="1"/><rect x="3.5" y="15.5" width="7" height="5" rx="1"/>',
  aprovar: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16 9.5"/>',
  adicionar: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/>',
  planilha: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M8.5 12.5h7"/><path d="M8.5 16.5h7"/><path d="M12 12.5v4"/>',
  lista: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4.5 6h.01"/><path d="M4.5 12h.01"/><path d="M4.5 18h.01"/>',
  grafico: '<path d="M3.5 20.5h17"/><path d="M6.5 16.5v-4"/><path d="M12 16.5v-12"/><path d="M17.5 16.5v-8"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1"/><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6"/><path d="M18 14.3a5 5 0 0 1 3.5 4.7v1"/>',
  ajustes: '<path d="M3.5 7h9"/><path d="M17.5 7h3"/><circle cx="15" cy="7" r="2.5"/><path d="M3.5 17h3"/><path d="M11.5 17h9"/><circle cx="9" cy="17" r="2.5"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2"/><path d="M12 19.5v2"/><path d="m5.3 5.3 1.4 1.4"/><path d="m17.3 17.3 1.4 1.4"/><path d="M2.5 12h2"/><path d="M19.5 12h2"/><path d="m5.3 18.7 1.4-1.4"/><path d="m17.3 6.7 1.4-1.4"/>',
  lua: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>',
  chave: '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3"/><path d="m16 7 3 3"/>',
  sair: '<path d="M14 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h9"/><path d="M10 12h10.5"/><path d="m17 8.5 3.5 3.5-3.5 3.5"/>',
};
export const icon = (name, size = 18) => `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
