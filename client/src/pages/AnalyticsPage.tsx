import { useAnalytics } from "../hooks/useAnalytics";
import { PageSpinner } from "../components/ui/Spinner";
import { SpendingByCategory } from "../components/analytics/SpendingByCategory";
import { MonthlyTrends } from "../components/analytics/MonthlyTrends";
import { IncomeVsExpense } from "../components/analytics/IncomeVsExpense";
import { AccountBreakdown } from "../components/analytics/AccountBreakdown";

export function AnalyticsPage() {
  const { data, isLoading } = useAnalytics();

  if (isLoading) return <PageSpinner />;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <SpendingByCategory data={data?.categories || []} />
        <IncomeVsExpense />
      </div>
      <MonthlyTrends data={data?.monthly_trends || []} />
      <div className="grid gap-6 lg:grid-cols-2">
        <AccountBreakdown />
        <div>
          {data?.top_merchants && data.top_merchants.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-gray-900">
                Top Merchants
              </h3>
              <div className="space-y-3">
                {data.top_merchants.map((m, i) => (
                  <div
                    key={m.merchant}
                    className="flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 text-xs font-medium text-orange-600">
                        {i + 1}
                      </span>
                      <span className="text-sm text-gray-900">
                        {m.merchant}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-900">
                        {new Intl.NumberFormat("en-IN", {
                          style: "currency",
                          currency: "INR",
                          minimumFractionDigits: 0,
                        }).format(m.total)}
                      </p>
                      <p className="text-xs text-gray-500">
                        {m.count} transactions
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
