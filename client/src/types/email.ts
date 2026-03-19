export interface EmailHeader {
  sender: string;
  subject_pattern: string;
  included: boolean;
  template?: EmailTemplate;
  message_count: number;
  message_ids?: string[];
  status?: 'pending' | 'active' | 'done' | 'skipped';
  has_master_template?: boolean;
}

export interface TemplateField {
  name: string;
  pattern: string;
}

export interface EmailTemplate {
  raw_pattern: string;
  fields: TemplateField[];
  sample_parsed?: Record<string, string>;
  readable_template?: string;
  sample_email?: string;
}

export interface EmailAccount {
  id: string;
  email: string;
  keywords: string[];
  headers: EmailHeader[];
  last_sync_at?: string;
}

export interface EmailSetupPayload {
  email: string;
  keywords: string[];
  headers: EmailHeader[];
}
