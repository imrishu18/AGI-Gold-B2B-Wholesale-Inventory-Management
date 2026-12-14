import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator, type BottomTabBarButtonProps } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { useMemo, useState, type ComponentProps } from "react";
import { Pressable } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { CustomerLoginScreen, CustomerSignupScreen, ForgotPasswordScreen, OtpVerificationScreen, ResetPasswordScreen, RoleSelectionScreen, SalespersonLoginScreen, SalespersonSignupScreen, SalespersonStatusScreen } from "@/features/auth/screens";
import { useSession } from "@/app/session";
import { CartScreen, useCart } from "@/features/cart";
import { CustomerSelectionScreen, useSalespersonCustomer } from "@/features/customers";
import { HomeScreen } from "@/features/home";
import { NotificationsScreen } from "@/features/notifications";
import { CustomerProfileScreen, EditCustomerProfileScreen, SalespersonProfileScreen } from "@/features/profile";
import { OrderDetailScreen, OrderSuccessScreen, OrdersListScreen } from "@/features/orders";
import { ProductDetailScreen, ProductListScreen } from "@/features/products";

import { AppButton, AppCard, AppErrorState, AppLoader, AppScreen, AppText } from "../../shared/components";
import { useTheme } from "../../shared/theme";
import { AuthStackParamList, MainTabParamList, RootAppState, RootStackParamList, mainTabs } from "./navigation-types";

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainTabs = createBottomTabNavigator<MainTabParamList>();

type RootNavigatorProps = {
  appState: RootAppState;
  fatalMessage?: string;
  onClearSession?: () => void | Promise<void>;
};

type RootStackNavigatorProps = RootNavigatorProps & {
  authInitialRouteName: keyof AuthStackParamList;
  onReturnToSalespersonLogin: () => void | Promise<void>;
};

function FoundationPlaceholder({ title, message }: { title: string; message?: string }) {
  const theme = useTheme();

  return (
    <AppScreen testID={`placeholder-${title.toLowerCase().replace(/\s/g, "-")}`}>
      <AppCard>
        <AppText variant="h1">{title}</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          {message ?? "Temporary typed placeholder for the foundation phase."}
        </AppText>
      </AppCard>
    </AppScreen>
  );
}

function BootstrapScreen() {
  return (
    <AppScreen showOfflineBanner={false}>
      <AppLoader label="Starting AGI GOLD" />
    </AppScreen>
  );
}

function AuthNavigator({ initialRouteName = "RoleSelection" }: { initialRouteName?: keyof AuthStackParamList }) {
  return (
    <AuthStack.Navigator initialRouteName={initialRouteName} screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="RoleSelection" component={RoleSelectionScreen} />
      <AuthStack.Screen name="CustomerLogin" component={CustomerLoginScreen} />
      <AuthStack.Screen name="CustomerSignup" component={CustomerSignupScreen} />
      <AuthStack.Screen name="SalespersonLogin" component={SalespersonLoginScreen} />
      <AuthStack.Screen name="SalespersonSignup" component={SalespersonSignupScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <AuthStack.Screen name="OtpVerification" component={OtpVerificationScreen} />
      <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function SessionExpiredScreen() {
  return (
    <AppScreen showOfflineBanner={false}>
      <AppErrorState title="Session expired" message="Please sign in again to continue." />
    </AppScreen>
  );
}

function FatalStartupScreen({ message }: { message: string }) {
  return (
    <AppScreen showOfflineBanner={false}>
      <AppErrorState title="AGI GOLD cannot start" message={message} />
    </AppScreen>
  );
}

function TabPlaceholder({ title }: { title: keyof MainTabParamList }) {
  return <FoundationPlaceholder title={title} />;
}
type TabIconName = "home" | "products" | "cart" | "orders" | "profile";
type IoniconName = ComponentProps<typeof Ionicons>["name"];

const tabIconNameMap: Record<TabIconName, IoniconName> = {
  home: "home-outline",
  products: "grid-outline",
  cart: "cart-outline",
  orders: "receipt-outline",
  profile: "person-outline",
};

function AppTabIcon({ name, color, size = 24 }: { name: TabIconName; color: string; size?: number }) {
  return <Ionicons testID={`tab-icon-${name}`} name={tabIconNameMap[name]} color={color} size={size} />;
}

const tabIconMap: Record<keyof MainTabParamList, TabIconName> = {
  Home: "home",
  Products: "products",
  Cart: "cart",
  Orders: "orders",
  Profile: "profile",
};
export const TAB_ANDROID_RIPPLE = { borderless: false, color: "#FFEDD5", foreground: true } as const;

type MainTabsNavigatorProps = {
  appState: RootAppState;
  onOpenNotifications: () => void;
  onSelectCustomer: () => void;
};


export function AppTabButton({
  android_ripple: _androidRipple,
  children,
  hoverEffect: _hoverEffect,
  href: _href,
  pressColor: _pressColor,
  pressOpacity: _pressOpacity,
  ref: _ref,
  style,
  ...props
}: BottomTabBarButtonProps) {
  const theme = useTheme();

  return (
    <Pressable
      {...props}
      android_ripple={TAB_ANDROID_RIPPLE}
      style={({ pressed }) => [
        style,
        {
          borderRadius: theme.radius.sm,
          opacity: pressed ? 0.88 : 1,
          overflow: "hidden",
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
function MainTabsNavigator({ appState, onOpenNotifications, onSelectCustomer }: MainTabsNavigatorProps) {
  const theme = useTheme();
  const session = useSession();
  const { selectedCustomer } = useSalespersonCustomer();
  const selectedCustomerId = selectedCustomer?.id ?? null;
  const cartContext = useMemo(() => {
    if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
      return { role: "customer" as const, userId: "" };
    }
    return { role: session.state.user.role, userId: session.state.user.id };
  }, [session.state]);
  const cartBadgeEnabled = isProtectedSession(appState) && (session.state.status === "AUTHENTICATED_CUSTOMER" || session.state.status === "AUTHENTICATED_SALESPERSON_ACTIVE");
  const cartBadge = useCart({
    apiClient: session.apiClient,
    context: cartContext,
    enabled: cartBadgeEnabled,
  }).data?.totalQuantity;
  const cartBadgeValue = cartBadge && cartBadge > 0 ? cartBadge : undefined;

  return (
    <MainTabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textTertiary,
        tabBarActiveBackgroundColor: "transparent",
        tabBarButton: (props) => <AppTabButton {...props} />,
        tabBarInactiveBackgroundColor: "transparent",
        tabBarItemStyle: { backgroundColor: "transparent" },
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          minHeight: theme.componentSizes.bottomTabHeight,
          paddingBottom: theme.spacing.sm,
          paddingTop: theme.spacing.xs,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <MainTabs.Screen
        name="Home"
        options={{
          tabBarAccessibilityLabel: "Home tab",
          tabBarButtonTestID: "tab-button-Home",
          tabBarIcon: ({ color }) => <AppTabIcon name="home" color={color} />,
          title: "Home",
        }}
      >
        {({ navigation }) => (
          <HomeScreen
            onOpenNotifications={onOpenNotifications}
            onOpenOrders={() => navigation.navigate("Orders")}
            onOpenProducts={(params) => navigation.navigate("Products", params)}
          />
        )}
      </MainTabs.Screen>
      {mainTabs.filter((tab) => tab !== "Home").map((tab) => (
        <MainTabs.Screen
          key={tab}
          name={tab}
          options={{
            tabBarAccessibilityLabel: `${tab} tab`,
            tabBarButtonTestID: `tab-button-${tab}`,
            tabBarIcon: ({ color }) => <AppTabIcon name={tabIconMap[tab]} color={color} />,
            tabBarBadge: tab === "Cart" ? cartBadgeValue : undefined,
            title: tab,
          }}
        >
          {({ navigation, route }) =>
            tab === "Products" ? (
              <ProductListScreen key={`${route.params?.categoryId ?? "all"}-${route.params?.focusSearchToken ?? 0}`} selectedCustomerId={selectedCustomerId} initialCategoryId={route.params?.categoryId} focusSearchToken={route.params?.focusSearchToken} onOpenNotifications={isCustomerSession(appState) ? onOpenNotifications : undefined} onOpenProduct={(productId) => navigation.getParent()?.navigate("ProductDetail", { productId })} />
            ) : tab === "Orders" ? (
              <OrdersListScreen onOpenOrder={(orderId) => navigation.getParent()?.navigate("OrderDetail", { orderId })} />
            ) : tab === "Cart" ? (
              <CartScreen
                onOpenProducts={() => navigation.navigate("Products")}
                onOpenProduct={(productId) => navigation.getParent()?.navigate("ProductDetail", { productId })}
                onOrderSuccess={(order) => navigation.getParent()?.navigate("OrderSuccess", { order })}
                onSelectCustomer={onSelectCustomer}
              />
            ) : tab === "Profile" ? (
              isCustomerSession(appState) ? (
                <CustomerProfileScreen onEditProfile={() => navigation.getParent()?.navigate("EditCustomerProfile")} />
              ) : (
                <SalespersonProfileScreen />
              )
            ) : (
              <TabPlaceholder title={tab} />
            )}
        </MainTabs.Screen>
      ))}
    </MainTabs.Navigator>
  );
}

const isCustomerSession = (appState: RootAppState): boolean => appState === "AUTHENTICATED_CUSTOMER";
const isActiveSalespersonSession = (appState: RootAppState): boolean => appState === "AUTHENTICATED_SALESPERSON_ACTIVE";
const isProtectedSession = (appState: RootAppState): boolean =>
  appState === "AUTHENTICATED_CUSTOMER" || appState === "AUTHENTICATED_SALESPERSON_ACTIVE";

function ProductDetailRoute({ route, navigation }: { route: { params?: { productId?: string | null } }; navigation: { goBack: () => void } }) {
  const { selectedCustomer } = useSalespersonCustomer();
  return <ProductDetailScreen productId={route.params?.productId} selectedCustomerId={selectedCustomer?.id ?? null} onBack={() => navigation.goBack()} />;
}

function renderProtectedScreens(appState: RootAppState) {
  return (
    <>
      <RootStack.Screen name="MainTabs">
        {({ navigation }) => (
          <MainTabsNavigator
            appState={appState}
            onOpenNotifications={() => navigation.navigate("Notifications")}
            onSelectCustomer={() => navigation.navigate("CustomerSelection")}
          />
        )}
      </RootStack.Screen>
      <RootStack.Screen name="ProductDetail">
        {(props) => <ProductDetailRoute {...props} />}
      </RootStack.Screen>
      <RootStack.Screen name="OrderDetail">
        {({ route, navigation }) => <OrderDetailScreen orderId={route.params.orderId} onBack={() => navigation.goBack()} />}
      </RootStack.Screen>
      <RootStack.Screen name="OrderSuccess">
        {({ route, navigation }) => <OrderSuccessScreen order={route.params.order} onContinue={() => navigation.navigate("MainTabs")} onViewOrder={(orderId) => navigation.navigate("OrderDetail", { orderId })} />}
      </RootStack.Screen>
      {isCustomerSession(appState) ? (
        <>
          <RootStack.Screen name="Notifications">
            {({ navigation, route }) => (
              <NotificationsScreen
                onBack={() => navigation.goBack()}
                onOpenOrder={(orderId) => navigation.navigate("OrderDetail", { orderId })}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="EditCustomerProfile">
            {({ navigation, route }) => <EditCustomerProfileScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>
        </>
      ) : null}
      {isActiveSalespersonSession(appState) ? (
        <RootStack.Screen name="CustomerSelection" options={{ presentation: "modal" }}>
          {({ navigation, route }) => <CustomerSelectionScreen onBack={() => navigation.goBack()} />}
        </RootStack.Screen>
      ) : null}
      <RootStack.Screen name="LogoutConfirmation" options={{ presentation: "modal" }}>
        {() => <FoundationPlaceholder title="Logout Confirmation" message="Reusable modal placeholder." />}
      </RootStack.Screen>
    </>
  );
}

function RootStackNavigator({ appState, fatalMessage, authInitialRouteName, onReturnToSalespersonLogin }: RootStackNavigatorProps) {
  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      {appState === "BOOTSTRAPPING" ? <RootStack.Screen name="Bootstrap" component={BootstrapScreen} /> : null}
      {appState === "UNAUTHENTICATED" ? (
        <RootStack.Screen name="Auth">
          {() => <AuthNavigator initialRouteName={authInitialRouteName} />}
        </RootStack.Screen>
      ) : null}
      {isProtectedSession(appState) ? renderProtectedScreens(appState) : null}
      {appState === "SALESPERSON_PENDING_INFORMATION" ? (
        <RootStack.Screen name="SalespersonPendingInformation">
          {() => (
            <SalespersonStatusScreen
              kind="pending"
              message={fatalMessage}
              onReturnToLogin={onReturnToSalespersonLogin}
            />
          )}
        </RootStack.Screen>
      ) : null}
      {appState === "SALESPERSON_BLOCKED" ? (
        <RootStack.Screen name="SalespersonBlocked">
          {() => (
            <SalespersonStatusScreen
              kind="blocked"
              message={fatalMessage}
              onReturnToLogin={onReturnToSalespersonLogin}
            />
          )}
        </RootStack.Screen>
      ) : null}
      {appState === "SESSION_EXPIRED" ? <RootStack.Screen name="SessionExpired" component={SessionExpiredScreen} /> : null}
      {appState === "FATAL_STARTUP_ERROR" ? (
        <RootStack.Screen name="FatalStartupError">
          {() => <FatalStartupScreen message={fatalMessage ?? "Startup configuration is invalid."} />}
        </RootStack.Screen>
      ) : null}
    </RootStack.Navigator>
  );
}

export function RootNavigator({ appState, fatalMessage, onClearSession }: RootNavigatorProps) {
  const [authInitialRouteName, setAuthInitialRouteName] = useState<keyof AuthStackParamList>("RoleSelection");
  const returnToSalespersonLogin = async () => {
    setAuthInitialRouteName("SalespersonLogin");
    await onClearSession?.();
  };

  return (
    <NavigationContainer key={appState}>
      <RootStackNavigator
        appState={appState}
        authInitialRouteName={authInitialRouteName}
        fatalMessage={fatalMessage}
        onReturnToSalespersonLogin={returnToSalespersonLogin}
      />
    </NavigationContainer>
  );
}

export function RootNavigatorPlaceholder() {
  const theme = useTheme();

  return (
    <AppScreen showOfflineBanner={false}>
      <AppCard>
        <AppText variant="display">AGI GOLD</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Mobile foundation is ready.
        </AppText>
        <AppButton label="Foundation placeholder" disabled />
      </AppCard>
    </AppScreen>
  );
}
