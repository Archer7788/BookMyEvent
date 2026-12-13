import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ActionDialogProps {
  title: string;
  busy: boolean;
  onDismiss: () => void;
  children: ReactNode;
}

export function ActionDialog({ title, busy, onDismiss, children }: ActionDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function dismiss() {
    if (busy) return;
    dialog.current?.close();
    onDismiss();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-[1.6rem] border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-ink/55"
    >
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-2xl font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={dismiss} disabled={busy} aria-label="Close dialog" className="button-secondary size-9 min-h-9 rounded-full border-0 bg-canvas p-0">
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
