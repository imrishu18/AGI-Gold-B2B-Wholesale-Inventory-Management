import { Dialog } from './Dialog';
import { Button } from '../common/Button';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  isPending?: boolean;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  isDestructive,
  isPending,
  children,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      preventClose={isPending}
      footer={
        <>
          <Button 
            variant="outline" 
            onClick={() => onOpenChange(false)} 
            disabled={isPending}
            autoFocus={isDestructive} // Focus cancel by default for destructive actions
          >
            {cancelLabel}
          </Button>
          <Button
            variant={isDestructive ? 'destructive' : 'primary'}
            onClick={onConfirm}
            loading={isPending}
            autoFocus={!isDestructive} // Focus confirm by default for non-destructive actions
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children ? (
        children
      ) : (
        <div className="text-sm text-text-primary">
          Are you sure you want to proceed? This action cannot be undone.
        </div>
      )}
    </Dialog>
  );
}
