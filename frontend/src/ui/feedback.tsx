import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './actions';
import { cx } from './layout';

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';

export const Pill = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`pill tone-${tone}`}>{children}</span>
);

export const Chip = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`chip tone-${tone}`}>{children}</span>
);
export const Chips = ({ children }: { children: ReactNode }) => <div className="chips">{children}</div>;

export const Alert = ({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) => (
  <div className={`alert tone-${tone}`} role={tone === 'bad' ? 'alert' : undefined}>
    {children}
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
export const Loading = ({ children = 'Carregando…' }: { children?: ReactNode }) => (
  <div className="empty" role="status">
    {children}
  </div>
);

/** Conteúdo que depende da API: mostra "carregando" ou o erro até os dados chegarem. */
export function Async<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: Error | null };
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  return query.error ? <Alert tone="bad">{query.error.message}</Alert> : <Loading />;
}

// ---------- Janela ----------
/** sticky: só fecha pelos botões (para conteúdo que não pode ser perdido num clique fora). */
export function Modal({
  title,
  wide,
  sticky,
  onClose,
  footer,
  children,
}: {
  title: string;
  wide?: boolean;
  sticky?: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // sem isto o foco iria para o botão de fechar
    dialog.querySelector<HTMLElement>('.modal-body :is(input, select, textarea):enabled')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={cx('modal', wide && 'wide')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!sticky && e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (sticky && e.key === 'Escape') e.preventDefault();
      }}
      onMouseDown={(e) => {
        if (!sticky && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="modal-close" aria-label="Fechar" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </dialog>
  );
}

// ---------- Avisos rápidos e confirmação ----------
interface Feedback {
  toast: (message: string, kind?: 'error') => void;
  /** Pergunta antes de uma ação. Resolve true se a pessoa confirmar. */
  confirm: (question: { title: string; message: ReactNode; action: string; danger?: boolean }) => Promise<boolean>;
}
const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback() {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error('useFeedback fora de FeedbackProvider');
  return feedback;
}

type Question = Parameters<Feedback['confirm']>[0] & { answer: (ok: boolean) => void };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; kind?: 'error' }[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);
  const nextId = useRef(0);

  const [feedback] = useState<Feedback>(() => ({
    toast(message, kind) {
      const id = nextId.current++;
      setToasts((list) => [...list, { id, message, kind }]);
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind ? 6000 : 3500);
    },
    confirm: (q) => new Promise((answer) => setQuestion({ ...q, answer })),
  }));
  const reply = (ok: boolean) => {
    question?.answer(ok);
    setQuestion(null);
  };

  return (
    <FeedbackContext value={feedback}>
      {children}
      {question && (
        <Modal
          title={question.title}
          onClose={() => reply(false)}
          footer={
            <>
              <Button onClick={() => reply(false)}>Cancelar</Button>
              <Button variant={question.danger ? 'bad' : 'primary'} onClick={() => reply(true)}>
                {question.action}
              </Button>
            </>
          }
        >
          {question.message}
        </Modal>
      )}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={cx('toast', t.kind)}>
            {t.message}
          </div>
        ))}
      </div>
    </FeedbackContext>
  );
}
