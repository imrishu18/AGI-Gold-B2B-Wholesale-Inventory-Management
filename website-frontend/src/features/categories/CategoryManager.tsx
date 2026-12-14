import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { Plus, Pen, Trash2, AlertCircle } from 'lucide-react';
import { categoryGateway, CategoryItem, CategoryChanges } from './gateway';
import { categoriesKeys } from './query-keys';
import { CategoryForm } from './CategoryForm';
import { DeleteCategoryDialog } from './DeleteCategoryDialog';
import { normalizeApiError } from '../../api/errors';
import { PageLoadingState } from '../../components/feedback/FeedbackStates';

interface CategoryManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ManagerView = 'list' | 'add' | 'edit';

export const CategoryManager = ({ open, onOpenChange }: CategoryManagerProps) => {
  const [view, setView] = useState<ManagerView>('list');
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryItem | null>(null);
  const [apiError, setApiError] = useState<{ field: string; message: string }[] | null>(null);

  const queryClient = useQueryClient();

  const {
    data: categories = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: categoriesKeys.lists(),
    queryFn: () => categoryGateway.listCategories(),
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; image: File }) =>
      categoryGateway.createCategory(data.name, data.image),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoriesKeys.lists() });
      setApiError(null);
      setView('list');
    },
    onError: (err) => {
      const normalized = normalizeApiError(err);
      if (normalized.fieldErrors && normalized.fieldErrors.length > 0) {
        setApiError(normalized.fieldErrors);
      } else if (normalized.type === 'CONFLICT' || normalized.message.toLowerCase().includes('exist') || normalized.message.toLowerCase().includes('duplicate')) {
        setApiError([{ field: 'name', message: normalized.message !== 'An error occurred processing your request.' ? normalized.message : 'A category with this name already exists' }]);
      } else {
        setApiError([{ field: 'name', message: normalized.message }]);
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: CategoryChanges }) =>
      categoryGateway.updateCategory(id, changes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoriesKeys.lists() });
      setApiError(null);
      setEditingCategory(null);
      setView('list');
    },
    onError: (err) => {
      const normalized = normalizeApiError(err);
      if (normalized.fieldErrors && normalized.fieldErrors.length > 0) {
        setApiError(normalized.fieldErrors);
      } else if (normalized.type === 'CONFLICT' || normalized.message.toLowerCase().includes('exist') || normalized.message.toLowerCase().includes('duplicate')) {
        setApiError([{ field: 'name', message: normalized.message !== 'An error occurred processing your request.' ? normalized.message : 'A category with this name already exists' }]);
      } else {
        setApiError([{ field: 'name', message: normalized.message }]);
      }
    },
  });

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setView('list');
      setEditingCategory(null);
      setApiError(null);
    }
    onOpenChange(isOpen);
  };

  const renderContent = () => {
    if (view === 'add' || view === 'edit') {
      return (
        <div className="p-1">
          <CategoryForm
            initialData={editingCategory}
            isPending={createMutation.isPending || updateMutation.isPending}
            apiError={apiError}
            onClearError={() => setApiError(null)}
            onSubmit={(data) => {
              setApiError(null);
              if (view === 'add' && data.image) {
                createMutation.mutate({ name: data.name, image: data.image });
              } else if (view === 'edit' && editingCategory) {
                updateMutation.mutate({ id: editingCategory.id, changes: data });
              }
            }}
            onCancel={() => {
              setView('list');
              setEditingCategory(null);
              setApiError(null);
            }}
          />
        </div>
      );
    }

    if (isLoading) {
      return <PageLoadingState />;
    }

    if (isError) {
      return (
        <div className="p-8 text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-danger mx-auto" />
          <p className="text-text-secondary">{normalizeApiError(error).message}</p>
          <Button variant="outline" onClick={() => refetch()}>
            Try Again
          </Button>
        </div>
      );
    }

    if (categories.length === 0) {
      return (
        <div className="text-center py-12 px-4 border-2 border-dashed border-border-default rounded-xl bg-slate-50">
          <p className="text-text-secondary mb-4">No categories found.</p>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setView('add')}
          >
            Add Category
          </Button>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setView('add')}
          >
            Add Category
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          {categories.map((category) => (
            <div
              key={category.id}
              className="bg-surface rounded-lg border border-border-default shadow-sm p-4 flex items-center gap-4 transition-colors hover:bg-slate-50"
            >
              <div className="w-16 h-16 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden border border-border-subtle">
                <img
                  src={category.imageUrl}
                  alt={category.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-grow min-w-0">
                <h3 className="text-base font-semibold text-text-primary truncate">{category.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Edit ${category.name}`}
                  icon={<Pen className="w-4 h-4" />}
                  onClick={() => {
                    setEditingCategory(category);
                    setView('edit');
                  }}
                >
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Delete ${category.name}`}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  icon={<Trash2 className="w-4 h-4" />}
                  onClick={() => setDeletingCategory(category)}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const getTitle = () => {
    if (view === 'add') return 'Add Category';
    if (view === 'edit') return 'Edit Category';
    return 'Manage Categories';
  };

  return (
    <>
      <Dialog 
        open={open} 
        onOpenChange={handleOpenChange} 
        title={getTitle()}
        maxWidth={view === 'list' ? 'max-w-3xl' : 'max-w-lg'}
      >
        {renderContent()}
      </Dialog>

      <DeleteCategoryDialog
        category={deletingCategory}
        open={!!deletingCategory}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeletingCategory(null);
        }}
      />
    </>
  );
};
