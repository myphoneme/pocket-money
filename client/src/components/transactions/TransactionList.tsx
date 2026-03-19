import type { Transaction } from "../../types/transaction";
import { formatCurrency, formatDate } from "../../utils/format";
import { getCategoryColor } from "../../utils/categories";
import { Badge, TypeBadge } from "../ui/Badge";
import { DataTable } from "../ui/DataTable";

interface TransactionListProps {
  transactions: Transaction[];
}

export function TransactionList({ transactions }: TransactionListProps) {
  const columns = [
    {
      key: "date_time",
      header: "Date",
      render: (tx: Transaction) => (
        <span className="whitespace-nowrap">{formatDate(tx.date_time)}</span>
      ),
    },
    {
      key: "merchant",
      header: "Merchant",
      render: (tx: Transaction) => (
        <span className="font-medium">{tx.merchant || "Unknown"}</span>
      ),
    },
    {
      key: "bank_name",
      header: "Bank",
      render: (tx: Transaction) => tx.bank_name || "-",
    },
    {
      key: "account_no",
      header: "Account",
      render: (tx: Transaction) => (
        <span className="font-mono text-xs">
          {tx.account_nickname || tx.account_no || "-"}
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (tx: Transaction) => (
        <TypeBadge type={tx.type as "credit" | "debit"} />
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (tx: Transaction) => (
        <Badge color={getCategoryColor(tx.category)}>{tx.category}</Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (tx: Transaction) => (
        <span
          className={`font-semibold ${
            tx.type === "credit" ? "text-green-600" : "text-red-600"
          }`}
        >
          {tx.type === "credit" ? "+" : "-"}
          {formatCurrency(tx.amount)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={transactions}
      keyExtractor={(tx) => tx.id}
      emptyMessage="No transactions match your filters"
    />
  );
}
