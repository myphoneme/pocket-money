export interface Transaction {
  id: string;
  email_account_id: string;
  gmail_message_id: string;
  date_time: string;
  bank_name?: string;
  account_no?: string;
  account_nickname?: string;
  amount: number;
  merchant?: string;
  type: "debit" | "credit";
  category: string;
  raw_email_snippet?: string;
}

export interface TransactionSummary {
  account_id?: string;
  bank_name?: string;
  total_credit: number;
  total_debit: number;
  net: number;
  count: number;
}

export interface TransactionFilters {
  start_date?: string;
  end_date?: string;
  bank_name?: string;
  type?: string;
  category?: string;
  email_account_id?: string;
  account_no?: string;
  page: number;
  per_page: number;
}

export interface TransactionsResponse {
  transactions: Transaction[];
  total: number;
  page: number;
  per_page: number;
}
