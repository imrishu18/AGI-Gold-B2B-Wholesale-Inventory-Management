import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/forms/Input';
import { Select } from '../../components/forms/Select';
import { FileSelector } from '../../components/uploads/FileSelector';
import { useQuery } from '@tanstack/react-query';
import { categoryGateway } from '../categories/gateway';
import { categoriesKeys } from '../categories/query-keys';
import { ProductDetail, ProductFormValues } from './models';
import { Field, Label, FieldError } from '../../components/forms/Field';
import { messageForApiCode } from '../../api/errors';

const productSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required'),
    description: z.string().optional(),
    categoryId: z.string().min(1, 'Category is required'),
    quantity: z.coerce.number().int('Must be a whole number').min(0, 'Cannot be negative'),
    pricingMode: z.enum(['direct', 'discount']),
    priceA: z.coerce.number().gt(0, 'Must be greater than 0').optional(),
    priceB: z.coerce.number().gt(0, 'Must be greater than 0').optional(),
    priceC: z.coerce.number().gt(0, 'Must be greater than 0').optional(),
    basePrice: z.coerce.number().gt(0, 'Must be greater than 0').optional(),
    discountA: z.coerce.number().min(0).max(100, 'Cannot exceed 100%').optional(),
    discountB: z.coerce.number().min(0).max(100, 'Cannot exceed 100%').optional(),
    discountC: z.coerce.number().min(0).max(100, 'Cannot exceed 100%').optional(),
  })
  .refine(
    (data) => {
      if (data.pricingMode === 'direct') {
        return data.priceA !== undefined && data.priceB !== undefined && data.priceC !== undefined;
      }
      return true;
    },
    {
      message: 'All direct prices are required when in direct mode.',
      path: ['priceA'],
    }
  )
  .refine(
    (data) => {
      if (data.pricingMode === 'discount') {
        return (
          data.basePrice !== undefined &&
          data.discountA !== undefined &&
          data.discountB !== undefined &&
          data.discountC !== undefined
        );
      }
      return true;
    },
    {
      message: 'Base price and all discounts are required in discount mode.',
      path: ['basePrice'],
    }
  );

type ProductFormData = z.infer<typeof productSchema>;

interface ProductFormProps {
  initialData?: ProductDetail;
  onSubmit: (values: ProductFormValues) => Promise<unknown> | void;
  isSubmitting: boolean;
  onCancel: () => void;
}

export const ProductForm = ({
  initialData,
  onSubmit,
  isSubmitting,
  onCancel,
}: ProductFormProps) => {
  const isEditing = !!initialData;
  const { data: categories = [] } = useQuery({
    queryKey: categoriesKeys.lists(),
    queryFn: () => categoryGateway.listCategories(),
  });

  const [existingImages] = useState<string[]>(initialData?.images || []);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<ProductFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(productSchema) as any,
    defaultValues: {
      name: initialData?.name || '',
      description: initialData?.description || '',
      categoryId: initialData?.categoryId || '',
      quantity: initialData?.quantity ?? 0,
      pricingMode: initialData?.pricingMode || 'direct',
      priceA: initialData?.priceA,
      priceB: initialData?.priceB,
      priceC: initialData?.priceC,
      basePrice: initialData?.basePrice,
      discountA: initialData?.discountA,
      discountB: initialData?.discountB,
      discountC: initialData?.discountC,
    },
  });

  // eslint-disable-next-line react-hooks/incompatible-library
  const pricingMode = watch('pricingMode');
  const basePrice = watch('basePrice') || 0;
  const discountA = watch('discountA') || 0;
  const discountB = watch('discountB') || 0;
  const discountC = watch('discountC') || 0;
  const nameWatch = watch('name');
  const categoryWatch = watch('categoryId');
  const quantityWatch = watch('quantity');

  // Use a ref to track if user actually typed since the error was set
  const [lastErrorState, setLastErrorState] = useState({ name: nameWatch, cat: categoryWatch });

  useEffect(() => {
    if (nameWatch !== lastErrorState.name || categoryWatch !== lastErrorState.cat) {
      if (errors.name?.type === 'server') {
        clearErrors('name');
      }
      if (serverError) {
        setServerError(null);
      }
      setLastErrorState({ name: nameWatch, cat: categoryWatch });
    }
  }, [
    nameWatch,
    categoryWatch,
    errors.name?.type,
    serverError,
    clearErrors,
    lastErrorState.name,
    lastErrorState.cat,
  ]);

  const handleFormSubmit = async (data: ProductFormData) => {
    if (isSubmitting || submitStage) return;
    const totalImages = newImages.length > 0 ? newImages.length : existingImages.length;
    if (totalImages === 0) {
      setImageError('At least one image is required.');
      return;
    }
    if (totalImages > 4) {
      setImageError('Maximum 4 images allowed.');
      return;
    }
    setImageError(null);
    setServerError(null);

    if (isEditing && initialData && data.quantity < initialData.reservedQuantity) {
      const msg = `Physical stock cannot be reduced below the reserved quantity of ${initialData.reservedQuantity}.`;
      setError('quantity', { type: 'reserved-stock', message: msg });
      setServerError(msg);
      return;
    }

    const isLargeQuantityEdit =
      isEditing && Math.abs(data.quantity - (initialData?.quantity ?? 0)) >= 100;
    if (isLargeQuantityEdit) {
      if (
        !window.confirm(
          `You are changing quantity by ${Math.abs(data.quantity - initialData!.quantity)}. Continue?`
        )
      ) {
        return;
      }
    }

    const finalValues: ProductFormValues = {
      ...data,
      images: newImages,
      existingImages,
    };

    if (pricingMode === 'discount') {
      finalValues.priceA = Number((basePrice * (1 - discountA / 100)).toFixed(2));
      finalValues.priceB = Number((basePrice * (1 - discountB / 100)).toFixed(2));
      finalValues.priceC = Number((basePrice * (1 - discountC / 100)).toFixed(2));
    }

    try {
      setSubmitStage('Connecting to the server. This may take up to a minute.');
      const res = onSubmit(finalValues);
      if (res && typeof res.then === 'function') {
        await res;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      if (err?.code === 'PRODUCT_DUPLICATE') {
        const msg = 'A product with this name already exists in the selected category.';
        setError('name', { type: 'server', message: msg });
        setServerError(null);
        setTimeout(() => {
          const nameInput = document.getElementById('name');
          if (nameInput) nameInput.focus();
        }, 10);
      } else if (err?.code === 'QUANTITY_BELOW_RESERVED_STOCK') {
        const msg =
          messageForApiCode(err.code, err.data) ||
          'Physical stock cannot be reduced below the reserved quantity.';
        setError('quantity', { type: 'server', message: msg });
        setServerError(msg);
      } else if (
        err?.type === 'TIMEOUT' ||
        err?.message?.toLowerCase().includes('time out') ||
        err?.message?.toLowerCase().includes('timed out')
      ) {
        setServerError(
          err?.message ||
            'The request timed out before the product could be confirmed. The form is preserved. Please check if the product was created in the list before trying again.'
        );
      } else {
        setServerError(err?.message || 'An error occurred while saving the product.');
      }
    } finally {
      setSubmitStage(null);
    }
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field>
          <Label htmlFor="name">Product Name *</Label>
          <Input
            id="name"
            placeholder="e.g. Heavy Duty Drill"
            invalid={!!errors.name?.message}
            aria-describedby={errors.name?.message ? 'name-error' : undefined}
            {...register('name')}
          />
          <FieldError id="name-error">{errors.name?.message}</FieldError>
        </Field>
        <Field>
          <Label htmlFor="categoryId">Category *</Label>
          <Select
            id="categoryId"
            invalid={!!errors.categoryId?.message}
            {...register('categoryId')}
          >
            <option value="">Select a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <FieldError>{errors.categoryId?.message}</FieldError>
        </Field>
      </div>

      <Field>
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          placeholder="Product details..."
          invalid={!!errors.description?.message}
          {...register('description')}
        />
        <FieldError>{errors.description?.message}</FieldError>
      </Field>

      <div>
        <label className="block text-sm font-medium text-text-primary mb-2">Images (1-4 max)</label>
        <p className="text-xs text-text-muted mb-4">
          Recommended size: 1024 × 1024 px (1:1). Upload 1–4 images. JPG, JPEG, PNG or WebP. Maximum
          2 MB per image. The first image is used as the primary product image.
        </p>

        {existingImages.length > 0 && (
          <div className="mb-4">
            <h4 className="text-sm font-medium text-text-secondary mb-2">
              {newImages.length > 0 ? (
                <span className="line-through text-text-muted">
                  Existing Images (Will be replaced)
                </span>
              ) : (
                'Existing Images'
              )}
            </h4>
            <div className="flex flex-wrap gap-4">
              {existingImages.map((url, i) => (
                <div
                  key={i}
                  className={`relative w-24 h-24 border rounded ${newImages.length > 0 ? 'opacity-40' : 'bg-slate-50'}`}
                >
                  <img src={url} alt="existing" className="w-full h-full object-cover rounded" />
                </div>
              ))}
            </div>
            {newImages.length > 0 ? (
              <p className="text-xs text-red-600 mt-1 font-medium">
                * Note: Uploading new images will replace all existing images.
              </p>
            ) : (
              <p className="text-xs text-text-muted mt-1">
                * Leave empty to keep existing images. Uploading new images will replace all
                existing images.
              </p>
            )}
          </div>
        )}

        <FileSelector
          id="product-images"
          accept={['.jpg', '.jpeg', '.png', '.webp']}
          maxSizeMB={2}
          maxFiles={4}
          multiple
          value={newImages}
          onSelect={(files) => {
            setNewImages(files);
            setImageError(null);
          }}
          disabled={newImages.length >= 4}
        />

        {imageError && <p className="mt-2 text-sm text-red-600">{imageError}</p>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field>
          <Label htmlFor="quantity">Physical Stock *</Label>
          <Input
            id="quantity"
            type="number"
            min="0"
            step="1"
            invalid={!!errors.quantity?.message}
            {...register('quantity')}
          />
          <FieldError>{errors.quantity?.message}</FieldError>
          {isEditing && initialData && (
            <div className="mt-2 space-y-1 text-xs text-text-muted">
              <div>Reserved: {initialData.reservedQuantity}</div>
              <div>
                Available after current stock:{' '}
                {typeof quantityWatch === 'number'
                  ? quantityWatch - initialData.reservedQuantity
                  : initialData.availableQuantity}
              </div>
              <div>Physical stock cannot be lower than reserved stock.</div>
            </div>
          )}
        </Field>
        <Field>
          <Label htmlFor="pricingMode">Pricing Mode *</Label>
          <Select
            id="pricingMode"
            invalid={!!errors.pricingMode?.message}
            {...register('pricingMode')}
          >
            <option value="direct">Direct Pricing</option>
            <option value="discount">Discount Pricing</option>
          </Select>
          <FieldError>{errors.pricingMode?.message}</FieldError>
        </Field>
      </div>

      <div className="p-4 border border-border-default rounded-md bg-slate-50">
        {pricingMode === 'direct' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field>
              <Label htmlFor="priceA">Price A (₹) *</Label>
              <Input
                id="priceA"
                type="number"
                step="0.01"
                min="0.01"
                invalid={!!errors.priceA?.message}
                {...register('priceA')}
              />
              <FieldError>{errors.priceA?.message}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="priceB">Price B (₹) *</Label>
              <Input
                id="priceB"
                type="number"
                step="0.01"
                min="0.01"
                invalid={!!errors.priceB?.message}
                {...register('priceB')}
              />
              <FieldError>{errors.priceB?.message}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="priceC">Price C (₹) *</Label>
              <Input
                id="priceC"
                type="number"
                step="0.01"
                min="0.01"
                invalid={!!errors.priceC?.message}
                {...register('priceC')}
              />
              <FieldError>{errors.priceC?.message}</FieldError>
            </Field>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-w-[200px]">
              <Field>
                <Label htmlFor="basePrice">Base Price (₹) *</Label>
                <Input
                  id="basePrice"
                  type="number"
                  step="0.01"
                  min="0.01"
                  invalid={!!errors.basePrice?.message}
                  {...register('basePrice')}
                />
                <FieldError>{errors.basePrice?.message}</FieldError>
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field>
                <Label htmlFor="discountA">Discount A (%) *</Label>
                <Input
                  id="discountA"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  invalid={!!errors.discountA?.message}
                  {...register('discountA')}
                />
                <p className="text-xs text-text-muted mt-1">
                  Est: ₹{(basePrice * (1 - discountA / 100)).toFixed(2)}
                </p>
                <FieldError>{errors.discountA?.message}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="discountB">Discount B (%) *</Label>
                <Input
                  id="discountB"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  invalid={!!errors.discountB?.message}
                  {...register('discountB')}
                />
                <p className="text-xs text-text-muted mt-1">
                  Est: ₹{(basePrice * (1 - discountB / 100)).toFixed(2)}
                </p>
                <FieldError>{errors.discountB?.message}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="discountC">Discount C (%) *</Label>
                <Input
                  id="discountC"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  invalid={!!errors.discountC?.message}
                  {...register('discountC')}
                />
                <p className="text-xs text-text-muted mt-1">
                  Est: ₹{(basePrice * (1 - discountC / 100)).toFixed(2)}
                </p>
                <FieldError>{errors.discountC?.message}</FieldError>
              </Field>
            </div>
          </div>
        )}
      </div>

      {serverError && (
        <div
          className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600 font-medium"
          role="alert"
        >
          {serverError}
        </div>
      )}

      <div className="flex justify-end items-center gap-3 pt-4 border-t border-border-default">
        {submitStage && (
          <span className="text-sm text-primary font-medium mr-auto animate-pulse">
            {submitStage}
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting || !!submitStage}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || !!submitStage}>
          {isSubmitting || submitStage
            ? isEditing
              ? 'Saving...'
              : 'Creating...'
            : isEditing
              ? 'Save Changes'
              : 'Create Product'}
        </Button>
      </div>
    </form>
  );
};
