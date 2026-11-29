"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { Button } from "./Button";

interface DialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children: ReactNode;
  readonly wide?: boolean;
}

/**
 * Native <dialog> (focus trap, Escape, inert background for free).
 * Centered modal on desktop, bottom sheet on phones (see `.dialog` in globals.css).
 * Content is kept on screen while the exit transition plays, and each opening
 * remounts the content so forms start fresh.
 */
export function Dialog({ open, onClose, title, description, children, wide = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [prevOpen, setPrevOpen] = useState(false);
  const [session, setSession] = useState(0);
  const [content, setContent] = useState<ReactNode>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setSession((s) => s + 1);
  }
  if (open && content !== children) setContent(children);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener("cancel", handleCancel);
    return () => dialog.removeEventListener("cancel", handleCancel);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={cn("dialog", wide && "dialog-wide")}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden />
        <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-4 pb-2 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[1.125rem] font-semibold tracking-[-0.02em]">
              {title}
            </h2>
            {description && <p className="mt-1 text-[0.8125rem] text-ink-2">{description}</p>}
          </div>
          <Button variant="ghost" size="sm" iconOnly aria-label="Cerrar" icon={<X size={18} strokeWidth={1.75} />} onClick={onClose} className="-mr-2 -mt-1" />
        </header>
        <div key={session} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          {open ? children : content}
        </div>
      </div>
    </dialog>
  );
}

/** Sticky action row for forms inside a dialog. */
export function DialogActions({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <div className={cn("mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}>{children}</div>;
}
