import { useState, useCallback } from 'react';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { FileSelector } from '../../components/uploads/FileSelector';
import { BannerItem } from './gateway';

interface ReplaceBannerDialogProps {
  banner: BannerItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (banner: BannerItem, file: File) => void;
  isPending: boolean;
}

export function ReplaceBannerDialog({
  banner,
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: ReplaceBannerDialogProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (!isPending) {
        if (!newOpen) {
          setSelectedFile(null); // Reset on close
        }
        onOpenChange(newOpen);
      }
    },
    [isPending, onOpenChange]
  );

  const handleSubmit = useCallback(() => {
    if (banner && selectedFile) {
      onConfirm(banner, selectedFile);
    }
  }, [banner, selectedFile, onConfirm]);

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Replace Banner"
      description="Select a new image to replace the current banner."
      preventClose={isPending}
      footer={
        <>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            loading={isPending}
            disabled={!selectedFile || isPending}
          >
            Save Replacement
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        <div>
          <h4 className="text-sm font-medium text-text-primary mb-2">Current Banner</h4>
          {banner ? (
            <div className="w-full aspect-video rounded-md border border-border-default overflow-hidden bg-background">
              <img
                src={banner.imageUrl}
                alt="Current banner"
                className="w-full h-full object-cover"
              />
            </div>
          ) : null}
        </div>

        <div>
          <h4 className="text-sm font-medium text-text-primary mb-2">New Banner Image</h4>
          <FileSelector
            multiple={false}
            accept={['image/jpeg', 'image/png', 'image/webp']}
            maxSizeMB={2}
            onSelect={(files) => setSelectedFile(files.length > 0 ? files[0] : null)}
          />
          <p className="mt-2 text-xs text-text-muted">
            Recommended size: 1024 × 448 px (16:7). JPG, JPEG, PNG or WebP. Maximum 2 MB.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
