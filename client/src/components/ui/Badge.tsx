import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  color?: string;
  variant?: "solid" | "outline";
}

export function Badge({
  children,
  color = "#9ca3af",
  variant = "solid",
}: BadgeProps) {
  if (variant === "outline") {
    return (
      <span
        className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium"
        style={{ borderColor: color, color }}
      >
        {children}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
      style={{ backgroundColor: color }}
    >
      {children}
    </span>
  );
}

export function TypeBadge({ type }: { type: "credit" | "debit" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        type === "credit"
          ? "bg-green-100 text-green-700"
          : "bg-red-100 text-red-700"
      }`}
    >
      {type === "credit" ? "Credit" : "Debit"}
    </span>
  );
}
