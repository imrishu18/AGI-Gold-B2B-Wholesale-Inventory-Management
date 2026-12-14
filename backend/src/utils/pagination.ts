export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginationInput {
  page?: number | null;
  limit?: number | null;
}

export interface NormalizedPagination {
  page: number;
  limit: number;
  skip: number;
}

export const normalizePagination = (
  input: PaginationInput = {},
  defaults = { page: 1, limit: 20, maxLimit: 100 },
): NormalizedPagination => {
  const parsedPage = Number(input.page);
  const parsedLimit = Number(input.limit);
  const page = Number.isInteger(parsedPage) && parsedPage > 0
    ? parsedPage
    : defaults.page;
  const requestedLimit = Number.isInteger(parsedLimit) && parsedLimit > 0
    ? parsedLimit
    : defaults.limit;
  const limit = Math.min(requestedLimit, defaults.maxLimit);
  return { page, limit, skip: (page - 1) * limit };
};

export const normalizeSearch = (
  search?: string | null,
): string | undefined => {
  const normalized = search?.trim();
  return normalized ? normalized : undefined;
};

export const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const isLowStock = (quantity: number): boolean => quantity >= 0 && quantity < 20;

export const createPaginationMeta = (
  page: number,
  limit: number,
  total: number,
): PaginationMeta => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

