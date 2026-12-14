import { useEffect, useState } from 'react';
import { SalespersonListParams, SalespersonStatus } from './models';
import { Input } from '../../components/forms/Input';
import { Select } from '../../components/forms/Select';

interface SalespersonFiltersProps {
  filters: SalespersonListParams;
  onFiltersChange: (newFilters: SalespersonListParams) => void;
}

export function SalespersonFilters({ filters, onFiltersChange }: SalespersonFiltersProps) {
  const [searchValue, setSearchValue] = useState(filters.search || '');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== (filters.search || '')) {
        onFiltersChange({ ...filters, search: searchValue || undefined, page: 1 });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchValue, filters, onFiltersChange]);

  return (
    <div className="bg-surface p-4 border border-border-default rounded-md mb-4 flex flex-col md:flex-row gap-4 flex-wrap items-end">
      <div className="flex-1 min-w-[200px]">
        <Input
          placeholder="Search by name, email, or phone..."
          aria-label="Search"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
        />
      </div>

      <div className="w-full sm:w-48">
        <Select
          value={filters.status || ''}
          onChange={(e) =>
            onFiltersChange({
              ...filters,
              status: (e.target.value as SalespersonStatus) || undefined,
              page: 1,
            })
          }
          aria-label="Filter by Status"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </Select>
      </div>
    </div>
  );
}
