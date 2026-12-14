import { StatusBar } from "expo-status-bar";

import { SalespersonCustomerProvider } from "@/features/customers";

import { env, EnvValidationResult } from "../../shared/constants/env";
import { RootAppState } from "../navigation/navigation-types";
import { RootNavigator } from "../navigation/root-navigator";
import { AppProviders } from "../providers/app-providers";
import { SessionProvider, useSession } from "../session";

type BootstrapResult = {
  state: RootAppState;
  fatalMessage?: string;
};

export function resolveBootstrapState(environment: EnvValidationResult = env): BootstrapResult {
  if (!environment.ok) {
    return { state: "FATAL_STARTUP_ERROR", fatalMessage: environment.message };
  }

  return { state: "BOOTSTRAPPING" };
}

function getSessionMessage(state: ReturnType<typeof useSession>["state"]): string | undefined {
  return "message" in state ? state.message : undefined;
}

function SessionRootNavigator() {
  const session = useSession();

  return <RootNavigator appState={session.state.status} fatalMessage={getSessionMessage(session.state)} onClearSession={() => session.logout()} />;
}

export function AppBootstrap() {
  const bootstrap = resolveBootstrapState();

  return (
    <AppProviders>
      {env.ok ? (
        <SessionProvider appEnv={env.value}>
          <SalespersonCustomerProvider>
            <SessionRootNavigator />
          </SalespersonCustomerProvider>
        </SessionProvider>
      ) : (
        <RootNavigator appState={bootstrap.state} fatalMessage={bootstrap.fatalMessage} />
      )}
      <StatusBar style="dark" />
    </AppProviders>
  );
}