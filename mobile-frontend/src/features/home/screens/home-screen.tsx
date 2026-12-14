import { useMemo, useState } from "react";
import { FlatList, Image, NativeScrollEvent, NativeSyntheticEvent, Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession } from "@/app/session";
import type { SessionContextValue } from "@/app/session";
import type { NormalizedError } from "@/shared/api";
import { AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { HomeBanner, HomeCategory, HomeProduct } from "../api/home-api";
import { useUnreadNotificationCount } from "@/features/notifications";

import { useHomeData } from "../hooks/use-home-data";

type ProductTabParams = { categoryId?: string; focusSearchToken?: number } | undefined;

type HomeScreenProps = {
  onOpenNotifications?: () => void;
  onOpenProducts?: (params?: ProductTabParams) => void;
  onOpenOrders?: () => void;
};

type SectionState<T> = {
  data?: T;
  isError: boolean;
  error: unknown;
  isLoading: boolean;
};

const homeIdentityFallback = {
  customer: "Customer",
  salesperson: "Salesperson",
} as const;

const CATEGORIES_PER_PAGE = 9;
const CATEGORY_COLUMNS = 3;
const HOME_BOTTOM_PADDING = 16;

const isNormalizedError = (error: unknown): error is NormalizedError =>
  typeof error === "object" && error !== null && "kind" in error && "message" in error;

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "We could not load this section. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "external_service") return "Service temporarily unavailable. We will retry briefly; pull to refresh or try again shortly.";
  if (error.kind === "server") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

function displayName(name: string | null | undefined, fallback: "customer" | "salesperson") {
  const trimmed = name?.trim();
  return trimmed ? trimmed : homeIdentityFallback[fallback];
}

function imageUrl(image?: { url?: string }) {
  const url = image?.url?.trim();
  return url ? url : null;
}

function productImageUrl(product: HomeProduct) {
  return imageUrl(product.images[0]);
}

function categoryName(product: HomeProduct) {
  const category = product.categoryId;
  if (typeof category === "object" && category !== null && "name" in category) {
    return category.name ?? "AGI GOLD";
  }
  return "AGI GOLD";
}

function formatMoney(value: number | undefined) {
  return typeof value === "number" ? `INR ${value.toFixed(2)}` : "Price on request";
}

function productPrice(product: HomeProduct, role: "customer" | "salesperson") {
  if (role === "customer") return product.effectivePrice;
  return product.priceA ?? product.basePrice;
}

export function chunkCategories(categories: HomeCategory[], pageSize = CATEGORIES_PER_PAGE) {
  const pages: HomeCategory[][] = [];
  for (let index = 0; index < categories.length; index += pageSize) {
    pages.push(categories.slice(index, index + pageSize));
  }
  return pages;
}

function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const theme = useTheme();

  return (
    <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}>
      <AppText variant="h2">{title}</AppText>
      {actionLabel && onAction ? (
        <Pressable accessibilityLabel={actionLabel} accessibilityRole="button" onPress={onAction} style={{ minHeight: theme.touchTargets.minimum, justifyContent: "center" }}>
          <AppText variant="button" color={theme.colors.primaryDark}>{actionLabel}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function InlineFailure({ title, error }: { title: string; error: unknown }) {
  const theme = useTheme();

  return (
    <AppCard style={{ gap: theme.spacing.xs, paddingVertical: theme.spacing.md }} testID={`${title.toLowerCase().replace(/\s/g, "-")}-failure`}>
      <AppText variant="bodyStrong">{title}</AppText>
      <AppText variant="small" color={theme.colors.textSecondary}>{errorMessage(error)}</AppText>
    </AppCard>
  );
}

function HorizontalLoading({ label }: { label: string }) {
  return <AppLoader label={label} />;
}

function formatBadgeCount(value: number | undefined) {
  if (typeof value !== "number") return undefined;
  return value > 99 ? "99+" : String(value);
}

function BellIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <View style={{ height: size, width: size, alignItems: "center" }}>
      <View style={{ borderColor: color, borderWidth: 2, borderTopLeftRadius: size, borderTopRightRadius: size, height: size * 0.62, width: size * 0.56, marginTop: 2 }} />
      <View style={{ backgroundColor: color, borderRadius: 2, height: 2, width: size * 0.72 }} />
      <View style={{ backgroundColor: color, borderRadius: 3, height: 4, marginTop: 1, width: 6 }} />
    </View>
  );
}

function SearchIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <View style={{ height: size, width: size }}>
      <View style={{ borderColor: color, borderRadius: size, borderWidth: 2, height: size * 0.68, width: size * 0.68 }} />
      <View style={{ backgroundColor: color, borderRadius: 2, height: 2, position: "absolute", right: 1, top: size * 0.68, transform: [{ rotate: "45deg" }], width: size * 0.35 }} />
    </View>
  );
}

function ImageFallback({ label = "Image unavailable" }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: "center", backgroundColor: theme.colors.surfaceMuted, flex: 1, justifyContent: "center", padding: theme.spacing.sm }}>
      <AppText variant="caption" align="center" color={theme.colors.textTertiary}>{label}</AppText>
    </View>
  );
}

function HomeHeader({ role, name, unreadCount, onOpenNotifications }: { role: "customer" | "salesperson"; name: string; unreadCount?: number; onOpenNotifications?: () => void }) {
  const theme = useTheme();
  const badgeLabel = role === "customer" ? "Customer" : "Salesperson Mode";
  const badgeColor = role === "customer" ? theme.colors.primaryDark : theme.colors.accent;
  const badgeBg = role === "customer" ? theme.colors.primaryLight : theme.colors.accentLight;

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }} testID={`${role}-home-header`}>
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <AppText variant="small" color={theme.colors.textSecondary}>{role === "customer" ? "Good day" : "Welcome back"}</AppText>
        <AppText variant="h2" numberOfLines={1}>{name}</AppText>
        <View style={{ alignSelf: "flex-start", backgroundColor: badgeBg, borderRadius: theme.radius.full, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
          <AppText variant="caption" color={badgeColor}>{badgeLabel}</AppText>
        </View>
      </View>
      {role === "customer" && onOpenNotifications ? (
        <Pressable
          accessibilityLabel={typeof unreadCount === "number" && unreadCount > 0 ? `Open notifications, ${formatBadgeCount(unreadCount)} unread` : "Open notifications"}
          accessibilityRole="button"
          onPress={onOpenNotifications}
          style={{ alignItems: "center", backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.full, borderWidth: theme.borders.hairline, justifyContent: "center", minHeight: theme.touchTargets.minimum, minWidth: theme.touchTargets.minimum }}
        >
          <BellIcon color={theme.colors.textPrimary} />
          {typeof unreadCount === "number" && unreadCount > 0 ? (
            <View style={{ backgroundColor: theme.colors.danger, borderRadius: theme.radius.full, minWidth: 18, paddingHorizontal: theme.spacing.xs, position: "absolute", right: -2, top: -2 }}>
              <AppText accessibilityLabel={`Unread notifications ${formatBadgeCount(unreadCount)}`} variant="caption" align="center" color={theme.colors.textInverse}>{formatBadgeCount(unreadCount)}</AppText>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

function SearchShortcut({ onOpenProducts }: { onOpenProducts?: (params?: ProductTabParams) => void }) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityLabel="Search products"
      accessibilityRole="button"
      onPress={() => onOpenProducts?.({ focusSearchToken: Date.now() })}
      style={({ pressed }) => ({
        alignItems: "center",
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderStrong,
        borderRadius: theme.radius.lg,
        borderWidth: theme.borders.hairline,
        flexDirection: "row",
        gap: theme.spacing.sm,
        minHeight: theme.layout.inputHeight,
        opacity: pressed ? 0.8 : 1,
        paddingHorizontal: theme.spacing.md,
      })}
    >
      <SearchIcon color={theme.colors.textTertiary} />
      <AppText variant="body" color={theme.colors.textTertiary}>Search products...</AppText>
    </Pressable>
  );
}

function PaginationDots({ count, activeIndex, testID }: { count: number; activeIndex: number; testID: string }) {
  const theme = useTheme();
  if (count <= 1) return null;
  return (
    <View testID={testID} style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.xs, justifyContent: "center" }}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={{ backgroundColor: index === activeIndex ? theme.colors.primary : theme.colors.borderStrong, borderRadius: theme.radius.full, height: 7, width: index === activeIndex ? 18 : 7 }} />
      ))}
    </View>
  );
}

function BannerSection({ state, pageWidth }: { state: SectionState<HomeBanner[]>; pageWidth: number }) {
  const theme = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);

  if (state.isLoading) return <HorizontalLoading label="Loading offers" />;
  if (state.isError) return <InlineFailure title="Offers unavailable" error={state.error} />;

  const banners = state.data ?? [];
  if (banners.length === 0) {
    return (
      <AppCard testID="banners-empty" style={{ paddingVertical: theme.spacing.md }}>
        <AppText variant="bodyStrong">New offers will appear here</AppText>
      </AppCard>
    );
  }

  const onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    setActiveIndex(Math.max(0, Math.min(nextIndex, banners.length - 1)));
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FlatList
        data={banners}
        horizontal
        keyExtractor={(item) => item._id}
        onMomentumScrollEnd={onMomentumScrollEnd}
        pagingEnabled
        renderItem={({ item }) => {
          const url = imageUrl(item.image);
          return (
            <View style={{ width: pageWidth }}>
              <AppCard padded={false} style={{ aspectRatio: 2.18, borderRadius: theme.radius.lg, overflow: "hidden" }} testID="home-banner-card">
                {url ? <Image source={{ uri: url }} style={{ height: "100%", width: "100%" }} resizeMode="cover" /> : <ImageFallback />}
              </AppCard>
            </View>
          );
        }}
        showsHorizontalScrollIndicator={false}
        snapToInterval={pageWidth}
        snapToAlignment="start"
        decelerationRate="fast"
        bounces={false}
        getItemLayout={(_, index) => ({ length: pageWidth, offset: pageWidth * index, index })}
      />
      <PaginationDots count={banners.length} activeIndex={activeIndex} testID="banner-pagination-dots" />
    </View>
  );
}

function CategoryTile({ category, tileWidth, onOpenProducts }: { category: HomeCategory; tileWidth: number; onOpenProducts?: (params?: ProductTabParams) => void }) {
  const theme = useTheme();
  const url = imageUrl(category.image);

  return (
    <Pressable accessibilityLabel={`Open ${category.name} products`} accessibilityRole="button" onPress={() => onOpenProducts?.({ categoryId: category._id })} style={{ width: tileWidth }}>
      <View style={{ gap: theme.spacing.xs }}>
        <View style={{ aspectRatio: 1, backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderRadius: theme.radius.md, borderWidth: theme.borders.hairline, overflow: "hidden" }}>
          {url ? <Image source={{ uri: url }} style={{ height: "100%", width: "100%" }} resizeMode="cover" /> : <ImageFallback label="No image" />}
        </View>
        <AppText variant="caption" numberOfLines={2}>{category.name}</AppText>
      </View>
    </Pressable>
  );
}

function CategorySection({ state, pageWidth, onOpenProducts }: { state: SectionState<HomeCategory[]>; pageWidth: number; onOpenProducts?: (params?: ProductTabParams) => void }) {
  const theme = useTheme();
  const [activeIndex, setActiveIndex] = useState(0);
  const tileGap = theme.layout.gridGap;
  const tileWidth = (pageWidth - tileGap * (CATEGORY_COLUMNS - 1)) / CATEGORY_COLUMNS;

  if (state.isLoading) return <HorizontalLoading label="Loading categories" />;
  if (state.isError) return <InlineFailure title="Categories unavailable" error={state.error} />;

  const pages = chunkCategories(state.data ?? []);
  if (pages.length === 0) {
    return <AppEmptyState title="No categories yet" message="Categories will appear when available." />;
  }

  const onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    setActiveIndex(Math.max(0, Math.min(nextIndex, pages.length - 1)));
  };

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FlatList
        data={pages}
        horizontal
        keyExtractor={(_, index) => `category-page-${index}`}
        onMomentumScrollEnd={onMomentumScrollEnd}
        pagingEnabled
        renderItem={({ item }) => (
          <View style={{ width: pageWidth, flexDirection: "row", flexWrap: "wrap", gap: tileGap }} testID="category-page">
            {item.map((category) => <CategoryTile key={category._id} category={category} tileWidth={tileWidth} onOpenProducts={onOpenProducts} />)}
          </View>
        )}
        showsHorizontalScrollIndicator={false}
        snapToInterval={pageWidth}
        snapToAlignment="start"
        decelerationRate="fast"
        bounces={false}
        getItemLayout={(_, index) => ({ length: pageWidth, offset: pageWidth * index, index })}
      />
      <PaginationDots count={pages.length} activeIndex={activeIndex} testID="category-pagination-dots" />
    </View>
  );
}

function ProductSection({ state, role, onOpenProducts }: { state: SectionState<HomeProduct[]>; role: "customer" | "salesperson"; onOpenProducts?: (params?: ProductTabParams) => void }) {
  const theme = useTheme();

  if (state.isLoading) return <HorizontalLoading label="Loading products" />;
  if (state.isError) return <InlineFailure title="Products unavailable" error={state.error} />;

  const products = state.data ?? [];
  if (products.length === 0) {
    return <AppEmptyState title="No products yet" message="Products will appear when the catalog is available." />;
  }

  return (
    <View style={{ gap: theme.spacing.md }} testID="home-products-list">
      {products.slice(0, 4).map((product) => {
        const url = productImageUrl(product);
        const priceLabel = role === "customer" ? "Your Price" : "Catalog Price";
        return (
          <Pressable accessibilityLabel={`Open ${product.name}`} accessibilityRole="button" key={product._id} onPress={() => onOpenProducts?.()}>
            <AppCard style={{ flexDirection: "row", gap: theme.spacing.md }}>
              <View style={{ backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.md, height: 76, overflow: "hidden", width: 76 }}>
                {url ? <Image source={{ uri: url }} style={{ height: "100%", width: "100%" }} resizeMode="cover" /> : <ImageFallback label="No image" />}
              </View>
              <View style={{ flex: 1, gap: theme.spacing.xs }}>
                <AppText variant="bodyStrong" numberOfLines={2}>{product.name}</AppText>
                <AppText variant="caption" color={theme.colors.textSecondary}>{categoryName(product)}</AppText>
                <AppText variant="caption" color={theme.colors.textSecondary}>{priceLabel}</AppText>
                <AppText variant="bodyStrong">{formatMoney(productPrice(product, role))}</AppText>
                {role === "salesperson" ? (
                  <AppText variant="caption" color={theme.colors.textSecondary}>Customer-specific preview pricing is not available from the current backend contract.</AppText>
                ) : null}
              </View>
            </AppCard>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HomeScreen({ onOpenNotifications, onOpenProducts }: HomeScreenProps) {
  const { isOffline } = useConnectivity();
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen>
        <AppErrorState title="Sign in required" message="Please sign in to view Home." />
      </AppScreen>
    );
  }

  return (
    <AuthenticatedHomeContent
      session={session as AuthenticatedSessionContext}
      isOffline={isOffline}
      onOpenNotifications={onOpenNotifications}
      onOpenProducts={onOpenProducts}
    />
  );
}

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
};

function AuthenticatedHomeContent({ session, isOffline, onOpenNotifications, onOpenProducts }: HomeScreenProps & { session: AuthenticatedSessionContext; isOffline: boolean }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [refreshing, setRefreshing] = useState(false);
  const role = session.state.user.role;
  const userId = session.state.user.id;
  const home = useHomeData({ apiClient: session.apiClient, role, userId, includeProfile: false });
  const unreadCount = useUnreadNotificationCount({ apiClient: session.apiClient, context: { customerId: userId }, enabled: role === "customer" });
  const profileName = displayName(session.state.user.name, role);
  const pageWidth = useMemo(() => Math.max(0, width - theme.layout.screenPaddingHorizontal * 2), [theme.layout.screenPaddingHorizontal, width]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([home.refresh(), role === "customer" ? unreadCount.refetch() : Promise.resolve()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID={`${role}-home-screen`}>
      <ScrollView
        testID="home-scroll"
        contentContainerStyle={{
          gap: theme.spacing.lg,
          paddingBottom: HOME_BOTTOM_PADDING,
          paddingHorizontal: theme.layout.screenPaddingHorizontal,
          paddingTop: theme.spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing || home.isRefreshing} onRefresh={() => void onRefresh()} />}
        showsVerticalScrollIndicator={false}
      >
        {isOffline ? (
          <AppCard style={{ backgroundColor: theme.colors.warningBg }}>
            <AppText variant="bodyStrong" color={theme.colors.warning}>Offline. Showing saved Home data if available.</AppText>
          </AppCard>
        ) : null}

        <HomeHeader
          role={role}
          name={profileName}
          unreadCount={role === "customer" ? unreadCount.data : undefined}
          onOpenNotifications={role === "customer" ? onOpenNotifications : undefined}
        />

        <SearchShortcut onOpenProducts={onOpenProducts} />

        <BannerSection state={home.banners} pageWidth={pageWidth} />

        <View style={{ gap: theme.spacing.md }}>
          <SectionHeader title="Categories" />
          <CategorySection state={home.categories} pageWidth={pageWidth} onOpenProducts={onOpenProducts} />
        </View>

        <View style={{ gap: theme.spacing.md }}>
          <SectionHeader title={role === "customer" ? "Featured products" : "Products"} actionLabel="View products" onAction={() => onOpenProducts?.()} />
          <ProductSection state={home.products} role={role} onOpenProducts={onOpenProducts} />
        </View>
      </ScrollView>
    </AppScreen>
  );
}
