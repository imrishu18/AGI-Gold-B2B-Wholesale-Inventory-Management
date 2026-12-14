import { act, cleanup, fireEvent, userEvent, waitFor } from "@testing-library/react-native";

import { renderWithProviders } from "@/test/helpers/render";

import { LogoutConfirmationModal } from "./logout-confirmation-modal";

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

async function renderModal(props: { onCancel?: jest.Mock; onConfirm?: jest.Mock; visible?: boolean } = {}) {
  const onCancel = props.onCancel ?? jest.fn();
  const onConfirm = props.onConfirm ?? jest.fn();
  const view = await renderWithProviders(
    <LogoutConfirmationModal visible={props.visible ?? true} onCancel={onCancel} onConfirm={onConfirm} />,
  );
  return { view, onCancel, onConfirm };
}

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
});

describe("LogoutConfirmationModal", () => {
  it("exposes accessible Cancel and Logout buttons", async () => {
    const { view } = await renderModal();

    expect(view.getByText("Logout")).toBeTruthy();
    expect(view.queryByLabelText("Logout")).toBeTruthy();
    expect(view.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(view.getByRole("button", { name: "Logout" })).toBeTruthy();
  });

  it("cancels without confirming", async () => {
    const user = userEvent.setup();
    const { view, onCancel, onConfirm } = await renderModal();

    await user.press(view.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms successfully once", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    const { view } = await renderModal({ onConfirm });

    await user.press(view.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      const restoredButton = view.getByRole("button", { name: "Logout" });
      expect(restoredButton).toBeEnabled();
      expect(restoredButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false, busy: false }));
    });
  });

  it("prevents duplicate logout confirmations while one is pending", async () => {
    const request = deferred<void>();
    const onConfirm = jest.fn(() => request.promise);
    const { view } = await renderModal({ onConfirm });

    fireEvent.press(view.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    const pendingButton = view.getByRole("button", { name: "Logout" });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, busy: true }));

    fireEvent.press(pendingButton);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await act(async () => {
      request.resolve();
      await request.promise;
    });

    await waitFor(() => {
      const restoredButton = view.getByRole("button", { name: "Logout" });
      expect(restoredButton).toBeEnabled();
      expect(restoredButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false, busy: false }));
    });
  });

  it("clears pending state and allows retry after confirm failure", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(undefined);
    const { view } = await renderModal({ onConfirm });

    await user.press(view.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      const restoredButton = view.getByRole("button", { name: "Logout" });
      expect(restoredButton).toBeEnabled();
      expect(restoredButton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: false, busy: false }));
    });

    await user.press(view.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
  });
});