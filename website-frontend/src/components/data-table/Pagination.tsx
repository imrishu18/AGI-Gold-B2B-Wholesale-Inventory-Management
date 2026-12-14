import { Button } from '../common/Button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Select } from '../forms/Select';

export interface PaginationProps {
  currentPage: number;
  totalPages?: number;
  pageSize?: number;
  limit?: number;
  totalCount?: number;
  total?: number;
  itemLabel?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

export function Pagination({
  currentPage,
  totalPages,
  pageSize,
  limit,
  totalCount,
  total,
  itemLabel = 'records',
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  const actualPageSize = pageSize ?? limit;
  const actualTotal = totalCount ?? total;
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-2 py-4 border-t border-border-default">
      <div className="flex flex-wrap items-center gap-4 text-sm text-text-muted">
        {actualTotal !== undefined && (
          <div className="font-semibold text-text-primary bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
            Total {itemLabel}: <span className="text-primary font-bold">{actualTotal}</span>
          </div>
        )}
        {actualPageSize && onPageSizeChange && (
          <div className="flex items-center gap-2">
            <span>Rows per page</span>
            <Select
              value={actualPageSize.toString()}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 w-[70px] py-1"
            >
              {[10, 20, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </div>
        )}
        {totalPages !== undefined && (
          <div>
            Page {currentPage} of {totalPages}
          </div>
        )}
        {totalPages === undefined && <div>Page {currentPage}</div>}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          icon={<ChevronLeft className="h-4 w-4" />}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={totalPages !== undefined && currentPage >= totalPages}
        >
          Next
          <ChevronRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
