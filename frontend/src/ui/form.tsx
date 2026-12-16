import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Button } from './actions';
import { Icon } from './icons';
import { cx, Stack } from './layout';

type Plain<T> = Omit<T, 'className' | 'style' | 'onChange' | 'value'>;
interface FieldLook {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
}

export function Form({ id, onSubmit, children }: { id?: string; onSubmit: () => void; children: ReactNode }) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form id={id} onSubmit={submit} noValidate>
      <Stack size="lg">{children}</Stack>
    </form>
  );
}

const LabelText = ({ label, hint, required }: FieldLook) => (
  <>
    {required && <span className="field-required">* </span>}
    {label}
    {hint && <span className="field-hint"> ({hint})</span>}
  </>
);

function Field({ id, children, ...look }: FieldLook & { id: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        <LabelText {...look} />
      </label>
      {children}
    </div>
  );
}

/** Rótulo para um conjunto de controles (ex.: área de anexo). */
export function FieldGroup({ children, ...look }: FieldLook & { children: ReactNode }) {
  return (
    <div className="field" role="group">
      <span className="field-label">
        <LabelText {...look} />
      </span>
      {children}
    </div>
  );
}

type TextFieldProps = FieldLook &
  Plain<InputHTMLAttributes<HTMLInputElement>> & {
    value: string;
    onChange?: (value: string) => void;
    /** Sugestões ao digitar. */
    options?: string[];
  };
export function TextField({ label, hint, required, value, onChange, options, ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} required={required}>
      <input
        id={id}
        className="input"
        value={value}
        aria-required={required}
        list={options && `${id}-opcoes`}
        onChange={(e) => onChange?.(e.target.value)}
        {...rest}
      />
      {options && (
        <datalist id={`${id}-opcoes`}>
          {options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </Field>
  );
}

type TextAreaProps = Plain<TextareaHTMLAttributes<HTMLTextAreaElement>> &
  FieldLook & { value: string; onChange: (value: string) => void; tall?: boolean };
export function TextAreaField({ label, hint, required, value, onChange, tall, ...rest }: TextAreaProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} required={required}>
      <textarea
        id={id}
        className={cx('input', tall && 'tall')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Field>
  );
}

type Options = { value: string; label: string }[];
type SelectProps = Plain<SelectHTMLAttributes<HTMLSelectElement>> & {
  value: string;
  onChange: (value: string) => void;
  options: Options;
};
export function Select({ value, onChange, options, ...rest }: SelectProps) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
export function SelectField({ label, hint, required, note, ...rest }: FieldLook & SelectProps & { note?: string }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} required={required}>
      <Select id={id} {...rest} />
      {note && <span className="field-hint">{note}</span>}
    </Field>
  );
}

/** Campo numérico curto, dentro de tabela ou linha. */
export function NumberInput({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <input
      className="input narrow"
      maxLength={maxLength}
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Checkbox({
  label,
  hideLabel,
  checked,
  indeterminate = false,
  onChange,
}: {
  label: ReactNode;
  hideLabel?: boolean;
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current!.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="check">
      <input ref={ref} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={hideLabel ? 'visually-hidden' : undefined}>{label}</span>
    </label>
  );
}

/** Confirmação destacada, para uma ação de grande impacto. */
export function DangerCheckbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check-danger">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <div>{children}</div>
    </label>
  );
}

export function Choices({
  label,
  required,
  name,
  value,
  onChange,
  options,
}: FieldLook & {
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: ReactNode; detail?: string }[];
}) {
  return (
    <fieldset className="choices">
      <legend className="field-label">
        <LabelText label={label} required={required} />
      </legend>
      {options.map((o) => (
        <label key={o.value} className="choice">
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label}
          {o.detail && <span className="choice-detail">{o.detail}</span>}
        </label>
      ))}
    </fieldset>
  );
}

export const Filters = ({ children }: { children: ReactNode }) => <div className="filters">{children}</div>;

/** Busca que só avisa quando a pessoa para de digitar. */
export function SearchInput({
  placeholder,
  onSearch,
  delay = 250,
}: {
  placeholder: string;
  onSearch: (value: string) => void;
  delay?: number;
}) {
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input
      type="search"
      className="input"
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => {
        const { value } = e.target;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => onSearch(value), delay);
      }}
    />
  );
}

/** Área para escolher ou arrastar UM arquivo. onFile devolve a mensagem do problema, se não servir. */
export function FileDrop({
  file,
  onFile,
  accept,
  action,
  hint,
  removeLabel = 'Remover',
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  accept: string;
  action: string;
  hint: string;
  removeLabel?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState('');

  const choose = (files: FileList | null) => {
    setProblem(files && files.length > 1 ? 'Escolha somente um arquivo.' : '');
    if (files?.length === 1) onFile(files[0]);
  };
  if (file) {
    return (
      <div className="file">
        <Icon name="arquivo" size={22} />
        <div className="grow">
          <b>{file.name}</b>
          <div className="text-small text-muted">{Math.ceil(file.size / 1024).toLocaleString('pt-BR')} KB</div>
        </div>
        <Button small onClick={() => onFile(null)}>
          {removeLabel}
        </Button>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        className={cx('drop', over && 'over')}
        onClick={() => input.current!.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          choose(e.dataTransfer.files);
        }}
      >
        <b>{action}</b> ou arraste o arquivo aqui
        <small>{hint}</small>
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = '';
        }}
      />
      {problem && <div className="text-small text-bad">{problem}</div>}
    </div>
  );
}
