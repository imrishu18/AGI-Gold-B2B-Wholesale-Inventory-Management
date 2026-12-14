import { theme } from "@/shared/theme";

export type OrderStatusPresentation = {
  label: string;
  textColor: string;
  backgroundColor: string;
};

const humanizeStatus = (value: string): string =>
  value
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ") || "Unknown";

export function orderStatusPresentation(status: string): OrderStatusPresentation {
  switch (status) {
    case "pending":
      return { label: "Pending", textColor: theme.colors.danger, backgroundColor: theme.colors.dangerBg };
    case "confirmed":
      return { label: "Confirmed", textColor: theme.colors.success, backgroundColor: theme.colors.successBg };
    case "shipped":
      return { label: "Shipped", textColor: theme.colors.info, backgroundColor: theme.colors.infoBg };
    case "delivered":
      return { label: "Delivered", textColor: theme.colors.success, backgroundColor: theme.colors.successBg };
    case "cancelled":
      return { label: "Cancelled", textColor: theme.colors.textSecondary, backgroundColor: theme.colors.surfaceMuted };
    default:
      return { label: humanizeStatus(status), textColor: theme.colors.textSecondary, backgroundColor: theme.colors.surfaceMuted };
  }
}

export { humanizeStatus as formatOrderStatusLabel };