import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

/** 앱 공통 팝업: 예/아니오 확인, 이름 입력 */
interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}
interface PromptOptions {
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  maxLength?: number;
}

interface DialogApi {
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  prompt: (o: PromptOptions) => Promise<string | null>;
}

type State =
  | null
  | ({ kind: 'confirm'; resolve: (v: boolean) => void } & ConfirmOptions)
  | ({ kind: 'prompt'; resolve: (v: string | null) => void } & PromptOptions);

const Ctx = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ kind: 'confirm', resolve, ...o })), []);
  const prompt = useCallback((o: PromptOptions) => new Promise<string | null>((resolve) => setState({ kind: 'prompt', resolve, ...o })), []);

  const close = (value: boolean | string | null) => {
    if (!state) return;
    if (state.kind === 'confirm') state.resolve(value === true);
    else state.resolve(typeof value === 'string' ? value : null);
    setState(null);
  };

  return (
    <Ctx.Provider value={{ confirm, prompt }}>
      {children}
      {state && (
        <div className="dialog" role="presentation" onClick={() => close(state.kind === 'confirm' ? false : null)}>
          <div
            className="dialog__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === 'Escape' && close(state.kind === 'confirm' ? false : null)}
          >
            {state.kind === 'confirm' ? (
              <>
                <h2 id="dialog-title">{state.title}</h2>
                {state.message && <p className="dialog__msg">{state.message}</p>}
                <div className="dialog__actions">
                  <button className="btn btn--ghost" onClick={() => close(false)} autoFocus>
                    {state.cancelLabel ?? '아니오'}
                  </button>
                  <button className="btn btn--primary" onClick={() => close(true)}>
                    {state.confirmLabel ?? '예'}
                  </button>
                </div>
              </>
            ) : (
              <PromptBody options={state} onDone={close} />
            )}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

function PromptBody({ options, onDone }: { options: PromptOptions; onDone: (v: string | null) => void }) {
  const max = options.maxLength ?? 30;
  const [value, setValue] = useState(options.defaultValue ?? '');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const trimmed = value.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onDone(trimmed);
  };
  return (
    <form onSubmit={submit}>
      <h2 id="dialog-title">{options.title}</h2>
      {options.message && <p className="dialog__msg">{options.message}</p>}
      <div className="dialog__input">
        <input
          ref={ref}
          value={value}
          maxLength={max}
          placeholder={options.placeholder}
          onChange={(e) => setValue(e.target.value)}
          aria-label={options.title}
        />
        <span className="counter">
          {value.length}/{max}
        </span>
      </div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--ghost" onClick={() => onDone(null)}>
          취소
        </button>
        <button type="submit" className="btn btn--primary" disabled={!trimmed}>
          {options.confirmLabel ?? '저장'}
        </button>
      </div>
    </form>
  );
}

export function useDialog(): DialogApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('DialogProvider 밖에서 useDialog를 호출했습니다.');
  return v;
}
