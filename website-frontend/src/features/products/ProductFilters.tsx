import { useEffect, useRef, useState } from 'react';
import { ProductFilters as ProductFiltersModel } from './models';
import { Input } from '../../components/forms/Input';
import { Select } from '../../components/forms/Select';
import { Checkbox } from '../../components/forms/Checkbox';
import { Button } from '../../components/common/Button';
import { useQuery } from '@tanstack/react-query';
import { categoryGateway } from '../categories/gateway';
import { categoriesKeys } from '../categories/query-keys';

interface ProductFiltersProps {
  filters: ProductFiltersModel;
  onFiltersChange: (newFilters: ProductFiltersModel) => void;
}

export const ProductFilters = ({ filters, onFiltersChange }: ProductFiltersProps) => {
  const [searchValue, setSearchValue] = useState(filters.search || '');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const lastCommittedSearch = useRef(filters.search || '');
  const {
    limit,
    search,
    categoryId,
    minPrice,
    maxPrice,
    minQuantity,
    lowStock,
  } = filters;
  const displayedSearchValue = isSearchFocused ? searchValue : search || '';

  // Debounce search
  useEffect(() => {
    if (!isSearchFocused) return;

    const timer = setTimeout(() => {
      if (searchValue === lastCommittedSearch.current) return;

      lastCommittedSearch.current = searchValue;
      onFiltersChange({
        page: 1,
        limit,
        search: searchValue || undefined,
        categoryId,
        minPrice,
        maxPrice,
        minQuantity,
        lowStock,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [
    isSearchFocused,
    searchValue,
    search,
    limit,
    categoryId,
    minPrice,
    maxPrice,
    minQuantity,
    lowStock,
    onFiltersChange,
  ]);

  const { data: categories = [] } = useQuery({
    queryKey: categoriesKeys.lists(),
    queryFn: () => categoryGateway.listCategories(),
  });

  const handleChange = (
    key: keyof ProductFiltersModel,
    value: string | number | boolean | undefined
  ) => {
    onFiltersChange({ ...filters, [key]: value, page: 1 });
  };

  const handleClear = () => {
    setSearchValue('');
    onFiltersChange({ page: 1, limit });
  };

  return (
    <div className="bg-surface p-4 border border-border-default rounded-md mb-4 flex flex-col md:flex-row gap-4 flex-wrap items-end">
      <div className="flex-1 min-w-[200px]">
        <Input
          aria-label="Search"
          placeholder="Search products..."
          value={displayedSearchValue}
          onFocus={() => {
            setSearchValue(search || '');
            setIsSearchFocused(true);
          }}
          onBlur={() => setIsSearchFocused(false)}
          onChange={(e) => setSearchValue(e.target.value)}
        />
      </div>

      <div className="w-full md:w-auto min-w-[150px]">
        <Select
          aria-label="Category"
          value={categoryId || ''}
          onChange={(e) => handleChange('categoryId', e.target.value || undefined)}
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="w-full md:w-auto min-w-[120px]">
        <Input
          type="number"
          aria-label="Min Price"
          placeholder="Min Price (0.00)"
          min="0"
          step="0.01"
          value={minPrice ?? ''}
          onChange={(e) =>
            handleChange('minPrice', e.target.value ? Number(e.target.value) : undefined)
          }
        />
      </div>
      <div className="w-full md:w-auto min-w-[120px]">
        <Input
          type="number"
          aria-label="Max Price"
          placeholder="Max Price (0.00)"
          min="0"
          step="0.01"
          value={maxPrice ?? ''}
          onChange={(e) =>
            handleChange('maxPrice', e.target.value ? Number(e.target.value) : undefined)
          }
        />
      </div>
      <div className="w-full md:w-auto min-w-[120px]">
        <Input
          type="number"
          aria-label="Min Qty"
          placeholder="Min Qty (0)"
          min="0"
          step="1"
          value={minQuantity ?? ''}
          onChange={(e) =>
            handleChange('minQuantity', e.target.value ? Number(e.target.value) : undefined)
          }
        />
      </div>

      <div className="flex items-center gap-2 h-10 px-2">
        <label className="flex items-center gap-2 cursor-pointer text-sm text-text-primary font-medium">
          <Checkbox
            checked={lowStock || false}
            onChange={(e) => handleChange('lowStock', e.target.checked || undefined)}
          />
          Low Stock Only
        </label>
      </div>

      <div>
        <Button variant="outline" onClick={handleClear}>
          Clear Filters
        </Button>
      </div>
    </div>
  );
};
