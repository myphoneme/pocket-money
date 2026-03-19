import { useAccountBalances } from "../../hooks/useAccountMasters";
import { formatCurrency } from "../../utils/format";
import { Card } from "../ui/Card";
import { Spinner } from "../ui/Spinner";

export function AccountBalanceCards() {
  const { data: balances, isLoading } = useAccountBalances();

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }

  if (!balances || balances.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">Account Balances</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {balances.map((b) => {
          const isPositive = b.current_balance >= 0;
          return (
            <Card key={b.account_id} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900">
                    {b.account_name || b.account_no}
                  </p>
                  {b.account_name && (
                    <p className="text-xs font-mono text-gray-400">
                      {b.account_no}
                    </p>
                  )}
                </div>
                {(b.bank_name || b.typeofaccount) && (
                  <span className="flex-shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                    {[b.bank_name, b.typeofaccount].filter(Boolean).join(" · ")}
                  </span>
                )}
              </div>

              <div>
                <p className="text-xs text-gray-500">Current Balance</p>
                <p
                  className={`text-xl font-bold ${
                    isPositive ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {formatCurrency(b.current_balance)}
                </p>
              </div>

              <div className="flex gap-4 border-t border-gray-100 pt-2 text-xs">
                <div>
                  <span className="text-gray-400">Credits</span>
                  <p className="font-medium text-green-600">
                    +{formatCurrency(b.total_credit)}
                  </p>
                </div>
                <div>
                  <span className="text-gray-400">Debits</span>
                  <p className="font-medium text-red-600">
                    -{formatCurrency(b.total_debit)}
                  </p>
                </div>
                {b.opening_balance > 0 && (
                  <div>
                    <span className="text-gray-400">Opening</span>
                    <p className="font-medium text-gray-700">
                      {formatCurrency(b.opening_balance)}
                    </p>
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
