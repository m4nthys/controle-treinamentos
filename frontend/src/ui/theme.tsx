import { useState } from 'react';
import { Icon } from './icons';

// O index.html aplica o tema antes de a página aparecer (o salvo ou, sem escolha, o do computador).
// Aqui fica só a troca: a classe no <html> e a escolha salva neste navegador.
const root = document.documentElement;

export function ThemeButton() {
  const [dark, setDark] = useState(() => root.classList.contains('dark'));
  const label = dark ? 'Usar tema claro' : 'Usar tema escuro';
  const toggle = () => {
    root.classList.toggle('dark', !dark);
    setDark(!dark);
    try {
      localStorage.setItem('tema', dark ? 'light' : 'dark');
    } catch {
      // navegador sem armazenamento: o tema vale até recarregar a página
    }
  };
  return (
    <button type="button" className="btn small icon-only" title={label} aria-label={label} onClick={toggle}>
      <Icon name={dark ? 'sol' : 'lua'} size={16} />
    </button>
  );
}
