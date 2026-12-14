import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit2, AlertCircle } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/common/Button';
import { IconButton } from '../../components/common/IconButton';
import { Card } from '../../components/common/Card';
import { InlineAlert } from '../../components/feedback/FeedbackStates';
import { bannerGateway, BannerItem } from './gateway';
import { bannersKeys } from './query-keys';
import { AddBannerDialog } from './AddBannerDialog';
import { ReplaceBannerDialog } from './ReplaceBannerDialog';
import { DeleteBannerDialog } from './DeleteBannerDialog';
import { NormalizedApiError } from '../../api/errors';
import { useSafeMutation } from '../../hooks/useSafeMutation';

export function BannersPage() {
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [replaceBanner, setReplaceBanner] = useState<BannerItem | null>(null);
  const [deleteBanner, setDeleteBanner] = useState<BannerItem | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const {
    data: banners,
    isLoading,
    error: queryError,
  } = useQuery({
    queryKey: bannersKeys.lists(),
    queryFn: () => bannerGateway.listBanners(),
  });

  const addMutation = useSafeMutation({
    mutationFn: (file: File) => bannerGateway.addBanner(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bannersKeys.lists() });
      setAddOpen(false);
      setLocalError(null);
    },
    onError: (error: unknown) => {
      const msg = error instanceof NormalizedApiError ? error.message : 'Failed to add banner.';
      setLocalError(msg);
    },
  });

  const replaceMutation = useSafeMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => bannerGateway.replaceBanner(id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bannersKeys.lists() });
      setReplaceBanner(null);
      setLocalError(null);
    },
    onError: (error: unknown) => {
      const msg = error instanceof NormalizedApiError ? error.message : 'Failed to replace banner.';
      setLocalError(msg);
    },
  });

  const deleteMutation = useSafeMutation({
    mutationFn: (id: string) => bannerGateway.deleteBanner(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bannersKeys.lists() });
      setDeleteBanner(null);
      setLocalError(null);
    },
    onError: (error: unknown) => {
      const msg = error instanceof NormalizedApiError ? error.message : 'Failed to delete banner.';
      setLocalError(msg);
    },
  });

  const isAtLimit = banners ? banners.length >= 3 : false;
  const isPending = addMutation.isPending || replaceMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Banners"
          description="Manage promotional banners that appear in the mobile app home carousel."
        />
        <div className="flex flex-col items-end gap-1">
          <Button
            onClick={() => {
              setLocalError(null);
              setAddOpen(true);
            }}
            disabled={isAtLimit || isLoading || isPending}
            icon={<Plus className="h-4 w-4" />}
          >
            Add Banner
          </Button>
          {isAtLimit && (
            <span className="text-xs text-text-muted">Maximum 3 banners reached.</span>
          )}
        </div>
      </div>

      {(queryError || localError) && (
        <InlineAlert
          variant="danger"
          title="Banner Error"
          message={
            localError ||
            (queryError instanceof Error ? queryError.message : 'An unexpected error occurred.')
          }
        />
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse flex flex-col h-64 bg-slate-100">
              <div />
            </Card>
          ))}
        </div>
      ) : banners && banners.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {banners.map((banner) => {
            const isDeleting = deleteMutation.isPending && deleteMutation.variables === banner.id;
            const isReplacing =
              replaceMutation.isPending && replaceMutation.variables?.id === banner.id;
            const isOnlyBanner = banners.length <= 1;
            const isRowDisabled =
              isDeleting ||
              isReplacing ||
              (isPending && (replaceBanner?.id === banner.id || deleteBanner?.id === banner.id));

            return (
              <Card
                key={banner.id}
                className={`overflow-hidden flex flex-col ${isRowDisabled ? 'opacity-50 pointer-events-none' : ''}`}
              >
                <div className="w-full aspect-video bg-slate-100 relative">
                  <img
                    src={banner.imageUrl}
                    alt={`Banner ${banner.id}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  {banner.isActive === false && (
                    <div className="absolute top-2 left-2 bg-slate-900/70 text-white text-xs px-2 py-1 rounded">
                      Inactive
                    </div>
                  )}
                </div>
                <div className="p-6 flex flex-col flex-grow justify-between gap-4">
                  <div className="text-sm text-text-muted">
                    {banner.updatedAt
                      ? `Updated: ${new Date(banner.updatedAt).toLocaleDateString()}`
                      : 'No date'}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLocalError(null);
                        setReplaceBanner(banner);
                      }}
                      icon={<Edit2 className="h-4 w-4" />}
                      disabled={isRowDisabled}
                    >
                      Replace
                    </Button>
                    <IconButton
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLocalError(null);
                        setDeleteBanner(banner);
                      }}
                      icon={<Trash2 className="h-4 w-4 text-danger" />}
                      aria-label="Delete banner"
                      title={isOnlyBanner ? 'At least one banner must remain active.' : 'Delete banner'}
                      disabled={isRowDisabled || isOnlyBanner}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center p-12 bg-surface border border-border-default rounded-xl border-dashed">
          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <AlertCircle className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-medium text-text-primary mb-1">No banners</h3>
          <p className="text-sm text-text-muted mb-4 text-center max-w-sm">
            You don't have any banners yet. Add a banner to display it on the mobile app home
            screen.
          </p>
          <Button
            onClick={() => setAddOpen(true)}
            disabled={isPending}
            icon={<Plus className="h-4 w-4" />}
          >
            Add Banner
          </Button>
        </div>
      )}

      {/* Dialogs */}
      <AddBannerDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onConfirm={(file) => addMutation.mutate(file)}
        isPending={addMutation.isPending}
      />

      <ReplaceBannerDialog
        banner={replaceBanner}
        open={!!replaceBanner}
        onOpenChange={(open) => !open && setReplaceBanner(null)}
        onConfirm={(banner, file) => replaceMutation.mutate({ id: banner.id, file })}
        isPending={replaceMutation.isPending}
      />

      <DeleteBannerDialog
        banner={deleteBanner}
        open={!!deleteBanner}
        onOpenChange={(open) => !open && setDeleteBanner(null)}
        onConfirm={(banner) => deleteMutation.mutate(banner.id)}
        isPending={deleteMutation.isPending}
        totalBanners={banners?.length || 0}
      />
    </div>
  );
}
