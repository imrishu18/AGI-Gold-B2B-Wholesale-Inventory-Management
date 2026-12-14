import { useEffect, useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OrderListParams, OrderStatus, PaymentStatus, PlacedBy } from './models';
import { Input } from '../../components/forms/Input';
import { Select } from '../../components/forms/Select';

export function OrderFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const params: OrderListParams = useMemo(() => {
    return {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '10', 10),
      search: searchParams.get('search') || undefined,
      orderStatus: (searchParams.get('orderStatus') as OrderStatus) || undefined,
      paymentStatus: (searchParams.get('paymentStatus') as PaymentStatus) || undefined,
      placedBy: (searchParams.get('placedBy') as PlacedBy) || undefined,
    };
  }, [searchParams]);

  const setParams = useCallback(
    (newParams: Partial<OrderListParams>) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(newParams).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      });
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  const [searchValue, setSearchValue] = useState(params.search || '');

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== (params.search || '')) {
        setParams({ search: searchValue, page: 1 });
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchValue, params.search, setParams, setSearchParams]);

  return (
    <div className="bg-surface p-4 border border-border-default rounded-md mb-4 flex flex-col md:flex-row gap-4 flex-wrap items-end">
      <div className="flex-1 min-w-[200px]">
        <Input
          placeholder="Search by ID, name, or phone..."
          aria-label="Search"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
        />
      </div>

      <div className="w-full md:w-auto min-w-[150px]">
        <Select
          aria-label="Order Status"
          value={params.orderStatus || ''}
          onChange={(e) =>
            setParams({ orderStatus: (e.target.value as OrderStatus) || undefined, page: 1 })
          }
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      </div>

      <div className="w-full md:w-auto min-w-[150px]">
        <Select
          aria-label="Payment Status"
          value={params.paymentStatus || ''}
          onChange={(e) =>
            setParams({ paymentStatus: (e.target.value as PaymentStatus) || undefined, page: 1 })
          }
        >
          <option value="">All Payments</option>
          <option value="pending">Pending</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
        </Select>
      </div>

      <div className="w-full md:w-auto min-w-[150px]">
        <Select
          aria-label="Placed By"
          value={params.placedBy || ''}
          onChange={(e) =>
            setParams({ placedBy: (e.target.value as PlacedBy) || undefined, page: 1 })
          }
        >
          <option value="">Placed By Any</option>
          <option value="customer">Customer</option>
          <option value="salesperson">Salesperson</option>
        </Select>
      </div>
    </div>
  );
}
