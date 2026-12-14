import { useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/common/Button';
import { Settings } from 'lucide-react';
import { CategoryManager } from './CategoryManager';
import { ProductManager } from '../products/ProductManager';

export const ProductsPage = () => {
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Products"
          description="Manage the product catalog and underlying categories."
        />
        <Button
          variant="outline"
          onClick={() => setIsCategoryManagerOpen(true)}
          icon={<Settings className="h-4 w-4" />}
        >
          Manage Categories
        </Button>
      </div>

      <ProductManager />

      <CategoryManager open={isCategoryManagerOpen} onOpenChange={setIsCategoryManagerOpen} />
    </div>
  );
};
