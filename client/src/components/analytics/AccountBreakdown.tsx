import { useTransactionSummary } from "../../hooks/useTransactions";
import { formatCurrency } from "../../utils/format";
import { Card, CardHeader, CardTitle } from "../ui/Card";
import { Spinner } from "../ui/Spinner";

export function AccountBreakdown() {
  const { data, isLoading } = useTransactionSummary();

  if (isLoading) {
    return (
      <Card>
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      </Card>
    );
  }

  const summaries = data?.summaries || [];

  if (summaries.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Account Breakdown</CardTitle>
        </CardHeader>
        <p className="py-8 text-center text-sm text-gray-500">
          No accounts found
        </p>
      </Card>
    );
  }

  return (
    <Card padding={false}>
      <CardHeader className="px-6 pt-6">
        <CardTitle>Account Breakdown</CardTitle>
      </CardHeader>
      <div className="divide-y divide-gray-100 px-6 pb-4">
        {summaries.map((s, i) => (
          <div key={i} className="flex items-center justify-between py-3">
            <div>
              <p className="text-sm font-medium text-gray-900">
                {s.bank_name || "Unknown Bank"}
              </p>
              <p className="text-xs text-gray-500">
                {s.count} transactions
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-green-600">
                +{formatCurrency(s.total_credit)}
              </p>
              <p className="text-xs text-red-600">
                -{formatCurrency(s.total_debit)}
              </p>
              <p
                className={`text-sm font-semibold ${
                  s.net >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatCurrency(s.net)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
