import React, { useRef, useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '../common/IconButton';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  preventClose?: boolean;
  position?: 'center' | 'drawer' | 'left-drawer';
  maxWidth?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  preventClose,
  position = 'center',
  maxWidth = 'max-w-lg',
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reactId = useId().replace(/:/g, '');
  const titleId = `dialog-title-${reactId}`;
  const descriptionId = `dialog-desc-${reactId}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.body.style.overflow = '';
      if (dialog && dialog.open) {
        dialog.close();
      }
    };
  }, [open]);

  const handleCancel = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!preventClose) {
      onOpenChange(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (preventClose) return;
    const dialogBounds = e.currentTarget.getBoundingClientRect();
    if (
      e.clientX < dialogBounds.left ||
      e.clientX > dialogBounds.right ||
      e.clientY < dialogBounds.top ||
      e.clientY > dialogBounds.bottom
    ) {
      onOpenChange(false);
    }
  };

  const positioning =
    position === 'center'
      ? `m-auto max-h-[90vh] w-[calc(100%-2rem)] sm:w-full ${maxWidth} rounded-xl`
      : position === 'left-drawer'
        ? 'm-0 mr-auto h-full max-w-xs max-h-none w-full rounded-r-xl'
        : 'm-0 ml-auto h-full max-w-md max-h-none w-full rounded-l-xl';

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={`bg-surface p-0 shadow-xl backdrop:bg-slate-900/50 open:flex open:flex-col ${positioning}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-text-primary">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-sm text-text-muted">
              {description}
            </p>
          )}
        </div>
        {!preventClose && (
          <IconButton
            icon={<X className="h-5 w-5" />}
            aria-label="Close dialog"
            onClick={() => onOpenChange(false)}
            variant="ghost"
            size="sm"
            className="-mr-2"
          />
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
      {footer && (
        <div className="border-t border-border-default bg-slate-50 px-6 py-4 flex justify-end gap-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
