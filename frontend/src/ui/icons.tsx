// Ícones da interface: um único conjunto, todos em traço, na mesma grade (24×24) e na cor do texto.
// Se o design system trouxer ícones próprios, troque só este arquivo e mantenha os nomes.
const PATHS = {
  progresso: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', 'M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z'],
  livro: ['M12 6.5v14', 'M12 6.5C10.5 4.8 8 4 3 4v13.5c5 0 7.5.8 9 3 1.5-2.2 4-3 9-3V4c-5 0-7.5.8-9 2.5z'],
  enviar: ['M20 15v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4', 'M12 15V4', 'M7.5 8.5 12 4l4.5 4.5'],
  baixar: ['M20 15v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4', 'M12 4v11', 'M7.5 10.5 12 15l4.5-4.5'],
  painel: ['M3.5 3.5h7v9h-7z', 'M13.5 3.5h7v5h-7z', 'M13.5 11.5h7v9h-7z', 'M3.5 15.5h7v5h-7z'],
  aprovar: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'm8 12.5 2.7 2.7L16 9.5'],
  adicionar: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 8v8', 'M8 12h8'],
  planilha: ['M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z', 'M14 3v5h5', 'M8.5 12.5h7', 'M8.5 16.5h7', 'M12 12.5v4'],
  arquivo: ['M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z', 'M14 3v5h5'],
  lista: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
  grafico: ['M3.5 20.5h17', 'M6.5 16.5v-4', 'M12 16.5v-12', 'M17.5 16.5v-8'],
  pessoas: ['M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', 'M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1', 'M16 4.7a3.5 3.5 0 0 1 0 6.6', 'M18 14.3a5 5 0 0 1 3.5 4.7v1'],
  ajustes: ['M3.5 7h9', 'M17.5 7h3', 'M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'M3.5 17h3', 'M11.5 17h9', 'M9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  chave: ['M8 10.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z', 'm11.2 11.8 8.3-8.3', 'm16 7 3 3'],
  anterior: ['m14.5 6-6 6 6 6'],
  proximo: ['m9.5 6 6 6-6 6'],
  sair: ['M14 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h9', 'M10 12h10.5', 'm17 8.5 3.5 3.5-3.5 3.5'],
  sol: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2.5v2', 'M12 19.5v2', 'm5.3 5.3 1.4 1.4', 'm17.3 17.3 1.4 1.4', 'M2.5 12h2', 'M19.5 12h2', 'm5.3 18.7 1.4-1.4', 'm17.3 6.7 1.4-1.4'],
  lua: ['M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z'],
  menu: ['M4 6.5h16', 'M4 12h16', 'M4 17.5h16'],
  fechar: ['m6 6 12 12', 'm18 6-12 12'],
  marca: ['M2 9.5 12 4.5l10 5-10 5z', 'M6 12v4.5c0 1.7 2.8 3 6 3s6-1.3 6-3V12'],
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: 'none' }}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
