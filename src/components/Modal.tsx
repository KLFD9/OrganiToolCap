import { useEffect, useRef, type ReactNode } from "react";

/** Dialogue natif : focus contenu, Échap et retour au contrôle d’ouverture. */
export function Modal({ titleId, onCancel, children, className = "", busy = false }: {
  titleId: string;
  onCancel: () => void;
  children: ReactNode;
  className?: string;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId}
    onKeyDown={(event) => event.stopPropagation()}
    onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}
    className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-hidden rounded-2xl border shadow-2xl backdrop:bg-black/60 open:flex open:flex-col ${className}`}>
    {children}
  </dialog>;
}
