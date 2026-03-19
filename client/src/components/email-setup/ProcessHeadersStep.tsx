import { useEffect, useMemo, useState } from "react";
import type { Dispatch } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { EmptyState } from "../ui/EmptyState";
import type { Action, EmailSetupState } from "../../hooks/useEmailSetup";
import type { EmailHeader } from "../../types/email";
import { extractFields } from "../../utils/templateUtils";
import type { ConfirmTemplatePayload } from "../../api";
import { getCategories, createCategory, getAccountMasters } from "../../api";
import type { CategoryMaster } from "../../types/master";
import type { AccountMaster } from "../../types/account";

// ── Category constants (mirror category_service.py) ─────────────────────────
const ADD_NEW_SENTINEL = "__add_new__";
const ADD_NEW_ACCOUNT_SENTINEL = "__add_new_account__";

const ALL_CATEGORIES = [
  "Food", "Shopping", "Transfer", "Utilities", "Entertainment",
  "Travel", "Healthcare", "Education", "Salary", "Investment", "Other",
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Food: ["swiggy", "zomato", "dominos", "mcdonalds", "starbucks", "pizza", "burger", "restaurant", "cafe", "food", "eat", "dining"],
  Shopping: ["amazon", "flipkart", "myntra", "ajio", "meesho", "shopping", "mall", "mart", "westside", "lifestyle", "pantaloons"],
  Transfer: ["upi", "neft", "rtgs", "imps", "transfer", "sent", "received"],
  Utilities: ["electricity", "airtel", "jio", "vodafone", "water", "gas", "bill", "recharge", "broadband"],
  Entertainment: ["netflix", "spotify", "hotstar", "prime", "youtube", "movie", "gaming"],
  Travel: ["uber", "ola", "rapido", "irctc", "makemytrip", "goibibo", "flight", "train", "hotel", "petrol", "fuel", "diesel"],
  Healthcare: ["apollo", "pharmacy", "hospital", "medical", "health", "doctor", "clinic", "medplus"],
  Education: ["udemy", "coursera", "school", "college", "university", "book", "course"],
  Salary: ["salary", "payroll", "wages", "income"],
  Investment: ["zerodha", "groww", "mutual", "fund", "stock", "investment", "dividend"],
};

function suggestCategory(merchant: string): string {
  if (!merchant) return "Other";
  const lower = merchant.toLowerCase();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => lower.includes(k))) return cat;
  }
  return "Other";
}

// ── Types ────────────────────────────────────────────────────────────────────

type MastersData = Omit<ConfirmTemplatePayload, "readable_template" | "raw_pattern" | "fields" | "sample_email" | "sender" | "subject_pattern">;

interface ProcessHeadersStepProps {
  state: EmailSetupState;
  dispatch: Dispatch<Action>;
  onGenerateTemplate: (index: number) => void;
  generatingIndex: number | null;
  onBuildTemplate: (index: number) => void;
  buildingIndex: number | null;
  onConfirmTemplate: (index: number, masters: MastersData) => void;
  confirmingIndex: number | null;
}

export function ProcessHeadersStep({
  state,
  dispatch,
  onGenerateTemplate,
  generatingIndex,
  onBuildTemplate,
  buildingIndex,
  onConfirmTemplate,
  confirmingIndex,
}: ProcessHeadersStepProps) {
  const doneHeaders = state.headers
    .map((h, i) => ({ header: h, index: i }))
    .filter(({ header }) => header.status === "done");
  const activeEntry = state.activeHeaderIndex !== null
    ? { header: state.headers[state.activeHeaderIndex], index: state.activeHeaderIndex }
    : null;
  const pendingHeaders = state.headers
    .map((h, i) => ({ header: h, index: i }))
    .filter(({ header }) => header.status === "pending");
  const skippedHeaders = state.headers
    .map((h, i) => ({ header: h, index: i }))
    .filter(({ header }) => header.status === "skipped");

  const doneCount = doneHeaders.length;
  const skippedCount = skippedHeaders.length;
  const remainingCount = pendingHeaders.length + (activeEntry ? 1 : 0);
  const total = state.headers.length;

  if (state.headers.length === 0) {
    return (
      <EmptyState
        icon="🔍"
        title="No matching emails found"
        description="Try adjusting your keywords or adding more terms to broaden the search."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">
          Process Email Headers
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Review each email header individually. Expand a header, generate a
          template, edit it if needed, then confirm or skip.
        </p>
      </div>

      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <div className="flex gap-4">
            <span className="font-medium text-green-700">{doneCount} done</span>
            <span className="text-gray-400">{skippedCount} skipped</span>
            <span className="text-gray-500">{remainingCount} remaining</span>
          </div>
          <span className="text-xs text-gray-400">
            {doneCount + skippedCount} / {total}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div className="flex h-full">
            <div
              className="bg-green-500 transition-all duration-300"
              style={{ width: `${(doneCount / total) * 100}%` }}
            />
            <div
              className="bg-gray-300 transition-all duration-300"
              style={{ width: `${(skippedCount / total) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {state.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {state.error}
        </div>
      )}

      {/* Done section */}
      {doneHeaders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-green-600">
            Done ({doneHeaders.length})
          </p>
          {doneHeaders.map(({ header, index }) => (
            <CollapsedHeaderCard
              key={`${header.sender}-${header.subject_pattern}`}
              header={header}
              variant="done"
              actionLabel="Re-edit"
              onAction={() =>
                dispatch({ type: "SET_ACTIVE_HEADER", index })
              }
            />
          ))}
        </div>
      )}

      {/* Active section */}
      {activeEntry && (
        <ActiveHeaderCard
          header={activeEntry.header}
          index={activeEntry.index}
          dispatch={dispatch}
          onGenerateTemplate={onGenerateTemplate}
          generatingIndex={generatingIndex}
          onBuildTemplate={onBuildTemplate}
          buildingIndex={buildingIndex}
          onConfirmTemplate={onConfirmTemplate}
          confirmingIndex={confirmingIndex}
        />
      )}

      {/* Pending section */}
      {pendingHeaders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
            Pending ({pendingHeaders.length})
          </p>
          {pendingHeaders.map(({ header, index }) => (
            <CollapsedHeaderCard
              key={`${header.sender}-${header.subject_pattern}`}
              header={header}
              variant="pending"
              actionLabel="Process"
              onAction={() =>
                dispatch({ type: "SET_ACTIVE_HEADER", index })
              }
            />
          ))}
        </div>
      )}

      {/* Skipped section */}
      {skippedHeaders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            Skipped ({skippedHeaders.length})
          </p>
          {skippedHeaders.map(({ header, index }) => (
            <CollapsedHeaderCard
              key={`${header.sender}-${header.subject_pattern}`}
              header={header}
              variant="skipped"
              actionLabel="Un-skip"
              onAction={() =>
                dispatch({ type: "SET_ACTIVE_HEADER", index })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Collapsed card ─────────────────────────────────────────────── */

function CollapsedHeaderCard({
  header,
  variant,
  actionLabel,
  onAction,
}: {
  header: EmailHeader;
  variant: "done" | "pending" | "skipped";
  actionLabel: string;
  onAction: () => void;
}) {
  const styles = {
    done: "border-green-200 bg-green-50/50",
    pending: "border-gray-200 bg-white",
    skipped: "border-gray-200 bg-gray-50",
  };
  const iconStyles = {
    done: "bg-green-100 text-green-600",
    pending: "bg-gray-100 text-gray-400",
    skipped: "bg-gray-200 text-gray-400",
  };
  const textStyle = variant === "skipped" ? "text-gray-400" : "text-gray-900";

  return (
    <div
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${styles[variant]}`}
    >
      {/* Icon */}
      <div
        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full ${iconStyles[variant]}`}
      >
        {variant === "done" ? (
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="3"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        ) : variant === "skipped" ? (
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M20 12H4"
            />
          </svg>
        ) : (
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        )}
      </div>

      {/* Header info */}
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-medium ${textStyle}`}>{header.sender}</p>
        <p className={`text-xs ${variant === "skipped" ? "text-gray-400" : "text-gray-500"}`}>
          {header.subject_pattern}
        </p>
      </div>

      {/* Pre-built badge */}
      {header.template && (
        <span className="flex-shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
          Global Template
        </span>
      )}

      {/* Email count */}
      <span className="flex-shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
        {header.message_count} email{header.message_count !== 1 ? "s" : ""}
      </span>

      {/* Action button */}
      <button
        onClick={onAction}
        className={`flex-shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${variant === "done"
          ? "text-green-700 hover:bg-green-100"
          : variant === "skipped"
            ? "text-gray-500 hover:bg-gray-200"
            : "text-orange-600 hover:bg-orange-50"
          }`}
      >
        {actionLabel}
      </button>
    </div>
  );
}

/* ── Active (expanded) card ─────────────────────────────────────── */

function ActiveHeaderCard({
  header,
  index,
  dispatch,
  onGenerateTemplate,
  generatingIndex,
  onBuildTemplate,
  buildingIndex,
  onConfirmTemplate,
  confirmingIndex,
}: {
  header: EmailHeader;
  index: number;
  dispatch: Dispatch<Action>;
  onGenerateTemplate: (index: number) => void;
  generatingIndex: number | null;
  onBuildTemplate: (index: number) => void;
  buildingIndex: number | null;
  onConfirmTemplate: (index: number, masters: MastersData) => void;
  confirmingIndex: number | null;
}) {
  const readableTemplate = header.template?.readable_template || "";
  const sampleEmail = header.template?.sample_email || "";

  // Live client-side extraction (real-time as user edits the template)
  const liveFields = useMemo(
    () => extractFields(readableTemplate, sampleEmail),
    [readableTemplate, sampleEmail],
  );

  // Prefer backend sample_parsed (accurate regex result) when available;
  // fall back to live client-side extraction while user is editing.
  const backendParsed = header.template?.sample_parsed;
  const fields: Record<string, string> = backendParsed
    ? (backendParsed as Record<string, string>)
    : liveFields;
  const isLivePreview = !backendParsed;

  // Masters state — pre-filled from extracted fields
  const [masters, setMasters] = useState<MastersData>(() => ({
    account_name: "",
    bank_name: "",
    account_no: "",
    account_type: "",
    merchant_name: "",
    merchant_category: "",
  }));

  // Sync masters from fields when backendParsed changes (AI result arrives)
  useEffect(() => {
    if (backendParsed && Object.keys(fields).length > 0) {
      setMasters((prev) => ({
        account_name: prev.account_name || "",          // preserve user-entered name
        bank_name: prev.bank_name || (fields.bank_name as string) || "",
        account_no: prev.account_no || (fields.account_no as string) || "",
        account_type: prev.account_type || (fields.account_type as string) || "",
        merchant_name: prev.merchant_name || (fields.merchant as string) || "",
        merchant_category:
          prev.merchant_category ||
          (fields.merchant ? suggestCategory(fields.merchant as string) : ""),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backendParsed]);

  const hasFields = Object.keys(fields).length > 0;
  const hasTemplate = readableTemplate.includes("<");

  return (
    <Card className="border-orange-200 bg-orange-50/30">
      {/* Header info + Generate button */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600">
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-900">
              {header.sender}
            </h3>
            {header.template && (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                AI Optimized Template
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-gray-600">{header.subject_pattern}</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs text-gray-400">
              {header.message_count} email{header.message_count !== 1 ? "s" : ""} found
            </span>
            {header.template && (
              <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700">
                Needs Confirmation
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          {generatingIndex === index ? (
            <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-4 py-2 text-sm text-orange-600">
              <Spinner size="sm" />
              Generating...
            </div>
          ) : (
            <Button
              variant={header.template ? "outline" : "primary"}
              size="sm"
              onClick={() => onGenerateTemplate(index)}
              disabled={generatingIndex !== null}
            >
              {header.template ? "Regenerate" : "Generate Template"}
            </Button>
          )}
        </div>
      </div>

      {/* 3-column editor when template exists */}
      {header.template && (
        <div className="mt-4 border-t border-gray-200 pt-4">
          <div className="grid grid-cols-3 gap-4">
            {/* Left: Actual Email (read-only) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Actual Email
                </p>
              </div>
              <div className="h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white p-3 text-xs leading-relaxed text-gray-600">
                {sampleEmail || "No sample available"}
              </div>
            </div>

            {/* Center: Editable Template */}
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-gray-500">
                Template
              </p>
              <textarea
                value={readableTemplate}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_READABLE_TEMPLATE",
                    index,
                    readableTemplate: e.target.value,
                  })
                }
                className="h-48 w-full resize-none rounded-lg border border-gray-300 bg-white p-3 font-mono text-xs leading-relaxed text-gray-800 focus:border-orange-400 focus:ring-1 focus:ring-orange-400 focus:outline-none"
                spellCheck={false}
              />
            </div>

            {/* Right: Transaction Record Preview */}
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                  Transaction Preview
                </p>
                {isLivePreview && readableTemplate.includes("<") && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-600">
                    live
                  </span>
                )}
                {!isLivePreview && (
                  <span className="rounded bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-600">
                    confirmed
                  </span>
                )}
              </div>
              <TransactionPreview fields={fields} hasFields={hasFields} hasTemplate={hasTemplate} />
            </div>
          </div>

          {/* Masters Confirmation Panel — shown when fields are available */}
          {hasFields && (
            <MastersConfirmPanel
              masters={masters}
              onChange={setMasters}
            />
          )}

          {/* Action buttons */}
          <div className="mt-4 flex items-center gap-3">
            {/* Rebuild template button (for manual edits) — only show if no backendParsed yet or user is editing */}
            {isLivePreview && hasTemplate && (
              <>
                {buildingIndex === index ? (
                  <div className="flex items-center gap-2 text-sm text-orange-600">
                    <Spinner size="sm" />
                    Building template...
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onBuildTemplate(index)}
                    disabled={buildingIndex !== null || !hasFields}
                  >
                    Build Template
                  </Button>
                )}
              </>
            )}

            {/* Main confirm button — available when backendParsed (AI-confirmed) or when template has been built */}
            {hasFields && (
              <>
                {confirmingIndex === index ? (
                  <div className="flex items-center gap-2 text-sm text-green-700">
                    <Spinner size="sm" />
                    Saving template & masters...
                  </div>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => onConfirmTemplate(index, masters)}
                    disabled={confirmingIndex !== null || buildingIndex !== null}
                  >
                    Confirm & Save Masters
                  </Button>
                )}
              </>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                dispatch({
                  type: "SET_HEADER_STATUS",
                  index,
                  status: "skipped",
                })
              }
            >
              Skip
            </Button>
          </div>
        </div>
      )}

      {/* Show Skip button even when no template yet */}
      {!header.template && (
        <div className="mt-4 flex items-center gap-3 border-t border-gray-200 pt-4">
          <p className="flex-1 text-xs text-gray-400">
            Click "Generate Template" to begin, or skip this header.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              dispatch({
                type: "SET_HEADER_STATUS",
                index,
                status: "skipped",
              })
            }
          >
            Skip
          </Button>
        </div>
      )}
    </Card>
  );
}

/* ── Masters Confirmation Panel ─────────────────────────────────── */


function MastersConfirmPanel({
  masters,
  onChange,
}: {
  masters: MastersData;
  onChange: (updated: MastersData) => void;
}) {
  const queryClient = useQueryClient();
  const set = (key: keyof MastersData, value: string) =>
    onChange({ ...masters, [key]: value });

  // ── Fetch user's saved categories from DB (same pool as Settings tab) ──
  const { data: dbCategories } = useQuery<CategoryMaster[]>({
    queryKey: ["categories"],
    queryFn: getCategories,
    staleTime: 5 * 60 * 1000,
  });

  const { data: dbAccounts } = useQuery<AccountMaster[]>({
    queryKey: ["accounts"],
    queryFn: getAccountMasters,
    staleTime: 5 * 60 * 1000,
  });

  // ── Account Matching Logic ─────────────────────────────────────────────
  const extractLast4 = (s: string) => {
    const digits = (s || "").replace(/\D/g, "");
    return digits.length >= 4 ? digits.slice(-4) : digits;
  };

  const matchedAccount = useMemo(() => {
    if (!masters.account_no || !dbAccounts) return null;
    const last4 = extractLast4(masters.account_no);
    if (!last4 || last4.length < 4) return null; // Only match if we have at least 4 digits
    return dbAccounts.find((acc) => extractLast4(acc.account_no) === last4);
  }, [masters.account_no, dbAccounts]);

  // Auto-fill when a match is found (only if currently empty)
  useEffect(() => {
    if (matchedAccount) {
      const updates: Partial<MastersData> = {};
      if (!masters.account_name && matchedAccount.account_name) {
        updates.account_name = matchedAccount.account_name;
      }
      if (!masters.bank_name && matchedAccount.bank_name) {
        updates.bank_name = matchedAccount.bank_name;
      }
      if (!masters.account_type && matchedAccount.typeofaccount) {
        updates.account_type = matchedAccount.typeofaccount;
      }
      if (Object.keys(updates).length > 0) {
        onChange({ ...masters, ...updates });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchedAccount]);

  // Extra categories the user has added in this session (before DB refresh)
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  // "Add new category" inline input state
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState("");

  // Merge: DB categories + session-local additions (deduplicated)
  const allCategories = useMemo(() => {
    const cats: string[] = [];
    if (dbCategories) {
      for (const cat of dbCategories) {
        if (!cats.includes(cat.name)) cats.push(cat.name);
      }
    }
    for (const cat of customCategories) {
      if (!cats.includes(cat)) cats.push(cat);
    }
    return cats;
  }, [dbCategories, customCategories]);

  // Selected account state for the dropdown
  const selectedAccountId = useMemo(() => {
    if (matchedAccount) return matchedAccount.id;
    return "";
  }, [matchedAccount]);

  const handleAccountSelect = (id: string) => {
    if (id === ADD_NEW_ACCOUNT_SENTINEL) {
      // Clear fields for new account entry
      onChange({
        ...masters,
        account_name: "",
        bank_name: "",
        account_no: "",
        account_type: "",
      });
    } else {
      const acc = dbAccounts?.find((a) => a.id === id);
      if (acc) {
        onChange({
          ...masters,
          account_name: acc.account_name || "",
          bank_name: acc.bank_name || "",
          account_no: acc.account_no,
          account_type: acc.typeofaccount || "",
        });
      }
    }
  };

  const handleCategoryChange = (value: string) => {
    if (value === ADD_NEW_SENTINEL) {
      setIsAddingCategory(true);
      setNewCategoryDraft("");
    } else {
      set("merchant_category", value);
    }
  };

  const commitNewCategory = () => {
    const trimmed = newCategoryDraft.trim();
    if (!trimmed) {
      setIsAddingCategory(false);
      return;
    }
    // Persist immediately to category_masters so it shows in Settings too
    createCategory({ name: trimmed })
      .then(() => queryClient.invalidateQueries({ queryKey: ["categories"] }))
      .catch((e) => console.warn("Failed to save custom category to DB:", e));

    // Also add to local session state for instant UI feedback
    if (!allCategories.includes(trimmed)) {
      setCustomCategories((prev) => [...prev, trimmed]);
    }
    onChange({ ...masters, merchant_category: trimmed });
    setIsAddingCategory(false);
    setNewCategoryDraft("");
  };

  const cancelNewCategory = () => {
    setIsAddingCategory(false);
    setNewCategoryDraft("");
  };

  return (
    <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/40 p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-blue-700">
        Confirm Masters — saved when you click "Confirm & Save Masters"
      </p>

      <div className="grid grid-cols-2 gap-4">
        {/* ── Bank Account Master ── */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-600">Bank Account Master</p>
            {matchedAccount && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600">
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                LINKED
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="w-28 flex-shrink-0 text-[11px] font-semibold text-blue-600">Select Account</label>
            <select
              value={selectedAccountId || (masters.account_no ? "" : ADD_NEW_ACCOUNT_SENTINEL)}
              onChange={(e) => handleAccountSelect(e.target.value)}
              className="flex-1 rounded border border-blue-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            >
              <option value="" disabled>— existing accounts —</option>
              {dbAccounts?.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bank_name || "Unknown"} - {extractLast4(acc.account_no)} {acc.account_name ? `(${acc.account_name})` : ""}
                </option>
              ))}
              <option value={ADD_NEW_ACCOUNT_SENTINEL}>＋ Add New Account</option>
            </select>
          </div>

          <div className="h-px bg-blue-100 my-2" />

          <div className="flex items-center gap-2">
            <label className="w-28 flex-shrink-0 text-[11px] text-gray-400">Nickname</label>
            <input
              type="text"
              value={masters.account_name || ""}
              onChange={(e) => set("account_name", e.target.value)}
              placeholder="e.g. My Savings"
              className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="w-28 flex-shrink-0 text-[11px] text-gray-400">Bank Name</label>
            <input
              type="text"
              value={masters.bank_name || ""}
              onChange={(e) => set("bank_name", e.target.value)}
              placeholder="e.g. ICICI Bank"
              className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="w-28 flex-shrink-0 text-[11px] text-gray-400">Account No.</label>
            <input
              type="text"
              value={masters.account_no || ""}
              onChange={(e) => set("account_no", e.target.value)}
              placeholder="e.g. XX1234"
              className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="w-28 flex-shrink-0 text-[11px] text-gray-400">Account Type</label>
            <select
              value={masters.account_type || ""}
              onChange={(e) => set("account_type", e.target.value)}
              className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            >
              <option value="">— select —</option>
              <option value="Savings">Savings Account</option>
              <option value="Current">Current Account</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Wallet">Wallet</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* ── Merchant Master ── */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-gray-600">Merchant Master</p>

          <div className="flex items-center gap-2">
            <label className="w-24 flex-shrink-0 text-[11px] text-gray-400">Merchant</label>
            <input
              type="text"
              value={masters.merchant_name || ""}
              onChange={(e) => set("merchant_name", e.target.value)}
              placeholder="e.g. Amazon"
              className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="w-24 flex-shrink-0 text-[11px] text-gray-400">Category</label>

            {isAddingCategory ? (
              /* Inline input for new category name */
              <div className="flex flex-1 items-center gap-1">
                <input
                  autoFocus
                  type="text"
                  value={newCategoryDraft}
                  onChange={(e) => setNewCategoryDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitNewCategory();
                    if (e.key === "Escape") cancelNewCategory();
                  }}
                  placeholder="e.g. Groceries"
                  className="flex-1 rounded border border-blue-300 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-400"
                />
                {/* Confirm button */}
                <button
                  onClick={commitNewCategory}
                  title="Add category"
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-blue-500 text-white hover:bg-blue-600"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </button>
                {/* Cancel button */}
                <button
                  onClick={cancelNewCategory}
                  title="Cancel"
                  className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded bg-gray-200 text-gray-500 hover:bg-gray-300"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ) : (
              <select
                value={masters.merchant_category || ""}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="flex-1 rounded border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-300"
              >
                <option value="">— select —</option>
                {allCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option disabled>──────────</option>
                <option value={ADD_NEW_SENTINEL}>＋ Add new category…</option>
              </select>
            )}
          </div>

          {!isAddingCategory && masters.merchant_name && masters.merchant_category && (
            <p className="text-[10px] text-blue-500">
              Future transactions from "{masters.merchant_name}" will be auto-categorised as <strong>{masters.merchant_category}</strong>.
            </p>
          )}
          {!isAddingCategory && masters.merchant_name && !masters.merchant_category && (
            <p className="text-[10px] text-amber-500">
              Select a category to enable auto-classification.
            </p>
          )}
        </div>
      </div>

      <p className="mt-3 text-[10px] text-gray-400">
        Leave blank to skip saving that master. You can update masters later in Settings.
      </p>
    </div>
  );
}

/* ── Transaction Record Preview ─────────────────────────────────── */

function TransactionPreview({
  fields,
  hasFields,
  hasTemplate,
}: {
  fields: Record<string, string>;
  hasFields: boolean;
  hasTemplate: boolean;
}) {
  if (!hasFields) {
    return (
      <div className="flex h-48 items-center justify-center rounded-lg border border-gray-200 bg-white p-3">
        <p className="text-xs italic text-gray-400">
          {hasTemplate ? "No match — adjust template tags" : "Generate a template to preview"}
        </p>
      </div>
    );
  }

  // Normalize type → debit | credit
  const rawType = (fields.type || "").toLowerCase();
  const isCredit = /credit|received/.test(rawType);
  const txType = isCredit ? "credit" : "debit";

  // Build the 7 transaction table rows
  const txAmount = fields.amount || fields.transaction_amount;
  const currency = fields.currency || "₹";
  const rows: { label: string; value: string | null; critical: boolean }[] = [
    {
      label: "Bank / Account",
      value: [fields.bank_name, fields.account_no, fields.account_type].filter(Boolean).join("  ·  ") || null,
      critical: false,
    },
    { label: "Type", value: txType, critical: true },
    {
      label: "Amount",
      value: txAmount ? `${currency} ${txAmount}` : null,
      critical: true,
    },
    {
      label: isCredit ? "From (Party)" : "To (Merchant)",
      value: fields.merchant || null,
      critical: true,
    },
    {
      label: "Category",
      value: fields.merchant ? suggestCategory(fields.merchant as string) : null,
      critical: false,
    },
    {
      label: "Date / Time",
      // Combine separate date + time when AI hasn't merged them yet
      value: fields.date_time
        || (fields.date && fields.time ? `${fields.date}  ${fields.time}` : null)
        || fields.date
        || null,
      critical: true,
    },
    {
      label: "Net Balance",
      value: fields.net_balance || fields.available_limit
        ? `${currency} ${fields.net_balance || fields.available_limit}`
        : null,
      critical: false,
    },
  ];

  const capturedCount = rows.filter((r) => r.critical && r.value).length;
  const totalCritical = rows.filter((r) => r.critical).length;

  return (
    <div className="h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white">
      {/* Coverage bar */}
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-1.5">
        <div className="flex-1 overflow-hidden rounded-full bg-gray-100" style={{ height: 4 }}>
          <div
            className={`h-full rounded-full transition-all ${capturedCount === totalCritical ? "bg-green-500" : capturedCount >= 3 ? "bg-amber-400" : "bg-red-400"}`}
            style={{ width: `${(capturedCount / totalCritical) * 100}%` }}
          />
        </div>
        <span className="text-[10px] font-medium text-gray-400">
          {capturedCount}/{totalCritical} key fields
        </span>
      </div>
      <div className="divide-y divide-gray-50">
        {rows.map(({ label, value, critical }) => (
          <div key={label} className="flex items-baseline gap-2 px-3 py-1">
            <span className="w-28 flex-shrink-0 text-[10px] font-medium text-gray-400">{label}</span>
            {value ? (
              <span className={`text-xs font-medium ${txType === "credit" && label === "Type" ? "text-green-600" : txType === "debit" && label === "Type" ? "text-red-600" : "text-gray-800"}`}>
                {value}
              </span>
            ) : (
              <span className={`text-xs ${critical ? "italic text-red-400" : "text-gray-300"}`}>
                {critical ? "not captured" : "—"}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
