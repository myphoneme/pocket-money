import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "../api/client";
import { extractFields } from "../utils/templateUtils";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";

// ── Types ─────────────────────────────────────────────────────────────────────

interface TemplateDoc {
  _id: string;
  sender: string;
  subject_pattern: string;
  template: {
    raw_pattern: string;
    readable_template?: string;
    fields?: { name: string; pattern: string }[];
    sample_parsed?: Record<string, string>;
  };
  created_at?: string;
  updated_at?: string;
}

interface TemplatePreview {
  raw_pattern: string;
  readable_template?: string;
  fields?: { name: string; pattern: string }[];
  sample_parsed?: Record<string, string>;
}

interface GenerateResult {
  synced_count: number;
  skipped: number;
  errors: string[];
}

// ── API helpers ───────────────────────────────────────────────────────────────

async function fetchTemplates(): Promise<TemplateDoc[]> {
  const { data } = await apiClient.get("/api/global-templates");
  return data;
}

async function previewFromText(payload: {
  sender: string;
  subject_pattern: string;
  email_body: string;
  readable_template?: string;
}): Promise<TemplatePreview> {
  const { data } = await apiClient.post("/api/global-templates/preview", payload);
  return data;
}

async function submitTemplate(payload: {
  sender: string;
  subject_pattern: string;
  email_body: string;
  readable_template: string;
}): Promise<TemplateDoc> {
  const { data } = await apiClient.post("/api/global-templates/from-text", payload);
  return data;
}

async function generateTransactions(templateId: string): Promise<GenerateResult> {
  const { data } = await apiClient.post(
    `/api/global-templates/${templateId}/generate-transactions`
  );
  return data;
}

async function deleteTemplate(templateId: string): Promise<void> {
  await apiClient.delete(`/api/global-templates/${templateId}`);
}

// ── Available field names reference ──────────────────────────────────────────

const FIELD_REFERENCE = [
  { name: "amount",         desc: "Transaction amount" },
  { name: "date",           desc: "Transaction date/time" },
  { name: "account_no",     desc: "Masked account/card no. (e.g. XX5000)" },
  { name: "merchant",       desc: "Payee / merchant name" },
  { name: "type",           desc: "debit / credit" },
  { name: "net_balance",    desc: "Available balance after transaction" },
  { name: "bank_name",      desc: "Bank name" },
  { name: "transaction_id", desc: "UTR / reference number" },
  { name: "opening_balance",desc: "Balance before transaction" },
  { name: "available_limit",desc: "Available credit limit" },
];

// ── Generate Form ─────────────────────────────────────────────────────────────

type FormPhase = "idle" | "generating" | "preview" | "submitting" | "saved";

function GenerateTemplateForm({ onSuccess }: { onSuccess: () => void }) {
  const [sender, setSender]         = useState("");
  const [subject, setSubject]       = useState("");
  const [emailBody, setEmailBody]   = useState("");
  const [phase, setPhase]           = useState<FormPhase>("idle");
  const [readableTemplate, setReadableTemplate] = useState("");
  const [sampleParsed, setSampleParsed]         = useState<Record<string, string>>({});
  const [showFieldRef, setShowFieldRef]         = useState(false);
  const [savedInfo, setSavedInfo]               = useState<{ sender: string; subject: string } | null>(null);

  // Preview (no DB write) — backend gives us the readable template,
  // then we do client-side extraction which uses more flexible patterns
  // (e.g. merchant: .+? instead of a strict character class)
  const previewMut = useMutation({
    mutationFn: previewFromText,
    onSuccess: (result) => {
      const rt = result.readable_template || "";
      setReadableTemplate(rt);
      // Prefer client-side extraction (flexible); fall back to server result
      const clientExtracted = extractFields(rt, emailBody);
      setSampleParsed(
        Object.keys(clientExtracted).length > 0
          ? clientExtracted
          : result.sample_parsed || {}
      );
      setPhase("preview");
    },
    onError: () => setPhase("idle"),
  });

  // Real-time client-side re-extraction whenever readable template or email body changes
  useEffect(() => {
    if (phase !== "preview" || !readableTemplate || !emailBody) return;
    const extracted = extractFields(readableTemplate, emailBody);
    setSampleParsed(extracted);
  }, [readableTemplate, emailBody, phase]);

  // Submit (saves to DB)
  const submitMut = useMutation({
    mutationFn: submitTemplate,
    onSuccess: (result) => {
      setSavedInfo({ sender: result.sender, subject: result.subject_pattern });
      setPhase("saved");
      onSuccess();
    },
    onError: () => setPhase("preview"),
  });

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sender.trim() || !emailBody.trim()) return;
    setPhase("generating");
    setSampleParsed({});
    previewMut.mutate({
      sender: sender.trim(),
      subject_pattern: subject.trim(),
      email_body: emailBody.trim(),
    });
  };

  const handleSubmit = () => {
    if (!readableTemplate.trim()) return;
    setPhase("submitting");
    submitMut.mutate({
      sender: sender.trim(),
      subject_pattern: subject.trim(),
      email_body: emailBody.trim(),
      readable_template: readableTemplate.trim(),
    });
  };

  const handleClear = () => {
    setSender(""); setSubject(""); setEmailBody("");
    setPhase("idle");
    setReadableTemplate(""); setSampleParsed({});
    setSavedInfo(null);
    previewMut.reset(); submitMut.reset();
  };

  const isGenerating = phase === "generating" || previewMut.isPending;
  const isSubmitting = phase === "submitting" || submitMut.isPending;
  const canGenerate  = !!sender.trim() && !!emailBody.trim() && !isGenerating && !isSubmitting;
  const canSubmit    = phase === "preview" && !!readableTemplate.trim();

  return (
    <Card>
      <h2 className="text-base font-semibold text-gray-900 mb-1">
        Generate Template from Email Sample
      </h2>
      <p className="text-xs text-gray-500 mb-4">
        Paste a sample email → generate the template → review &amp; edit → submit to save.
      </p>

      <form onSubmit={handleGenerate} className="space-y-4">
        {/* ── Sender + Subject ── */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Sender Email <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="alerts@icicibank.com"
              disabled={isSubmitting}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-400 focus:outline-none disabled:bg-gray-50"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Subject (Unique Header)
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Transaction Alert"
              disabled={isSubmitting}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-orange-400 focus:ring-1 focus:ring-orange-400 focus:outline-none disabled:bg-gray-50"
            />
          </div>
        </div>

        {/* ── Three columns ── */}
        <div className="grid grid-cols-3 gap-4">

          {/* Col 1: Email body input */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Complete Email Text <span className="text-red-500">*</span>
            </label>
            <textarea
              value={emailBody}
              onChange={(e) => {
                setEmailBody(e.target.value);
                // Reset to idle so user must re-generate after changing body
                if (phase === "preview" || phase === "saved") {
                  setPhase("idle");
                  setReadableTemplate("");
                  setSampleParsed({});
                }
              }}
              rows={12}
              placeholder={"Paste the complete email body here…\n\ne.g.\nDear Customer,\nRs.1,500.00 debited from A/C XX5000\nat AMAZON on 09-Mar-2026.\nAvailable Balance: Rs.45,200.00"}
              disabled={isSubmitting}
              className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-xs font-mono leading-relaxed focus:border-orange-400 focus:ring-1 focus:ring-orange-400 focus:outline-none disabled:bg-gray-50"
              required
            />
          </div>

          {/* Col 2: Editable readable template */}
          <div>
            {/* Header row */}
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-600">
                Editable Template
                {phase === "preview" && (
                  <span className="ml-1 text-[10px] font-normal text-orange-500">
                    — edit <code className="bg-orange-50 px-0.5 rounded">&lt;field&gt;</code> tags · fields update live
                  </span>
                )}
              </label>
              <button
                type="button"
                onClick={() => setShowFieldRef(!showFieldRef)}
                className="text-[10px] text-gray-500 hover:text-gray-700 hover:underline"
              >
                {showFieldRef ? "▲ Hide fields" : "📋 Field names"}
              </button>
            </div>

            {/* Field reference panel */}
            {showFieldRef && (
              <div className="mb-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
                <p className="text-[10px] font-semibold text-blue-700 mb-1.5">
                  Wrap dynamic parts with &lt;field_name&gt;:
                </p>
                <div className="grid grid-cols-1 gap-y-0.5">
                  {FIELD_REFERENCE.map((f) => (
                    <div key={f.name} className="flex items-baseline gap-2">
                      <code
                        className="text-[10px] font-mono text-blue-800 bg-blue-100 px-1 rounded cursor-pointer select-all"
                        onClick={() => {
                          if (phase === "preview") {
                            const tag = `<${f.name}>`;
                            setReadableTemplate((t) => t + tag);
                          }
                        }}
                        title="Click to append to template"
                      >
                        &lt;{f.name}&gt;
                      </code>
                      <span className="text-[9px] text-gray-500">{f.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Editable textarea */}
            <textarea
              value={isGenerating ? "" : readableTemplate}
              onChange={(e) => setReadableTemplate(e.target.value)}
              rows={12}
              readOnly={isGenerating || phase === "idle" || phase === "saved" || isSubmitting}
              placeholder={
                isGenerating
                  ? "Generating…"
                  : phase === "idle"
                  ? "Will appear after generation — then you can edit it"
                  : phase === "saved"
                  ? readableTemplate
                  : "Edit using <field_name> syntax, e.g.\nDear Customer, <amount> <type> from A/C <account_no> at <merchant> on <date>."
              }
              className={`w-full resize-none rounded-lg border px-3 py-2 text-xs font-mono leading-relaxed focus:outline-none transition-colors ${
                phase === "preview"
                  ? "border-orange-300 bg-white focus:border-orange-400 focus:ring-1 focus:ring-orange-400"
                  : phase === "saved"
                  ? "border-green-200 bg-green-50 text-green-900"
                  : "border-gray-200 bg-gray-50 text-gray-500 cursor-default"
              }`}
            />
          </div>

          {/* Col 3: Extracted fields */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Extracted Fields
              {phase === "preview" && Object.keys(sampleParsed).length > 0 && (
                <span className="ml-1.5 text-[10px] font-normal text-green-600">
                  ✓ {Object.keys(sampleParsed).length} matched
                </span>
              )}
            </label>
            <div className="h-[286px] overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs leading-relaxed">
              {isGenerating ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-gray-400">
                  <Spinner />
                  <span>Extracting fields…</span>
                </div>
              ) : Object.keys(sampleParsed).length > 0 ? (
                <table className="w-full">
                  <tbody>
                    {Object.entries(sampleParsed).map(([k, v]) => (
                      <tr key={k} className="border-b border-gray-100 last:border-0">
                        <td className="py-1.5 pr-2 font-semibold text-blue-700 w-2/5 align-top whitespace-nowrap">
                          {k}
                        </td>
                        <td className="py-1.5 text-gray-800 font-mono break-all">
                          {v || <span className="text-gray-400 italic">empty</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="flex h-full items-center justify-center px-4 text-center">
                  <span className="text-gray-400 italic text-[11px] leading-relaxed">
                    {phase === "preview"
                      ? "No fields matched.\nEdit the template and click ↺ Re-extract."
                      : "Extracted values will appear here after generation."}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Error messages ── */}
        {previewMut.isError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            ⚠️ Generation failed:{" "}
            {(previewMut.error as Error)?.message || "Unknown error"}
          </div>
        )}
        {submitMut.isError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            ⚠️ Save failed:{" "}
            {(submitMut.error as Error)?.message || "Unknown error"}
          </div>
        )}

        {/* ── Success message ── */}
        {phase === "saved" && savedInfo && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            ✅ Template saved for <strong>{savedInfo.sender}</strong>
            {savedInfo.subject && (
              <> · <strong>{savedInfo.subject}</strong></>
            )}
          </div>
        )}

        {/* ── Action buttons ── */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Step 1 */}
          <Button
            type="submit"
            disabled={!canGenerate}
            variant={phase === "preview" ? "outline" : "primary"}
          >
            {isGenerating ? (
              <><Spinner size="sm" /><span>Generating…</span></>
            ) : phase === "preview" ? (
              "↺ Re-Generate"
            ) : (
              "① Generate Template"
            )}
          </Button>

          {/* Step 2 — only appears after preview */}
          {(phase === "preview" || phase === "submitting") && (
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit || isSubmitting}
              variant="primary"
            >
              {isSubmitting ? (
                <><Spinner size="sm" /><span>Saving…</span></>
              ) : (
                "② Submit Template"
              )}
            </Button>
          )}

          {phase === "saved" && (
            <Button type="button" variant="primary" onClick={handleClear}>
              + Add Another Template
            </Button>
          )}

          <Button type="button" variant="outline" onClick={handleClear}>
            Clear
          </Button>

          {phase === "preview" && (
            <span className="text-xs text-gray-500 italic">
              Review &amp; edit the template, then click "② Submit Template" to save.
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

// ── Template Table Row ────────────────────────────────────────────────────────

function TemplateRow({ tmpl }: { tmpl: TemplateDoc }) {
  const queryClient = useQueryClient();
  const [result, setResult] = useState<GenerateResult | null>(null);

  const genMut = useMutation({
    mutationFn: () => generateTransactions(tmpl._id),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });

  const delMut = useMutation({
    mutationFn: () => deleteTemplate(tmpl._id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["globalTemplates"] }),
  });

  const rawPattern = tmpl.template?.raw_pattern || "";
  const truncatedRegex =
    rawPattern.length > 80 ? rawPattern.slice(0, 80) + "…" : rawPattern;

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
      {/* Template ID */}
      <td className="px-4 py-3">
        <span className="font-mono text-[10px] text-gray-400" title={tmpl._id}>
          {tmpl._id.slice(-8).toUpperCase()}
        </span>
      </td>

      {/* Sender */}
      <td className="px-4 py-3">
        <span className="text-sm font-medium text-gray-900">{tmpl.sender}</span>
      </td>

      {/* Subject */}
      <td className="px-4 py-3">
        <span className="text-sm text-gray-600">
          {tmpl.subject_pattern || <em className="text-gray-400">Any</em>}
        </span>
      </td>

      {/* Readable template (preferred) or regex */}
      <td className="px-4 py-3 max-w-xs">
        {tmpl.template?.readable_template ? (
          <span
            className="text-[10px] text-gray-600 font-mono cursor-help leading-relaxed"
            title={tmpl.template.readable_template}
          >
            {tmpl.template.readable_template.length > 80
              ? tmpl.template.readable_template.slice(0, 80) + "…"
              : tmpl.template.readable_template}
          </span>
        ) : (
          <span
            className="font-mono text-[10px] text-gray-400 cursor-help"
            title={rawPattern}
          >
            {truncatedRegex || "—"}
          </span>
        )}
      </td>

      {/* Actions */}
      <td className="px-4 py-3">
        <div className="flex items-center gap-2 justify-end">
          {genMut.isPending ? (
            <div className="flex items-center gap-1.5 text-xs text-orange-600">
              <Spinner size="sm" />
              Processing…
            </div>
          ) : result ? (
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full cursor-pointer ${
                result.errors.length > 0
                  ? "bg-red-50 text-red-700"
                  : "bg-green-50 text-green-700"
              }`}
              title={result.errors.join("\n") || undefined}
              onClick={() => setResult(null)}
            >
              {result.errors.length > 0
                ? `⚠ ${result.errors.length} error(s)`
                : `✓ ${result.synced_count} saved · ${result.skipped} skipped`}
            </span>
          ) : (
            <button
              onClick={() => genMut.mutate()}
              disabled={delMut.isPending}
              className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50 transition-colors"
              title="Fetch all matching Gmail emails and create transaction records"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Generate Transactions
            </button>
          )}

          {/* Delete */}
          <button
            onClick={() => {
              if (window.confirm(`Delete template for "${tmpl.sender}"?`)) {
                delMut.mutate();
              }
            }}
            disabled={delMut.isPending || genMut.isPending}
            className="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Delete template"
          >
            {delMut.isPending ? (
              <Spinner size="sm" />
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            )}
          </button>
        </div>
      </td>
    </tr>
  );
}

// ── Template Master Table ─────────────────────────────────────────────────────

function TemplateMasterTable() {
  const { data: templates, isLoading, isError } = useQuery<TemplateDoc[]>({
    queryKey: ["globalTemplates"],
    queryFn: fetchTemplates,
  });

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Template Master Table</h2>
          <p className="text-xs text-gray-500">
            Saved templates. Click "Generate Transactions" to process all matching Gmail emails.
          </p>
        </div>
        <span className="text-sm text-gray-400">
          {templates?.length || 0} template{templates?.length !== 1 ? "s" : ""}
        </span>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : isError ? (
        <p className="py-8 text-center text-sm text-red-500">Failed to load templates.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 w-24">
                  ID
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Sender Email
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Subject
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Template
                </th>
                <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {!templates || templates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-gray-400">
                    No templates yet. Generate your first template above.
                  </td>
                </tr>
              ) : (
                templates.map((tmpl) => (
                  <TemplateRow key={tmpl._id} tmpl={tmpl} />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function ManualSetupPage() {
  const queryClient = useQueryClient();

  const handleTemplateGenerated = () => {
    queryClient.invalidateQueries({ queryKey: ["globalTemplates"] });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Manual Template Setup</h1>
        <p className="mt-1 text-sm text-gray-500">
          Paste a sample bank alert email to auto-generate a regex template, review and edit it,
          then use it to pull all matching transactions from your Gmail inbox.
        </p>
      </div>

      {/* How it works */}
      <div className="flex gap-4 text-sm">
        {[
          { step: "1", label: "Paste Email",          desc: "Enter sender, subject and a sample email body" },
          { step: "2", label: "Generate & Edit",      desc: "AI extracts amount, merchant, date — edit if needed" },
          { step: "3", label: "Submit Template",      desc: "Save the reviewed template to the master table" },
          { step: "4", label: "Generate Transactions",desc: "Fetch all matching Gmail emails and create records" },
        ].map((s) => (
          <div
            key={s.step}
            className="flex-1 rounded-lg border border-gray-100 bg-gray-50 px-4 py-3 flex items-start gap-3"
          >
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-600">
              {s.step}
            </span>
            <div>
              <p className="font-semibold text-gray-800">{s.label}</p>
              <p className="text-xs text-gray-500">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Form */}
      <GenerateTemplateForm onSuccess={handleTemplateGenerated} />

      {/* Table */}
      <TemplateMasterTable />
    </div>
  );
}
