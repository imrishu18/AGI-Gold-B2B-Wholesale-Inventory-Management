export const bannersKeys = {
  all: ['banners'] as const,
  lists: () => [...bannersKeys.all, 'list'] as const,
  list: (filters: Record<string, unknown>) => [...bannersKeys.lists(), { filters }] as const,
  details: () => [...bannersKeys.all, 'detail'] as const,
  detail: (id: string) => [...bannersKeys.details(), id] as const,
};
