import type { ReactNode } from "react";

interface SelectionContextHeaderProps {
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}

/**
 * En-tête commun aux contextes sélectionnés dans l'inspecteur : page, membre
 * ou groupe. Le violet appartient à l'éditeur et reste donc distinct des
 * couleurs métier appliquées au document.
 */
export function SelectionContextHeader({
  icon,
  title,
  description,
  children,
}: SelectionContextHeaderProps) {
  return (
    <div className="flex min-w-0 items-start gap-2.5 border-b border-zinc-200 pb-3 dark:border-zinc-800">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-200">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100" title={title}>{title}</h2>
        {description && <p className="text-xs text-zinc-600 dark:text-zinc-400">{description}</p>}
        {children}
      </div>
    </div>
  );
}
