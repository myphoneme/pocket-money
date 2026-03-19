import { useQuery } from "@tanstack/react-query";
import { getTransactions, getTransactionSummary } from "../api";
import type { TransactionFilters } from "../types/transaction";

export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: ["transactions", filters],
    queryFn: () => {
      const params: Record<string, string | number> = {
        page: filters.page,
        per_page: filters.per_page,
      };
      if (filters.start_date) params.start_date = filters.start_date;
      if (filters.end_date) params.end_date = filters.end_date;
      if (filters.bank_name) params.bank_name = filters.bank_name;
      if (filters.type) params.type = filters.type;
      if (filters.category) params.category = filters.category;
      if (filters.email_account_id)
        params.email_account_id = filters.email_account_id;
      if (filters.account_no) params.account_no = filters.account_no;
      return getTransactions(params);
    },
  });
}

export function useTransactionSummary(emailAccountId?: string) {
  return useQuery({
    queryKey: ["summary", emailAccountId],
    queryFn: () => getTransactionSummary(emailAccountId),
  });
}
