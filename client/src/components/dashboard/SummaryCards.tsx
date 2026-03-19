import { useTransactionSummary } from "../../hooks/useTransactions";
import { formatCurrency } from "../../utils/format";
import { Card } from "../ui/Card";
import { Spinner } from "../ui/Spinner";

export function SummaryCards() {
  const { data, isLoading } = useTransactionSummary();

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }

  const summaries = data?.summaries || [];
  const totals = summaries.reduce(
    (acc, s) => ({
      credit: acc.credit + s.total_credit,
      debit: acc.debit + s.total_debit,
      net: acc.net + s.net,
      count: acc.count + s.count,
    }),
    { credit: 0, debit: 0, net: 0, count: 0 }
  );

  const cards = [
    {
      label: "Total Income",
      value: formatCurrency(totals.credit),
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      label: "Total Expenses",
      value: formatCurrency(totals.debit),
      color: "text-red-600",
      bg: "bg-red-50",
    },
    {
      label: "Net Balance",
      value: formatCurrency(totals.net),
      color: totals.net >= 0 ? "text-green-600" : "text-red-600",
      bg: totals.net >= 0 ? "bg-green-50" : "bg-red-50",
    },
    {
      label: "Transactions",
      value: totals.count.toLocaleString(),
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label}>
          <p className="text-sm font-medium text-gray-500">{card.label}</p>
          <p className={`mt-1 text-2xl font-bold ${card.color}`}>
            {card.value}
          </p>
        </Card>
      ))}
    </div>
  );
}
