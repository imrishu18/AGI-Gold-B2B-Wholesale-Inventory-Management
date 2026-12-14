import { useState, useCallback } from 'react';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { FileSelector } from '../../components/uploads/FileSelector';

interface AddBannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (file: File) => void;
  isPending: boolean;
}

export function AddBannerDialog({
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: AddBannerDialogProps) {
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
    if (selectedFile) {
      onConfirm(selectedFile);
    }
  }, [selectedFile, onConfirm]);

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Add Banner"
      description="Upload a new banner image. Maximum 3 banners allowed."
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
            Add Banner
          </Button>
        </>
      }
    >
      <div className="space-y-4">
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
    </Dialog>
  );
}
