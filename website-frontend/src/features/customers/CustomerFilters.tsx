import { useEffect, useState } from 'react';
import { CustomerListParams, CustomerCategory } from './models';
import { Input } from '../../components/forms/Input';
import { Select } from '../../components/forms/Select';

interface CustomerFiltersProps {
  filters: CustomerListParams;
  onFiltersChange: (newFilters: CustomerListParams) => void;
}

export function CustomerFilters({ filters, onFiltersChange }: CustomerFiltersProps) {
  const [searchTerm, setSearchTerm] = useState(filters.search || '');

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      if (searchTerm !== (filters.search || '')) {
        onFiltersChange({
          ...filters,
          page: 1, // Reset page on search change
          search: searchTerm || undefined,
        });
      }
    }, 400); // 400ms debounce
    return () => clearTimeout(handler);
  }, [searchTerm, filters, onFiltersChange]);

  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value as CustomerCategory | '';
    onFiltersChange({
      ...filters,
      page: 1, // Reset page on category change
      category: val || undefined,
    });
  };

  const clearFilters = () => {
    setSearchTerm('');
    onFiltersChange({
      ...filters,
      page: 1,
      search: undefined,
      category: undefined,
    });
  };

  const hasActiveFilters = !!filters.search || !!filters.category;

  return (
    <div className="bg-surface p-4 border border-border-default rounded-md mb-4 flex flex-col md:flex-row gap-4 flex-wrap items-end">
      <div className="flex-1 min-w-[200px]">
        <Input
          aria-label="Search"
          placeholder="Search by name, phone, email, PAN..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="w-full md:w-auto min-w-[150px]">
        <Select
          aria-label="Category"
          value={filters.category || ''}
          onChange={handleCategoryChange}
        >
          <option value="">All Categories</option>
          <option value="A">Category A</option>
          <option value="B">Category B</option>
          <option value="C">Category C</option>
        </Select>
      </div>

      {hasActiveFilters && (
        <div className="w-full md:w-auto">
          <button
            type="button"
            className="text-sm font-medium text-text-secondary hover:text-primary transition-colors underline"
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}
