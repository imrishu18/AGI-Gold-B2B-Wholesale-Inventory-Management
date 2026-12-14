import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession } from "@/app/session";
import type { NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText, AppTextInput } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { searchSelectableCustomers, type SelectableCustomer } from "../api/customer-search-api";
import { useSalespersonCustomer } from "../context/salesperson-customer-context";

type CustomerSelectionScreenProps = {
  onBack: () => void;
};

const SEARCH_DEBOUNCE_MS = 300;
const CUSTOMER_PAGE_SIZE = 10;

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

function CustomerRow({ customer, selected, onSelect }: { customer: SelectableCustomer; selected: boolean; onSelect: (customer: SelectableCustomer) => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityLabel={`Select ${customer.displayName}`} accessibilityRole="button" onPress={() => onSelect(customer)}>
      <AppCard style={{ borderColor: selected ? theme.colors.primary : theme.colors.border, gap: theme.spacing.xs }} testID="customer-selection-row">
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.md }}>
          <AppText variant="bodyStrong">{customer.displayName}</AppText>
          {selected ? <AppText variant="caption" color={theme.colors.success}>Selected</AppText> : null}
        </View>
        {customer.category ? <AppText variant="small" color={theme.colors.textSecondary}>Category {customer.category}</AppText> : null}
      </AppCard>
    </Pressable>
  );
}

export function CustomerSelectionScreen({ onBack }: CustomerSelectionScreenProps) {
  const session = useSession();
  const connectivity = useConnectivity();
  const theme = useTheme();
  const { selectedCustomer, selectCustomer, clearSelectedCustomer } = useSalespersonCustomer();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const activeSalesperson = session.state.status === "AUTHENTICATED_SALESPERSON_ACTIVE";
  const salespersonId = activeSalesperson ? session.state.user?.id ?? "" : "";
  const normalizedSearch = search.trim();

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(normalizedSearch), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [normalizedSearch]);

  const query = useInfiniteQuery({
    enabled: activeSalesperson,
    queryKey: ["customers", "selection", salespersonId, debouncedSearch],
    queryFn: ({ pageParam, signal }) => searchSelectableCustomers(session.apiClient, { search: debouncedSearch, page: pageParam, limit: CUSTOMER_PAGE_SIZE }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined,
    retry: false,
    staleTime: 15_000,
  });
  const customers = useMemo(() => {
    const byId = new Map<string, SelectableCustomer>();
    for (const page of query.data?.pages ?? []) {
      for (const customer of page.customers) {
        byId.set(customer.id, customer);
      }
    }
    return Array.from(byId.values());
  }, [query.data?.pages]);
  const firstMeta = query.data?.pages[0]?.meta;
  const latestMeta = query.data?.pages.at(-1)?.meta;

  const selectedId = selectedCustomer?.id ?? null;
  const selectedSummary = useMemo(() => selectedCustomer ? `${selectedCustomer.displayName}${selectedCustomer.category ? ` | Category ${selectedCustomer.category}` : ""}` : null, [selectedCustomer]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  if (!activeSalesperson) {
    return (
      <AppScreen testID="customer-selection-denied">
        <AppErrorState title="Customer selection unavailable" message="Only active salespersons can select customers." />
        <AppButton label="Back" variant="secondary" onPress={onBack} />
      </AppScreen>
    );
  }

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID="customer-selection-screen">
      <FlatList
        data={customers}
        keyExtractor={(customer) => customer.id}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.xxl, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        refreshControl={<RefreshControl refreshing={refreshing || query.isRefetching} onRefresh={() => void onRefresh()} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) {
            void query.fetchNextPage();
          }
        }}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.lg }}>
            <View style={{ gap: theme.spacing.sm }}>
              <AppText accessibilityRole="header" variant="h1">Select Customer</AppText>
              <AppText variant="body" color={theme.colors.textSecondary}>
                Choose the customer for salesperson ordering. Catalog prices remain unchanged until backend-selected pricing is available.
              </AppText>
              {firstMeta ? (
                <AppText variant="small" color={theme.colors.textSecondary}>{firstMeta.total} eligible customers</AppText>
              ) : null}
            </View>
            <AppButton label="Back" variant="secondary" onPress={onBack} />
            {connectivity.isOffline ? (
              <AppCard style={{ backgroundColor: theme.colors.warningBg }}>
                <AppText variant="bodyStrong" color={theme.colors.warning}>Offline. Showing saved customer results if available.</AppText>
              </AppCard>
            ) : null}
            {selectedSummary ? (
              <AppCard style={{ gap: theme.spacing.sm }} testID="selected-customer-card">
                <AppText variant="bodyStrong">Selected customer</AppText>
                <AppText variant="body" color={theme.colors.textSecondary}>{selectedSummary}</AppText>
                <AppButton label="Clear Selection" variant="secondary" onPress={clearSelectedCustomer} />
              </AppCard>
            ) : null}
            <AppTextInput
              label="Search customers"
              value={search}
              onChangeText={setSearch}
              placeholder="Search by customer name"
              accessibilityLabel="Search customers"
            />
            {query.isLoading && !query.data ? <AppLoader label="Loading customers" /> : null}
            {query.isError && !query.data ? <AppErrorState title="Customers unavailable" message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
          </View>
        }
        ListEmptyComponent={!query.isLoading && !query.isError ? <AppEmptyState title="No customers found" message="Try another search term." /> : null}
        ListFooterComponent={
          <View style={{ paddingVertical: theme.spacing.sm }}>
            {query.isFetchingNextPage ? <AppLoader label="Loading more customers" /> : null}
            {query.isFetchNextPageError ? (
              <AppErrorState title="More customers unavailable" message={errorMessage(query.error)} retryLabel="Retry loading more" onRetry={() => void query.fetchNextPage()} />
            ) : null}
            {!query.hasNextPage && customers.length > 0 ? (
              <AppText variant="small" align="center" color={theme.colors.textTertiary}>
                End of results{latestMeta ? ` (${latestMeta.page} of ${latestMeta.totalPages})` : ""}
              </AppText>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <CustomerRow customer={item} selected={item.id === selectedId} onSelect={selectCustomer} />
        )}
      />
    </AppScreen>
  );
}
