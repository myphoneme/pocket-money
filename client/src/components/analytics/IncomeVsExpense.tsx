import { useTransactionSummary } from "../../hooks/useTransactions";
import { formatCurrency } from "../../utils/format";
import { Card, CardHeader, CardTitle } from "../ui/Card";
import { Spinner } from "../ui/Spinner";

export function IncomeVsExpense() {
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
  const totalCredit = summaries.reduce((s, a) => s + a.total_credit, 0);
  const totalDebit = summaries.reduce((s, a) => s + a.total_debit, 0);
  const net = totalCredit - totalDebit;
  const maxVal = Math.max(totalCredit, totalDebit, 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Income vs Expense</CardTitle>
      </CardHeader>
      <div className="space-y-4">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-gray-600">Income</span>
            <span className="font-medium text-green-600">
              {formatCurrency(totalCredit)}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-green-500 transition-all"
              style={{ width: `${(totalCredit / maxVal) * 100}%` }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-gray-600">Expense</span>
            <span className="font-medium text-red-600">
              {formatCurrency(totalDebit)}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-red-500 transition-all"
              style={{ width: `${(totalDebit / maxVal) * 100}%` }}
            />
          </div>
        </div>
        <div className="border-t border-gray-200 pt-4">
          <div className="flex justify-between">
            <span className="text-sm font-medium text-gray-600">
              Net Savings
            </span>
            <span
              className={`text-lg font-bold ${
                net >= 0 ? "text-green-600" : "text-red-600"
              }`}
            >
              {formatCurrency(net)}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
