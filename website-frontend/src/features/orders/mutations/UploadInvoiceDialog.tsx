import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/feedback/Dialog';
import { Button } from '../../../components/common/Button';
import { orderGateway } from '../gateway';
import { orderKeys } from '../query-keys';
import { FileUp, FileText } from 'lucide-react';

import { OrderDetail } from '../models';

interface Props {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UploadInvoiceDialog({ order, open, onOpenChange }: Props) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const queryClient = useQueryClient();

  const { mutate, isPending, error, isError, isSuccess, reset } = useMutation({
    mutationFn: (file: File) => orderGateway.uploadInvoice(order.businessOrderId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      onOpenChange(false);
    },
  });

  if (!open && (selectedFile || isError || isSuccess)) {
    setSelectedFile(null);
    if (isError || isSuccess) reset();
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const isConflict = error && (error as { status?: number }).status === 409;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Upload Invoice"
      description="Attach an invoice document to this order."
      preventClose={isPending}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-text-primary mb-1">
            Invoice File (PDF or Document)
          </label>
          <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-border-default border-dashed rounded-md bg-slate-50 relative">
            <div className="space-y-1 text-center">
              {selectedFile ? (
                <FileText className="mx-auto h-12 w-12 text-primary" />
              ) : (
                <FileUp className="mx-auto h-12 w-12 text-slate-400" />
              )}
              <div className="flex text-sm text-text-muted justify-center">
                <label
                  htmlFor="invoice-upload"
                  className="relative cursor-pointer bg-white rounded-md font-medium text-primary hover:text-primary-hover focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-primary px-1"
                >
                  <span>Upload a file</span>
                  <input
                    id="invoice-upload"
                    name="invoice-upload"
                    type="file"
                    className="sr-only"
                    accept=".pdf,image/jpeg,image/png,image/jpg"
                    onChange={handleFileChange}
                    disabled={isPending}
                  />
                </label>
                {!selectedFile && <p className="pl-1">or drag and drop</p>}
              </div>
              <p className="text-xs text-text-muted">
                {selectedFile ? selectedFile.name : 'PDF, JPG, PNG up to 5MB'}
              </p>
              {selectedFile && selectedFile.size > 5 * 1024 * 1024 && (
                <p className="text-xs text-danger mt-1">File exceeds 5MB limit.</p>
              )}
            </div>
          </div>
        </div>

        {order.invoiceUrl && selectedFile && (
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-md text-sm text-amber-800">
            This will overwrite the existing invoice ({order.invoiceName}).
          </div>
        )}

        {error && !isConflict && (
          <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
            <p>Failed to upload invoice. Please try again.</p>
          </div>
        )}

        {isConflict && (
          <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
            <p>
              This order has been modified by someone else. Please refresh to see the latest
              changes.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: orderKeys.detail(order.id) });
                onOpenChange(false);
              }}
            >
              Refresh Order
            </Button>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => selectedFile && mutate(selectedFile)}
            loading={isPending}
            disabled={!selectedFile || selectedFile.size > 5 * 1024 * 1024}
          >
            Upload
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
