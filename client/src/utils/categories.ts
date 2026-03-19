export const CATEGORIES = [
  "Food",
  "Shopping",
  "Transfer",
  "Utilities",
  "Entertainment",
  "Travel",
  "Healthcare",
  "Education",
  "Salary",
  "Investment",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_COLORS: Record<string, string> = {
  Food: "#ef4444",
  Shopping: "#f97316",
  Transfer: "#eab308",
  Utilities: "#22c55e",
  Entertainment: "#3b82f6",
  Travel: "#8b5cf6",
  Healthcare: "#ec4899",
  Education: "#06b6d4",
  Salary: "#10b981",
  Investment: "#6366f1",
  Other: "#9ca3af",
};

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS.Other;
}
