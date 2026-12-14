import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/forms/Input';
import { Field, Label, FieldError } from '../../components/forms/Field';
import { FileSelector } from '../../components/uploads/FileSelector';
import { CategoryItem } from './gateway';

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

interface CategoryFormProps {
  initialData?: CategoryItem | null;
  onSubmit: (data: { name: string; image?: File }) => void;
  isPending: boolean;
  onCancel: () => void;
  apiError?: { field: string; message: string }[] | null;
  onClearError?: () => void;
}

export const CategoryForm = ({
  initialData,
  onSubmit,
  isPending,
  onCancel,
  apiError,
  onClearError,
}: CategoryFormProps) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: initialData?.name || '',
    },
  });

  useEffect(() => {
    if (apiError) {
      apiError.forEach((err) => {
        if (err.field === 'name') {
          setError('name', { type: 'server', message: err.message });
        }
      });
    }
  }, [apiError, setError]);

  const submitForm = (data: CategoryFormValues) => {
    onSubmit({ name: data.name, image: selectedFile || undefined });
  };

  const isEdit = !!initialData;
  const isSubmitDisabled = isPending || (!isEdit && !selectedFile);

  return (
    <form onSubmit={handleSubmit(submitForm)} className="space-y-6">
      {apiError && apiError.length > 0 && (
        <div className="bg-danger/10 border border-danger text-danger p-3 rounded-lg text-sm flex items-center justify-between">
          <span>{apiError[0].message}</span>
          <button
            type="button"
            onClick={() => {
              clearErrors('name');
              onClearError?.();
            }}
            className="text-xs underline font-medium hover:text-danger-strong"
          >
            Dismiss
          </button>
        </div>
      )}
      <Controller
        name="name"
        control={control}
        render={({ field }) => (
          <Field>
            <Label htmlFor="category-name">Category Name</Label>
            <Input
              id="category-name"
              placeholder="e.g. Hand Tools"
              invalid={!!errors.name?.message}
              disabled={isPending}
              {...field}
              onChange={(e) => {
                field.onChange(e);
                if (errors.name?.type === 'server') {
                  clearErrors('name');
                  onClearError?.();
                }
              }}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
        )}
      />

      <Field>
        <Label htmlFor="category-image">
          {isEdit ? 'Replacement Image (Optional)' : 'Category Image'}
        </Label>
        {!isEdit && !selectedFile && <FieldError>Image is required</FieldError>}
        <div className="space-y-4">
          {isEdit && initialData && (
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 bg-slate-100 rounded-md overflow-hidden flex-shrink-0 border border-border-default">
                <img
                  src={initialData.imageUrl}
                  alt="Current"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-sm text-text-secondary">Current Image</span>
            </div>
          )}

          <FileSelector
            id="category-image"
            accept={['.jpg', '.jpeg', '.png', '.webp']}
            maxSizeMB={2}
            onSelect={(files) => setSelectedFile(files[0] || null)}
          />

          <p className="text-xs text-text-muted">
            Recommended size: 512 &times; 512 px (1:1). JPG, JPEG, PNG or WebP. Maximum 2 MB.
          </p>
        </div>
      </Field>

      <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle">
        <Button variant="outline" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" loading={isPending} disabled={isSubmitDisabled}>
          {isEdit ? 'Save Changes' : 'Create Category'}
        </Button>
      </div>
    </form>
  );
};
