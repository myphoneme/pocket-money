/**
 * Client-side utilities for real-time template field extraction.
 */

/** Extract field names from `<field_name>` tags in a readable template. */
export function parseFieldNames(template: string): string[] {
  const re = /<([^>]+)>/g;
  const names: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(template)) !== null) {
    names.push(match[1].trim());
  }
  return names;
}

/** Known field patterns (must stay in sync with template_service.py FIELD_PATTERNS). */
const _DATE_PAT = "(?:\\d{1,4}[\\s/\\-\\.]+\\w{1,9}[\\s/\\-\\.]+\\d{2,4}|[A-Za-z]+\\s+\\d{1,2},?\\s+\\d{2,4}|\\d{1,2}\\s+[A-Za-z]+,?\\s+\\d{2,4})(?:\\s+\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[APap][Mm])?)?";
const _BALANCE_PAT = "(?:Rs\\.?\\s*|INR\\s*|₹\\s*)?[\\d,]+\\.?\\d*";
const FIELD_PATTERNS: Record<string, string> = {
  amount: "(?:Rs\\.?\\s*|INR\\s*|₹\\s*)?[\\d,]+\\.?\\d*",
  date: _DATE_PAT,
  date_time: _DATE_PAT,
  time: "\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[APap][Mm])?",
  merchant: ".+?",
  account_no: "[Xx*]*\\d{3,6}",
  account: "[A-Za-z0-9Xx*]+",
  account_type: "[A-Za-z][A-Za-z ]*[A-Za-z]",
  transaction_id: "[A-Za-z0-9\\-]+",
  reference: "[A-Za-z0-9\\-]+",
  currency: "(?:Rs\\.?|INR|₹|\\$|USD)",
  transaction_amount: "(?:Rs\\.?\\s*|INR\\s*|₹\\s*)?[\\d,]+\\.?\\d*",
  type: "(?:debit|credit|debited|credited|spent|received)",
  bank_name: "[A-Za-z][A-Za-z ]*[A-Za-z]",
  net_balance: _BALANCE_PAT,
  opening_balance: _BALANCE_PAT,
  available_limit: _BALANCE_PAT,
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Build a temporary regex from a readable template, match against the email
 * text, and return a map of field_name -> extracted value.
 */
export function extractFields(
  template: string,
  email: string,
): Record<string, string> {
  if (!template || !email) return {};

  const tagRe = /<([^>]+)>/g;
  const parts = template.split(tagRe);
  // parts alternates: [static, field_name, static, field_name, ...]

  let regexStr = "";
  const groupNames: string[] = [];
  const seenNames: Record<string, number> = {};

  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      // Static text
      if (parts[i]) {
        const escaped = escapeRegex(parts[i]).replace(/\s+/g, "\\s+");
        regexStr += escaped;
      }
    } else {
      // Dynamic field
      const fieldName = parts[i].trim();
      const baseName = fieldName.replace(/_\d+$/, "");
      const pattern = FIELD_PATTERNS[baseName] || ".+?";

      // Handle duplicate field names with indexed groups
      let uniqueName: string;
      if (fieldName in seenNames) {
        seenNames[fieldName] += 1;
        uniqueName = `f${groupNames.length}`;
      } else {
        seenNames[fieldName] = 0;
        uniqueName = `f${groupNames.length}`;
      }

      regexStr += `(?<${uniqueName}>${pattern})`;
      groupNames.push(fieldName);
    }

    // Flexible whitespace between segments
    if (i < parts.length - 1 && i % 2 === 0 && parts[i]) {
      regexStr += "\\s*";
    }
  }

  if (!regexStr) return {};

  try {
    const regex = new RegExp(regexStr, "is");
    const match = email.match(regex);
    if (!match?.groups) return {};

    const result: Record<string, string> = {};
    for (let i = 0; i < groupNames.length; i++) {
      const value = match.groups[`f${i}`];
      if (value !== undefined) {
        result[groupNames[i]] = value.trim();
      }
    }
    return result;
  } catch {
    return {};
  }
}
