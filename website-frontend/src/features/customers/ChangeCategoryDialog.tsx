import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { customerGateway } from './gateway';
import { customerKeys } from './query-keys';
import { CustomerSummary, CustomerCategory } from './models';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { Select } from '../../components/forms/Select';

interface ChangeCategoryDialogProps {
  customer: CustomerSummary | null;
  onClose: () => void;
}

export function ChangeCategoryDialog({ customer, onClose }: ChangeCategoryDialogProps) {
  const [selectedCategory, setSelectedCategory] = useState<CustomerCategory | ''>('');
  const queryClient = useQueryClient();

  const { mutate, isPending, error } = useMutation({
    mutationFn: (category: CustomerCategory) =>
      customerGateway.changeCustomerCategory(customer!.id, category),
    onSuccess: () => {
      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: customerKeys.all });
      onClose();
      // Reset state for next open
      setSelectedCategory('');
    },
  });

  const handleOpenChange = (open: boolean) => {
    if (!open && !isPending) {
      onClose();
      setSelectedCategory('');
    }
  };

  const handleConfirm = () => {
    if (selectedCategory && selectedCategory !== customer?.category) {
      mutate(selectedCategory as CustomerCategory);
    }
  };

  if (!customer) return null;

  // Initialize selected category when customer opens
  if (!selectedCategory) {
    setSelectedCategory(customer.category);
  }

  const isChanged = selectedCategory !== customer.category;

  return (
    <Dialog
      open={!!customer}
      onOpenChange={handleOpenChange}
      title="Change Customer Category"
      preventClose={isPending}
      footer={
        <>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={!isChanged}
            loading={isPending}
          >
            Save Changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          Change the category for <strong>{customer.name}</strong>. This will affect their future
          pricing and eligible discounts.
        </p>

        {error && (
          <div className="p-3 bg-red-50 text-red-700 text-sm border border-red-200 rounded">
            {error instanceof Error ? error.message : 'An error occurred'}
          </div>
        )}

        <div>
          <label
            htmlFor="customer-category-select"
            className="block text-sm font-medium text-text-primary mb-1"
          >
            Category
          </label>
          <Select
            id="customer-category-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as CustomerCategory)}
            disabled={isPending}
          >
            <option value="A">Category A</option>
            <option value="B">Category B</option>
            <option value="C">Category C</option>
          </Select>
        </div>
      </div>
    </Dialog>
  );
}
