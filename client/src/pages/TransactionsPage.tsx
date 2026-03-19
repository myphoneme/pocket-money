import { useState } from "react";
import { useTransactions } from "../hooks/useTransactions";
import type { TransactionFilters as Filters } from "../types/transaction";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { PageSpinner } from "../components/ui/Spinner";
import { TransactionFilters } from "../components/transactions/TransactionFilters";
import { TransactionList } from "../components/transactions/TransactionList";

const defaultFilters: Filters = {
  page: 1,
  per_page: 25,
};

export function TransactionsPage() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const { data, isLoading } = useTransactions(filters);

  const updateFilters = (partial: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...partial, page: 1 }));
  };

  const resetFilters = () => setFilters(defaultFilters);

  const totalPages = data ? Math.ceil(data.total / data.per_page) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <TransactionFilters
          filters={filters}
          onChange={updateFilters}
          onReset={resetFilters}
        />
      </Card>

      <Card padding={false}>
        {isLoading ? (
          <PageSpinner />
        ) : (
          <>
            <TransactionList transactions={data?.transactions || []} />
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-200 px-6 py-4">
                <p className="text-sm text-gray-500">
                  Showing {(filters.page - 1) * filters.per_page + 1}-
                  {Math.min(filters.page * filters.per_page, data!.total)} of{" "}
                  {data!.total}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={filters.page <= 1}
                    onClick={() =>
                      setFilters((f) => ({ ...f, page: f.page - 1 }))
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={filters.page >= totalPages}
                    onClick={() =>
                      setFilters((f) => ({ ...f, page: f.page + 1 }))
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
