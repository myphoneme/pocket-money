import { useTransactions } from "../../hooks/useTransactions";
import { formatCurrency, formatDate } from "../../utils/format";
import { getCategoryColor } from "../../utils/categories";
import { Card, CardHeader, CardTitle } from "../ui/Card";
import { Badge, TypeBadge } from "../ui/Badge";
import { Spinner } from "../ui/Spinner";
import { EmptyState } from "../ui/EmptyState";

export function RecentTransactions() {
  const { data, isLoading } = useTransactions({
    page: 1,
    per_page: 10,
  });

  return (
    <Card padding={false}>
      <CardHeader className="px-6 pt-6">
        <CardTitle>Recent Transactions</CardTitle>
      </CardHeader>
      {isLoading ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : !data?.transactions.length ? (
        <EmptyState
          icon="💳"
          title="No transactions yet"
          description="Set up your email and sync to see transactions here."
        />
      ) : (
        <div className="divide-y divide-gray-100 px-6 pb-4">
          {data.transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-gray-900">
                    {tx.merchant || "Unknown"}
                  </p>
                  <Badge color={getCategoryColor(tx.category)}>
                    {tx.category}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500">
                  {formatDate(tx.date_time)}
                  {tx.bank_name && ` · ${tx.bank_name}`}
                </p>
              </div>
              <div className="ml-4 text-right">
                <p
                  className={`text-sm font-semibold ${
                    tx.type === "credit" ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {tx.type === "credit" ? "+" : "-"}
                  {formatCurrency(tx.amount)}
                </p>
                <TypeBadge type={tx.type as "credit" | "debit"} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
