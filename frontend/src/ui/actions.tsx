import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './icons';
import { cx } from './layout';

type Variant = 'default' | 'primary' | 'good' | 'bad' | 'link';

interface Look {
  variant?: Variant;
  small?: boolean;
  block?: boolean;
  icon?: IconName;
  children: ReactNode;
}

const look = ({ variant, small, block }: Omit<Look, 'children'>) =>
  cx('btn', variant !== 'default' && variant, small && 'small', block && 'block');

export function Button({
  variant,
  small,
  block,
  icon,
  children,
  type = 'button',
  ...rest
}: Look & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'>) {
  return (
    <button type={type} className={look({ variant, small, block })} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

/** Link com aparência de botão. */
export function ButtonLink({ to, variant, small, icon, children }: Look & { to: string }) {
  return (
    <Link to={to} className={look({ variant, small })}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </Link>
  );
}

export const TextLink = ({ to, state, children }: { to: string; state?: unknown; children: ReactNode }) => (
  <Link to={to} state={state}>
    {children}
  </Link>
);

export const FileLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener">
    {children}
  </a>
);

/** Link indisponível: parece desabilitado, explica o motivo no tooltip e, ao tocar ou teclar, em onTap. */
export const DisabledLink = ({
  reason,
  onTap,
  children,
}: {
  reason: string;
  onTap: () => void;
  children: ReactNode;
}) => (
  <button type="button" className="link-disabled" aria-disabled="true" title={reason} aria-label={`${children}. ${reason}`} onClick={onTap}>
    {children}
  </button>
);
