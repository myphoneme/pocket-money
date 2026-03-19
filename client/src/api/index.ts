import apiClient from "./client";
import type { AuthResponse } from "../types/auth";
import type { AccountMaster, AccountMasterUpdate, AccountBalance } from "../types/account";
import type { EmailHeader, EmailAccount, EmailSetupPayload, EmailTemplate } from "../types/email";
import type { TransactionsResponse, TransactionSummary } from "../types/transaction";
import type { AnalyticsData, SyncResult } from "../types/api";
import type { MerchantMaster, CategoryMaster } from "../types/master";

// Auth
export async function googleLogin(code: string, redirectUri: string): Promise<AuthResponse> {
  const { data } = await apiClient.post("/api/auth/google", { code, redirect_uri: redirectUri });
  return data;
}

export async function getMe() {
  const { data } = await apiClient.get("/api/auth/me");
  return data;
}

// Email
export async function searchHeaders(keywords: string[]): Promise<EmailHeader[]> {
  const { data } = await apiClient.post("/api/email/search-headers", { keywords });
  return data.headers || data;
}

export async function generateTemplate(sender: string, subjectPattern: string, messageIds: string[]): Promise<EmailTemplate> {
  const { data } = await apiClient.post("/api/email/generate-template", {
    sender,
    subject_pattern: subjectPattern,
    message_ids: messageIds,
  });
  // Backend returns {template: {...}, sample_parsed: {...}}
  const template = data.template || data;
  if (data.sample_parsed) {
    template.sample_parsed = data.sample_parsed;
  }
  return template;
}

export async function buildTemplate(
  readableTemplate: string,
  sampleEmail: string,
  sender?: string,
  subjectPattern?: string,
): Promise<EmailTemplate> {
  const payload: Record<string, string> = {
    readable_template: readableTemplate,
    sample_email: sampleEmail,
  };
  if (sender) payload.sender = sender;
  if (subjectPattern) payload.subject_pattern = subjectPattern;
  const { data } = await apiClient.post("/api/email/build-template", payload);
  // Backend returns a Template object directly
  return data;
}

export interface ConfirmTemplatePayload {
  readable_template: string;
  raw_pattern?: string;
  fields?: { name: string; pattern: string }[];
  sample_email?: string;
  sender?: string;
  subject_pattern?: string;
  // Account master
  account_name?: string;
  bank_name?: string;
  account_no?: string;
  account_type?: string;
  // Merchant master
  merchant_name?: string;
  merchant_category?: string;
}

export async function confirmTemplate(payload: ConfirmTemplatePayload): Promise<{ template: EmailTemplate; saved_account: boolean; saved_merchant: boolean }> {
  const { data } = await apiClient.post("/api/email/confirm-template", payload);
  return data;
}

export async function previewSync(headers: EmailHeader[]): Promise<any[]> {
  const { data } = await apiClient.post("/api/email/preview-sync", headers);
  return data;
}

export async function setupEmail(payload: EmailSetupPayload): Promise<EmailAccount> {
  const { data } = await apiClient.post("/api/email/setup", payload);
  return data;
}

export async function getEmailAccounts(): Promise<EmailAccount[]> {
  const { data } = await apiClient.get("/api/email/accounts");
  return data;
}

export async function getEmailAccount(id: string): Promise<EmailAccount> {
  const { data } = await apiClient.get(`/api/email/accounts/${id}`);
  return data;
}

export async function syncEmails(): Promise<SyncResult> {
  const { data } = await apiClient.post("/api/email/sync");
  return data;
}

// Transactions
export async function getTransactions(params: Record<string, any>): Promise<TransactionsResponse> {
  const { data } = await apiClient.get("/api/transactions", { params });
  return data;
}

export async function getTransactionSummary(emailAccountId?: string): Promise<{ summaries: TransactionSummary[] }> {
  const { data } = await apiClient.get("/api/transactions/summary", {
    params: emailAccountId ? { email_account_id: emailAccountId } : {},
  });
  return data;
}

export async function getAnalytics(): Promise<AnalyticsData> {
  const { data } = await apiClient.get("/api/transactions/analytics");
  return data;
}

// Account Masters
export async function getAccountMasters(): Promise<AccountMaster[]> {
  const { data } = await apiClient.get("/api/accounts");
  return data;
}

export async function updateAccountMaster(id: string, updates: AccountMasterUpdate): Promise<AccountMaster> {
  const { data } = await apiClient.put(`/api/accounts/${id}`, updates);
  return data;
}

export async function getAllAccountBalances(): Promise<AccountBalance[]> {
  const { data } = await apiClient.get("/api/accounts/balances/all");
  return data;
}

export async function deleteAccountMaster(id: string): Promise<void> {
  await apiClient.delete(`/api/accounts/${id}`);
}

// Global Templates
export async function getGlobalTemplates(): Promise<any[]> {
  const { data } = await apiClient.get("/api/global-templates");
  return data;
}

export async function updateGlobalTemplate(id: string, updates: any): Promise<any> {
  const { data } = await apiClient.put(`/api/global-templates/${id}`, updates);
  return data;
}

export async function deleteGlobalTemplate(id: string): Promise<void> {
  await apiClient.delete(`/api/global-templates/${id}`);
}

// Merchant Masters
export async function getMerchants(): Promise<MerchantMaster[]> {
  const { data } = await apiClient.get("/api/merchants");
  return data;
}

export async function createMerchant(payload: { merchant_name: string; category_id?: string; category_name?: string }): Promise<MerchantMaster> {
  const { data } = await apiClient.post("/api/merchants", payload);
  return data;
}

export async function updateMerchant(id: string, updates: Partial<MerchantMaster>): Promise<MerchantMaster> {
  const { data } = await apiClient.put(`/api/merchants/${id}`, updates);
  return data;
}

export async function deleteMerchant(id: string): Promise<void> {
  await apiClient.delete(`/api/merchants/${id}`);
}

// Category Masters
export async function getCategories(): Promise<CategoryMaster[]> {
  const { data } = await apiClient.get("/api/categories");
  return data;
}

export async function createCategory(payload: { name: string }): Promise<CategoryMaster> {
  const { data } = await apiClient.post("/api/categories", payload);
  return data;
}

export async function updateCategory(id: string, updates: Partial<CategoryMaster>): Promise<CategoryMaster> {
  const { data } = await apiClient.put(`/api/categories/${id}`, updates);
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  await apiClient.delete(`/api/categories/${id}`);
}
