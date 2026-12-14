import { Component, ErrorInfo, PropsWithChildren, ReactNode } from "react";

import { AppErrorState, AppScreen } from "../../shared/components";

type State = {
  hasError: boolean;
};

export class AppErrorBoundary extends Component<PropsWithChildren, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    if (__DEV__) {
      console.error("AppErrorBoundary", error.message, errorInfo.componentStack);
    }
  }

  private retry = (): void => {
    this.setState({ hasError: false });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <AppScreen showOfflineBanner={false} testID="error-boundary-fallback">
          <AppErrorState
            title="AGI GOLD could not continue"
            message="Please try again. If the problem continues, close and reopen the app."
            retryLabel="Reload screen"
            onRetry={this.retry}
          />
        </AppScreen>
      );
    }

    return this.props.children;
  }
}
