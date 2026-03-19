export interface ApiError {
  detail: string;
}

import type { AccountMaster } from "./account";

export interface SyncResult {
  synced_count: number;
  errors: string[];
  new_accounts?: AccountMaster[];
}

export interface CategoryBreakdown {
  category: string;
  total: number;
  count: number;
}

export interface MonthlyTrend {
  month: string;
  credit: number;
  debit: number;
}

export interface TopMerchant {
  merchant: string;
  total: number;
  count: number;
}

export interface AccountAnalytics {
  account_no: string;          // was: masked_identifier
  account_name?: string;       // was: nickname
  bank_name?: string;
  total_credit: number;
  total_debit: number;
  net: number;
  count: number;
}

export interface AnalyticsData {
  categories: CategoryBreakdown[];
  monthly_trends: MonthlyTrend[];
  top_merchants: TopMerchant[];
  account_analytics?: AccountAnalytics[];
}
