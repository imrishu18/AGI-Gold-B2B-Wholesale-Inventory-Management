import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { FlatList, Modal, Pressable, RefreshControl, TextInput, useWindowDimensions, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import { useAddCartItem, useCart, useRemoveCartItem, useUpdateCartItem, type CartItem } from "@/features/cart";
import type { NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { normalizeProductSearch, productCategoryName, productDisplayPrice, productSku, productStableId, type ProductListCategory, type ProductListFilters, type ProductListItem, type ProductRole } from "../api/products-api";
import { ProductCard } from "../components/product-card";
import { useDebouncedValue } from "../hooks/use-debounced-value";
import { useFlattenedProducts, useProductCategories, useProducts } from "../hooks/use-products";

type ProductListScreenProps = {
  onOpenProduct: (productId: string) => void;
  onOpenNotifications?: () => void;
  selectedCustomerId?: string | null;
  initialCategoryId?: string | null;
  focusSearchToken?: number;
};

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
};

export type AdvancedFilters = {
  minPriceText: string;
  maxPriceText: string;
  inStockOnly: boolean;
  lowStockOnly: boolean;
};

const SEARCH_DEBOUNCE_MS = 300;
const SCREEN_HORIZONTAL_PADDING = 12;
const GRID_GAP = 8;

export function buildCartItemByProductId(items: CartItem[] | undefined): Map<string, CartItem> {
  const byProductId = new Map<string, CartItem>();
  for (const item of items ?? []) {
    if (item.productId.trim()) byProductId.set(item.productId, item);
  }
  return byProductId;
}

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "external_service") return "Service temporarily unavailable. We will retry briefly; pull to refresh or try again shortly.";
  if (error.kind === "server") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

export function parseOptionalNonNegativeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function activeAdvancedFilterCount(filters: AdvancedFilters): number {
  return [filters.minPriceText.trim(), filters.maxPriceText.trim(), filters.inStockOnly, filters.lowStockOnly].filter(Boolean).length;
}

export function hasInvalidAdvancedPriceRange(filters: AdvancedFilters): boolean {
  const minPrice = parseOptionalNonNegativeNumber(filters.minPriceText);
  const maxPrice = parseOptionalNonNegativeNumber(filters.maxPriceText);
  return typeof minPrice === "number" && typeof maxPrice === "number" && minPrice > maxPrice;
}

export function buildAdvancedProductFilters(filters: AdvancedFilters): Pick<ProductListFilters, "minPrice" | "maxPrice" | "minQuantity" | "lowStock"> {
  const minPrice = parseOptionalNonNegativeNumber(filters.minPriceText);
  const maxPrice = parseOptionalNonNegativeNumber(filters.maxPriceText);
  const invalidPriceRange = hasInvalidAdvancedPriceRange(filters);

  return {
    minPrice: invalidPriceRange ? null : minPrice,
    maxPrice: invalidPriceRange ? null : maxPrice,
    minQuantity: filters.inStockOnly ? 1 : null,
    lowStock: filters.lowStockOnly,
  };
}

function productMatchesSearch(product: ProductListItem, search: string): boolean {
  const normalizedSearch = search.trim().toLowerCase();
  if (!normalizedSearch) return true;
  const searchableValues = [
    product.name,
    product.description,
    productCategoryName(product),
    productSku(product),
  ];
  return searchableValues.some((value) => value?.toLowerCase().includes(normalizedSearch));
}

function productMatchesCategory(product: ProductListItem, categoryId: string | null): boolean {
  if (!categoryId) return true;
  const category = product.categoryId;
  return typeof category === "object" && category !== null
    ? category._id === categoryId
    : category === categoryId;
}

function productMatchesAdvancedFilters(product: ProductListItem, filters: AdvancedFilters, role: ProductRole): boolean {
  const minPrice = parseOptionalNonNegativeNumber(filters.minPriceText);
  const maxPrice = parseOptionalNonNegativeNumber(filters.maxPriceText);
  const invalidPriceRange = typeof minPrice === "number" && typeof maxPrice === "number" && minPrice > maxPrice;
  if (!invalidPriceRange) {
    const price = productDisplayPrice(product, role);
    if (typeof minPrice === "number" && (typeof price !== "number" || price < minPrice)) return false;
    if (typeof maxPrice === "number" && (typeof price !== "number" || price > maxPrice)) return false;
  }
  if (filters.inStockOnly && product.availableQuantity < 1) return false;
  if (filters.lowStockOnly && product.availableQuantity >= 20) return false;
  return true;
}

function productMatchesVisibleFilters(product: ProductListItem, search: string, categoryId: string | null, advancedFilters: AdvancedFilters, role: ProductRole): boolean {
  return productMatchesSearch(product, search)
    && productMatchesCategory(product, categoryId)
    && productMatchesAdvancedFilters(product, advancedFilters, role);
}

function CategoryChip({ category, selected, onPress }: { category: ProductListCategory | null; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  const label = category?.name ?? "All";

  return (
    <Pressable
      accessibilityLabel={`${label} category filter`}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
        borderColor: selected ? theme.colors.primary : theme.colors.borderStrong,
        borderRadius: theme.radius.full,
        borderWidth: theme.borders.hairline,
        justifyContent: "center",
        minHeight: 32,
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <AppText variant="caption" color={selected ? theme.colors.textInverse : theme.colors.textPrimary} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

function HeaderBar({ role, onOpenNotifications }: { role: "customer" | "salesperson"; onOpenNotifications?: () => void }) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: theme.colors.surface,
        borderTopLeftRadius: theme.radius.md,
        borderTopRightRadius: theme.radius.md,
        flexDirection: "row",
        height: 52,
        justifyContent: "space-between",
        paddingHorizontal: theme.spacing.md,
      }}
    >
      <Ionicons name="construct-outline" size={20} color={theme.colors.primaryDark} />
      <AppText variant="h3" color={theme.colors.primary} numberOfLines={1}>
        AGI GOLD
      </AppText>
      {role === "customer" && onOpenNotifications ? (
        <Pressable
          accessibilityLabel="Open notifications"
          accessibilityRole="button"
          onPress={onOpenNotifications}
          style={{ alignItems: "center", height: 36, justifyContent: "center", width: 36 }}
        >
          <Ionicons name="notifications-outline" size={18} color={theme.colors.primaryDark} />
        </Pressable>
      ) : (
        <View style={{ width: 36 }} />
      )}
    </View>
  );
}

function AdvancedFilterModal({
  visible,
  draft,
  setDraft,
  hasInvalidPriceRange,
  onApply,
  onClear,
  onClose,
}: {
  visible: boolean;
  draft: AdvancedFilters;
  setDraft: Dispatch<SetStateAction<AdvancedFilters>>;
  hasInvalidPriceRange: boolean;
  onApply: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();

  const updateDraft = (patch: Partial<AdvancedFilters>) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <Modal animationType="none" transparent visible={visible} onRequestClose={onClose}>
      <View style={{ backgroundColor: "rgba(15, 23, 42, 0.35)", flex: 1, justifyContent: "flex-end" }}>
        <View
          style={{
            backgroundColor: theme.colors.surface,
            borderTopLeftRadius: theme.radius.lg,
            borderTopRightRadius: theme.radius.lg,
            gap: theme.spacing.lg,
            padding: theme.spacing.lg,
          }}
        >
          <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
            <AppText variant="h3">Filters</AppText>
            <Pressable accessibilityLabel="Close filters" accessibilityRole="button" onPress={onClose} style={{ alignItems: "center", height: 36, justifyContent: "center", width: 36 }}>
              <Ionicons name="close" size={22} color={theme.colors.textSecondary} />
            </Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <TextInput
              accessibilityLabel="Minimum price"
              keyboardType="numeric"
              onChangeText={(value) => updateDraft({ minPriceText: value })}
              placeholder="Min price"
              placeholderTextColor={theme.colors.textTertiary}
              style={{
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: hasInvalidPriceRange ? theme.colors.danger : theme.colors.borderStrong,
                borderRadius: theme.radius.sm,
                borderWidth: theme.borders.hairline,
                color: theme.colors.textPrimary,
                flex: 1,
                minHeight: 44,
                paddingHorizontal: theme.spacing.md,
              }}
              value={draft.minPriceText}
            />
            <TextInput
              accessibilityLabel="Maximum price"
              keyboardType="numeric"
              onChangeText={(value) => updateDraft({ maxPriceText: value })}
              placeholder="Max price"
              placeholderTextColor={theme.colors.textTertiary}
              style={{
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: hasInvalidPriceRange ? theme.colors.danger : theme.colors.borderStrong,
                borderRadius: theme.radius.sm,
                borderWidth: theme.borders.hairline,
                color: theme.colors.textPrimary,
                flex: 1,
                minHeight: 44,
                paddingHorizontal: theme.spacing.md,
              }}
              value={draft.maxPriceText}
            />
          </View>
          {hasInvalidPriceRange ? <AppText variant="small" color={theme.colors.danger}>Minimum price cannot exceed maximum price.</AppText> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
            {[
              { label: "In stock", selected: draft.inStockOnly, onPress: () => updateDraft({ inStockOnly: !draft.inStockOnly }) },
              { label: "Low stock", selected: draft.lowStockOnly, onPress: () => updateDraft({ lowStockOnly: !draft.lowStockOnly }) },
            ].map((filter) => (
              <Pressable
                key={filter.label}
                accessibilityLabel={`${filter.label} filter`}
                accessibilityRole="button"
                accessibilityState={{ selected: filter.selected }}
                onPress={filter.onPress}
                style={{
                  backgroundColor: filter.selected ? theme.colors.primaryLight : theme.colors.surface,
                  borderColor: filter.selected ? theme.colors.primary : theme.colors.borderStrong,
                  borderRadius: theme.radius.full,
                  borderWidth: theme.borders.hairline,
                  minHeight: 36,
                  justifyContent: "center",
                  paddingHorizontal: theme.spacing.md,
                }}
              >
                <AppText variant="caption" color={filter.selected ? theme.colors.primaryDark : theme.colors.textSecondary}>{filter.label}</AppText>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
            <AppButton label="Clear filters" variant="secondary" onPress={onClear} />
            <AppButton label="Apply" disabled={hasInvalidPriceRange} onPress={onApply} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ProductListHeader({
  role,
  onOpenNotifications,
  searchText,
  setSearchText,
  searchInputRef,
  categories,
  categoryId,
  setCategoryId,
  advancedFilters,
  setAdvancedFilters,
  clearAllFilters,
  hasActiveFilters,
  total,
  isSearching,
  hasInvalidPriceRange,
}: {
  role: "customer" | "salesperson";
  onOpenNotifications?: () => void;
  searchText: string;
  setSearchText: (value: string) => void;
  searchInputRef?: RefObject<TextInput | null>;
  categories: ProductListCategory[];
  categoryId: string | null;
  setCategoryId: (value: string | null) => void;
  advancedFilters: AdvancedFilters;
  setAdvancedFilters: (value: AdvancedFilters) => void;
  clearAllFilters: () => void;
  hasActiveFilters: boolean;
  total?: number;
  isSearching: boolean;
  hasInvalidPriceRange: boolean;
}) {
  const theme = useTheme();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<AdvancedFilters>(advancedFilters);
  const draftMinPrice = parseOptionalNonNegativeNumber(draftFilters.minPriceText);
  const draftMaxPrice = parseOptionalNonNegativeNumber(draftFilters.maxPriceText);
  const draftInvalidPriceRange = typeof draftMinPrice === "number" && typeof draftMaxPrice === "number" && draftMinPrice > draftMaxPrice;
  const appliedAdvancedCount = activeAdvancedFilterCount(advancedFilters);

  const openFilters = () => {
    setDraftFilters(advancedFilters);
    setFiltersOpen(true);
  };

  const applyFilters = () => {
    if (draftInvalidPriceRange) return;
    setAdvancedFilters(draftFilters);
    setFiltersOpen(false);
  };

  const clearAdvancedFilters = () => {
    const emptyFilters = { minPriceText: "", maxPriceText: "", inStockOnly: false, lowStockOnly: false };
    setDraftFilters(emptyFilters);
    setAdvancedFilters(emptyFilters);
  };

  return (
    <View style={{ gap: theme.spacing.md }}>
      <HeaderBar role={role} onOpenNotifications={onOpenNotifications} />
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
          <AppText variant="bodyStrong">Products</AppText>
          <AppText variant="small" color={theme.colors.textSecondary}>
            {isSearching ? "Searching..." : typeof total === "number" ? `${total} products` : "Catalog results"}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          <View
            style={{
              alignItems: "center",
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.borderStrong,
              borderRadius: theme.radius.sm,
              borderWidth: theme.borders.hairline,
              flex: 1,
              flexDirection: "row",
              gap: theme.spacing.sm,
              minHeight: 44,
              paddingHorizontal: theme.spacing.md,
            }}
          >
            <Ionicons name="search" size={16} color={theme.colors.textSecondary} />
            <TextInput
              ref={searchInputRef}
              accessibilityLabel="Search products"
              allowFontScaling
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="never"
              onChangeText={setSearchText}
              placeholder="Search AGI GOLD products..."
              placeholderTextColor={theme.colors.textTertiary}
              returnKeyType="search"
              style={{ color: theme.colors.textPrimary, flex: 1, fontSize: 12, minHeight: 42, paddingVertical: 0 }}
              value={searchText}
            />
            {searchText ? (
              <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => setSearchText("")} style={{ alignItems: "center", height: 32, justifyContent: "center", width: 32 }}>
                <Ionicons name="close-circle" size={16} color={theme.colors.textTertiary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityLabel="Open product filters"
            accessibilityRole="button"
            accessibilityState={{ selected: appliedAdvancedCount > 0 }}
            onPress={openFilters}
            style={{
              alignItems: "center",
              backgroundColor: appliedAdvancedCount > 0 ? theme.colors.primaryLight : theme.colors.surface,
              borderColor: hasInvalidPriceRange ? theme.colors.danger : appliedAdvancedCount > 0 ? theme.colors.primary : theme.colors.borderStrong,
              borderRadius: theme.radius.sm,
              borderWidth: theme.borders.hairline,
              height: 44,
              justifyContent: "center",
              width: 44,
            }}
          >
            <Ionicons name="options-outline" size={18} color={appliedAdvancedCount > 0 ? theme.colors.primaryDark : theme.colors.textSecondary} />
          </Pressable>
        </View>
      </View>
      <FlatList
        data={[null, ...categories]}
        horizontal
        keyExtractor={(item) => item?._id ?? "all"}
        renderItem={({ item }) => (
          <CategoryChip category={item} selected={(item?._id ?? null) === categoryId} onPress={() => setCategoryId(item?._id ?? null)} />
        )}
        contentContainerStyle={{ gap: theme.spacing.sm }}
        showsHorizontalScrollIndicator={false}
      />
      {hasActiveFilters ? (
        <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "flex-end" }}>
          <AppButton label="Clear all" variant="ghost" onPress={clearAllFilters} />
        </View>
      ) : null}
      <AdvancedFilterModal
        visible={filtersOpen}
        draft={draftFilters}
        setDraft={setDraftFilters}
        hasInvalidPriceRange={draftInvalidPriceRange}
        onApply={applyFilters}
        onClear={clearAdvancedFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
}

export function ProductListScreen({ onOpenProduct, onOpenNotifications, selectedCustomerId = null, initialCategoryId = null, focusSearchToken }: ProductListScreenProps) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen>
        <AppErrorState title="Sign in required" message="Please sign in to view Products." />
      </AppScreen>
    );
  }

  return (
    <AuthenticatedProductListScreen
      session={session as AuthenticatedSessionContext}
      onOpenProduct={onOpenProduct}
      onOpenNotifications={onOpenNotifications}
      selectedCustomerId={selectedCustomerId}
      initialCategoryId={initialCategoryId}
      focusSearchToken={focusSearchToken}
    />
  );
}

function AuthenticatedProductListScreen({
  session,
  onOpenProduct,
  onOpenNotifications,
  selectedCustomerId,
  initialCategoryId,
  focusSearchToken,
}: {
  session: AuthenticatedSessionContext;
  onOpenProduct: (productId: string) => void;
  onOpenNotifications?: () => void;
  selectedCustomerId: string | null;
  initialCategoryId: string | null;
  focusSearchToken?: number;
}) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const connectivity = useConnectivity();
  const role = session.state.user.role;
  const userId = session.state.user.id;
  const [searchText, setSearchText] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(initialCategoryId);
  const searchInputRef = useRef<TextInput>(null);
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilters>({ minPriceText: "", maxPriceText: "", inStockOnly: false, lowStockOnly: false });
  const [refreshing, setRefreshing] = useState(false);
  const [pendingCartProductIds, setPendingCartProductIds] = useState<Set<string>>(() => new Set());
  const pendingCartProductIdsRef = useRef<Set<string>>(new Set());
  const normalizedSearchText = normalizeProductSearch(searchText);
  const debouncedSearch = useDebouncedValue(normalizedSearchText, normalizedSearchText ? SEARCH_DEBOUNCE_MS : 0);
  const hasInvalidPriceRange = hasInvalidAdvancedPriceRange(advancedFilters);

  const context = useMemo(() => ({ role, userId }), [role, userId]);
  const filters = useMemo<ProductListFilters>(() => ({
    search: debouncedSearch,
    categoryId,
    ...buildAdvancedProductFilters(advancedFilters),
  }), [advancedFilters, categoryId, debouncedSearch]);
  const categories = useProductCategories(session.apiClient, context);
  const productsQuery = useProducts({ apiClient: session.apiClient, context, filters });
  const cart = useCart({ apiClient: session.apiClient, context });
  const addCartItem = useAddCartItem({ apiClient: session.apiClient, context });
  const updateCartItem = useUpdateCartItem({ apiClient: session.apiClient, context });
  const removeCartItem = useRemoveCartItem({ apiClient: session.apiClient, context });
  const products = useFlattenedProducts(productsQuery.data?.pages);
  const isSearchDebouncing = normalizedSearchText !== debouncedSearch;
  const filteredProducts = useMemo(
    () => products.filter((product) => productMatchesVisibleFilters(product, debouncedSearch, categoryId, advancedFilters, role)),
    [advancedFilters, categoryId, debouncedSearch, products, role],
  );
  const visibleProducts = isSearchDebouncing ? [] : filteredProducts;
  const cartItemsByProductId = useMemo(() => buildCartItemByProductId(cart.data?.items), [cart.data?.items]);
  const latestMeta = productsQuery.data?.pages.at(-1)?.meta;
  const hasActiveFilters = Boolean(normalizedSearchText || categoryId || activeAdvancedFilterCount(advancedFilters));
  const isInitialLoading = productsQuery.isLoading && visibleProducts.length === 0 && !isSearchDebouncing;
  const isInitialError = productsQuery.isError && visibleProducts.length === 0;
  const isNoResults = !isSearchDebouncing && !productsQuery.isLoading && visibleProducts.length === 0;
  const cardWidth = Math.floor((Math.min(windowWidth, theme.layout.maxContentWidth) - SCREEN_HORIZONTAL_PADDING * 2 - GRID_GAP) / 2);
  const cartMutationError = addCartItem.error ?? updateCartItem.error ?? removeCartItem.error;

  useEffect(() => {
    if (focusSearchToken !== undefined) {
      searchInputRef.current?.focus();
    }
  }, [focusSearchToken]);

  const clearAllFilters = useCallback(() => {
    setSearchText("");
    setCategoryId(null);
    setAdvancedFilters({ minPriceText: "", maxPriceText: "", inStockOnly: false, lowStockOnly: false });
  }, []);

  const onRefresh = async () => {
    if (refreshing || productsQuery.isRefetching || categories.isRefetching || cart.isRefetching) return;
    setRefreshing(true);
    try {
      await Promise.all([productsQuery.refetch(), categories.refetch(), cart.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const lockCartMutation = (productId: string): boolean => {
    if (pendingCartProductIdsRef.current.has(productId)) return false;
    pendingCartProductIdsRef.current.add(productId);
    setPendingCartProductIds(new Set(pendingCartProductIdsRef.current));
    return true;
  };

  const releaseCartMutation = useCallback((productId: string) => {
    pendingCartProductIdsRef.current.delete(productId);
    setPendingCartProductIds(new Set(pendingCartProductIdsRef.current));
  }, []);

  const refetchStockSources = useCallback(() => {
    void productsQuery.refetch();
    void cart.refetch();
  }, [cart, productsQuery]);

  const addProductToCart = useCallback((productId: string) => {
    if (!lockCartMutation(productId)) return;
    addCartItem.mutate(
      { productId, quantity: 1 },
      { onError: refetchStockSources, onSettled: () => releaseCartMutation(productId) },
    );
  }, [addCartItem, refetchStockSources, releaseCartMutation]);

  const increaseProductCartQuantity = useCallback((productId: string, currentQuantity: number) => {
    const product = visibleProducts.find((item) => productStableId(item) === productId);
    if (!product || currentQuantity >= product.availableQuantity) return;
    if (!lockCartMutation(productId)) return;
    updateCartItem.mutate(
      { productId, quantity: currentQuantity + 1 },
      { onError: refetchStockSources, onSettled: () => releaseCartMutation(productId) },
    );
  }, [refetchStockSources, releaseCartMutation, updateCartItem, visibleProducts]);

  const decreaseProductCartQuantity = useCallback((productId: string, currentQuantity: number) => {
    if (!lockCartMutation(productId)) return;
    if (currentQuantity <= 1) {
      removeCartItem.mutate(productId, { onError: refetchStockSources, onSettled: () => releaseCartMutation(productId) });
      return;
    }
    updateCartItem.mutate(
      { productId, quantity: currentQuantity - 1 },
      { onError: refetchStockSources, onSettled: () => releaseCartMutation(productId) },
    );
  }, [refetchStockSources, releaseCartMutation, removeCartItem, updateCartItem]);

  const productListExtraData = useMemo(
    () => ({
      cartItems: cart.data?.items,
      pendingCartProductIds,
      role,
      selectedCustomerId,
      width: cardWidth,
    }),
    [cardWidth, cart.data?.items, pendingCartProductIds, role, selectedCustomerId],
  );

  const renderProduct = useCallback(({ item }: { item: ProductListItem }) => {
    const productId = productStableId(item);
    const cartItem = cartItemsByProductId.get(productId);
    const isPending = pendingCartProductIds.has(productId);
    return (
      <View style={{ marginBottom: GRID_GAP, width: cardWidth }}>
        <ProductCard
          product={item}
          role={role}
          selectedCustomerId={selectedCustomerId}
          width={cardWidth}
          onPress={onOpenProduct}
          onAddToCart={addProductToCart}
          onDecreaseCartQuantity={decreaseProductCartQuantity}
          onIncreaseCartQuantity={increaseProductCartQuantity}
          addDisabled={isPending}
          adding={isPending && !cartItem}
          cartQuantity={cartItem?.quantity ?? 0}
          quantityPending={isPending && Boolean(cartItem)}
        />
      </View>
    );
  }, [
    addProductToCart,
    cardWidth,
    cartItemsByProductId,
    decreaseProductCartQuantity,
    increaseProductCartQuantity,
    onOpenProduct,
    pendingCartProductIds,
    role,
    selectedCustomerId,
  ]);
  const header = (
    <View style={{ gap: theme.spacing.md, marginBottom: theme.spacing.xs }}>
      {connectivity.isOffline ? (
        <AppCard style={{ backgroundColor: theme.colors.warningBg, borderRadius: theme.radius.sm }}>
          <AppText variant="bodyStrong" color={theme.colors.warning}>Offline. Showing saved Products data if available.</AppText>
        </AppCard>
      ) : null}
      {productsQuery.isError && visibleProducts.length > 0 ? (
        <AppCard style={{ backgroundColor: theme.colors.warningBg, borderRadius: theme.radius.sm }} testID="products-refetch-warning">
          <AppText variant="small" color={theme.colors.warning}>Products refresh failed. Showing saved results.</AppText>
        </AppCard>
      ) : null}
      {cartMutationError ? (
        <AppCard style={{ backgroundColor: theme.colors.dangerBg, borderRadius: theme.radius.sm }} testID="product-add-cart-error">
          <AppText variant="bodyStrong" color={theme.colors.danger}>{errorMessage(cartMutationError)}</AppText>
        </AppCard>
      ) : null}
      {role === "salesperson" ? (
        <AppCard style={{ backgroundColor: theme.colors.infoBg, borderRadius: theme.radius.sm }}>
          <AppText variant="bodyStrong" color={theme.colors.info}>
            {selectedCustomerId ? "Selected-customer pricing is not available from the current backend contract. Catalog prices are shown." : "Catalog prices are shown until customer-specific pricing is supported."}
          </AppText>
        </AppCard>
      ) : null}
      <ProductListHeader
        role={role}
        onOpenNotifications={onOpenNotifications}
        searchText={searchText}
        setSearchText={setSearchText}
        searchInputRef={searchInputRef}
        categories={categories.data ?? []}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        advancedFilters={advancedFilters}
        setAdvancedFilters={setAdvancedFilters}
        clearAllFilters={clearAllFilters}
        hasActiveFilters={hasActiveFilters}
        total={visibleProducts.length}
        isSearching={isSearchDebouncing}
        hasInvalidPriceRange={hasInvalidPriceRange}
      />
      {categories.isError ? (
        <AppCard style={{ borderRadius: theme.radius.sm }}>
          <AppText variant="small" color={theme.colors.warning}>Categories unavailable. Product search still works.</AppText>
        </AppCard>
      ) : null}
    </View>
  );

  if (isInitialLoading) {
    return (
      <AppScreen contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: SCREEN_HORIZONTAL_PADDING, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md }} testID={`${role}-products-screen-loading`}>
        {header}
        <AppLoader label="Loading products" />
      </AppScreen>
    );
  }

  if (isInitialError) {
    return (
      <AppScreen contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: SCREEN_HORIZONTAL_PADDING, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md }} testID={`${role}-products-screen-error`}>
        {header}
        <AppErrorState title="Products unavailable" message={errorMessage(productsQuery.error)} onRetry={() => void productsQuery.refetch()} />
      </AppScreen>
    );
  }

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID={`${role}-products-screen`}>
      <FlatList
        testID="products-list"
        accessibilityLabel="Product catalog"
        contentInsetAdjustmentBehavior="automatic"
        data={visibleProducts}
        keyExtractor={(item) => item._id}
        numColumns={2}
        columnWrapperStyle={{ gap: GRID_GAP }}
        contentContainerStyle={{
          gap: GRID_GAP,
          paddingBottom: theme.spacing.md,
          paddingHorizontal: SCREEN_HORIZONTAL_PADDING,
          paddingTop: theme.spacing.sm,
        }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={
          isSearchDebouncing ? (
            <AppLoader label="Searching products" />
          ) : isNoResults ? (
            <AppEmptyState
              title={hasActiveFilters ? "No matching products" : "No products yet"}
              message={hasActiveFilters ? "Clear search or filters and try again." : "Products will appear when the catalog is available."}
              actionLabel={hasActiveFilters ? "Clear all" : undefined}
              onAction={hasActiveFilters ? clearAllFilters : undefined}
            />
          ) : null
        }
        renderItem={renderProduct}
        refreshControl={<RefreshControl refreshing={refreshing || productsQuery.isRefetching || cart.isRefetching} onRefresh={() => void onRefresh()} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (!isSearchDebouncing && productsQuery.hasNextPage && !productsQuery.isFetchingNextPage) {
            void productsQuery.fetchNextPage();
          }
        }}
        ListFooterComponent={
          <View style={{ paddingVertical: theme.spacing.sm }}>
            {productsQuery.isFetchingNextPage ? <AppLoader label="Loading more products" /> : null}
            {productsQuery.isFetchNextPageError ? (
              <AppErrorState
                title="More products unavailable"
                message={errorMessage(productsQuery.error)}
                retryLabel="Retry loading more"
                onRetry={() => void productsQuery.fetchNextPage()}
              />
            ) : null}
            {!productsQuery.hasNextPage && visibleProducts.length > 0 ? (
              <AppText variant="small" align="center" color={theme.colors.textTertiary}>
                End of results{latestMeta ? ` (${latestMeta.page} of ${latestMeta.totalPages})` : ""}
              </AppText>
            ) : null}
          </View>
        }
        extraData={productListExtraData}
      />
    </AppScreen>
  );
}
