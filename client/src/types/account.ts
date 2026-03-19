export interface AccountMaster {
  id: string;
  account_no: string;           // was: masked_identifier
  account_name?: string;        // was: nickname
  full_account_no?: string;
  typeofaccount?: string;       // was: account_type
  bank_name?: string;
  opening_balance: number;
}

export interface AccountMasterUpdate {
  account_name?: string;        // maps → nickname in DB
  full_account_no?: string;
  typeofaccount?: string;       // maps → account_type in DB
  bank_name?: string;
  opening_balance?: number;
}

export interface AccountBalance {
  account_id: string;
  account_no: string;           // was: masked_identifier
  account_name?: string;        // was: nickname
  bank_name?: string;
  typeofaccount?: string;       // was: account_type
  opening_balance: number;
  total_credit: number;
  total_debit: number;
  current_balance: number;
}
