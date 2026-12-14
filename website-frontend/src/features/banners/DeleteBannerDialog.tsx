import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { BannerItem } from './gateway';

interface DeleteBannerDialogProps {
  banner: BannerItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (banner: BannerItem) => void;
  isPending: boolean;
  totalBanners: number;
}

export function DeleteBannerDialog({
  banner,
  open,
  onOpenChange,
  onConfirm,
  isPending,
  totalBanners,
}: DeleteBannerDialogProps) {
  const isOnlyBanner = totalBanners <= 1;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete Banner"
      description="Remove this banner from the mobile app home carousel."
      onConfirm={() => banner && onConfirm(banner)}
      confirmLabel="Delete Banner"
      isDestructive
      isPending={isPending}
    >
      <div className="space-y-4">
        {isOnlyBanner ? (
          <div className="text-sm font-medium text-danger bg-danger/10 p-3 rounded-md border border-danger/20">
            At least one banner must remain active. You cannot delete this banner until you add
            another one.
          </div>
        ) : (
          <div className="text-sm text-text-primary">
            Are you sure you want to delete this banner? This action cannot be undone.
          </div>
        )}

        {banner && (
          <div className="w-full aspect-video rounded-md border border-border-default overflow-hidden bg-background">
            <img
              src={banner.imageUrl}
              alt="Banner preview"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}
