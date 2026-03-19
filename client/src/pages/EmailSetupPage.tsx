import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { searchHeaders, generateTemplate, buildTemplate, confirmTemplate, setupEmail } from "../api";
import type { ConfirmTemplatePayload } from "../api";
import { useAuth } from "../hooks/useAuth";
import { useEmailSetup } from "../hooks/useEmailSetup";
import { Stepper } from "../components/ui/Stepper";
import { Button } from "../components/ui/Button";
import { KeywordStep } from "../components/email-setup/KeywordStep";
import { ProcessHeadersStep } from "../components/email-setup/ProcessHeadersStep";
import { VerificationStep } from "../components/email-setup/VerificationStep";
import { ConfirmationStep } from "../components/email-setup/ConfirmationStep";

const STEPS = [
  { label: "Keywords" },
  { label: "Process" },
  { label: "Verify" },
  { label: "Confirm" },
];

export function EmailSetupPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { state, dispatch, nextStep, prevStep, canProceed } = useEmailSetup();
  const [generatingIndex, setGeneratingIndex] = useState<number | null>(null);
  const [buildingIndex, setBuildingIndex] = useState<number | null>(null);
  const [confirmingIndex, setConfirmingIndex] = useState<number | null>(null);
  const [setupSuccess, setSetupSuccess] = useState(false);

  // Search headers mutation
  const searchMutation = useMutation({
    mutationFn: (keywords: string[]) => searchHeaders(keywords),
    onMutate: () => {
      dispatch({ type: "SET_SEARCHING", isSearching: true });
      dispatch({ type: "SET_ERROR", error: null });
    },
    onSuccess: (results) => {
      const resultsWithStatus = results.map((h: any) => ({
        ...h,
        status: h.template ? "done" : "pending",
      }));
      dispatch({ type: "SET_SEARCH_RESULTS", results: resultsWithStatus });
      if (results.length > 0) {
        nextStep();
      }
    },
    onError: (error: any) => {
      dispatch({ type: "SET_SEARCHING", isSearching: false });
      dispatch({
        type: "SET_ERROR",
        error:
          error?.response?.data?.detail ||
          "Failed to search emails. Please try again.",
      });
    },
  });

  // Generate template mutation
  const templateMutation = useMutation({
    mutationFn: ({
      sender,
      subjectPattern,
      messageIds,
    }: {
      sender: string;
      subjectPattern: string;
      messageIds: string[];
      index: number;
    }) => generateTemplate(sender, subjectPattern, messageIds),
    onMutate: ({ index }) => {
      setGeneratingIndex(index);
      dispatch({ type: "SET_GENERATING_TEMPLATE", isGeneratingTemplate: true });
      dispatch({ type: "SET_ERROR", error: null });
    },
    onSuccess: (template, { index }) => {
      dispatch({ type: "UPDATE_HEADER_TEMPLATE", index, template });
      setGeneratingIndex(null);
      dispatch({
        type: "SET_GENERATING_TEMPLATE",
        isGeneratingTemplate: false,
      });
      // Auto-mark as done after AI template generation
      dispatch({ type: "SET_HEADER_STATUS", index, status: "done" });
    },
    onError: (error: any) => {
      setGeneratingIndex(null);
      dispatch({
        type: "SET_GENERATING_TEMPLATE",
        isGeneratingTemplate: false,
      });
      dispatch({
        type: "SET_ERROR",
        error:
          error?.response?.data?.detail ||
          "Failed to generate template. Please try again.",
      });
    },
  });

  // Build template mutation (user-edited readable template → regex)
  const buildTemplateMutation = useMutation({
    mutationFn: ({
      readableTemplate,
      sampleEmail,
      sender,
      subjectPattern,
      index,
    }: {
      readableTemplate: string;
      sampleEmail: string;
      sender: string;
      subjectPattern: string;
      index: number;
    }) => buildTemplate(readableTemplate, sampleEmail, sender, subjectPattern),
    onMutate: ({ index }) => {
      setBuildingIndex(index);
      dispatch({ type: "SET_ERROR", error: null });
    },
    onSuccess: (data, { index }) => {
      // data IS the Template object returned directly from the backend
      dispatch({ type: "UPDATE_HEADER_TEMPLATE", index, template: data });
      setBuildingIndex(null);
      // Auto-mark as done after successful template build
      dispatch({ type: "SET_HEADER_STATUS", index, status: "done" });
    },
    onError: (error: any) => {
      setBuildingIndex(null);
      dispatch({
        type: "SET_ERROR",
        error:
          error?.response?.data?.detail ||
          "Failed to build template. Please try again.",
      });
    },
  });

  // Confirm template + save masters mutation
  const confirmTemplateMutation = useMutation({
    mutationFn: ({ payload, index }: { payload: ConfirmTemplatePayload; index: number }) =>
      confirmTemplate(payload),
    onMutate: ({ index }) => {
      setConfirmingIndex(index);
      dispatch({ type: "SET_ERROR", error: null });
    },
    onSuccess: (data, { index }) => {
      dispatch({ type: "UPDATE_HEADER_TEMPLATE", index, template: data.template });
      setConfirmingIndex(null);
      dispatch({ type: "SET_HEADER_STATUS", index, status: "done" });
    },
    onError: (error: any) => {
      setConfirmingIndex(null);
      const detail = error?.response?.data?.detail;
      // Pydantic V2 422 returns detail as an array; extract the first message
      const message = Array.isArray(detail)
        ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ")
        : typeof detail === "string"
        ? detail
        : error?.message || "Failed to confirm template. Please try again.";
      dispatch({ type: "SET_ERROR", error: message });
    },
  });

  // Setup email mutation
  const setupMutation = useMutation({
    mutationFn: setupEmail,
    onMutate: () => {
      dispatch({ type: "SET_ERROR", error: null });
    },
    onSuccess: () => {
      setSetupSuccess(true);
      queryClient.invalidateQueries({ queryKey: ["me"] });
      queryClient.invalidateQueries({ queryKey: ["emailAccounts"] });
    },
    onError: (error: any) => {
      dispatch({
        type: "SET_ERROR",
        error:
          error?.response?.data?.detail ||
          "Failed to save email setup. Please try again.",
      });
    },
  });

  const handleSearch = () => {
    searchMutation.mutate(state.keywords);
  };

  const handleGenerateTemplate = (index: number) => {
    const header = state.headers[index];
    templateMutation.mutate({
      sender: header.sender,
      subjectPattern: header.subject_pattern,
      messageIds: header.message_ids || [],
      index,
    });
  };

  const handleBuildTemplate = (index: number) => {
    const header = state.headers[index];
    if (!header.template?.readable_template || !header.template?.sample_email) return;
    buildTemplateMutation.mutate({
      readableTemplate: header.template.readable_template,
      sampleEmail: header.template.sample_email,
      sender: header.sender,
      subjectPattern: header.subject_pattern,
      index,
    });
  };

  const handleConfirmTemplate = (index: number, mastersData: Omit<ConfirmTemplatePayload, "readable_template" | "sample_email" | "sender" | "subject_pattern">) => {
    const header = state.headers[index];
    if (!header.template?.readable_template) return;
    confirmTemplateMutation.mutate({
      payload: {
        readable_template: header.template.readable_template,
        raw_pattern: header.template.raw_pattern,
        fields: header.template.fields,
        sample_email: header.template.sample_email || "",
        sender: header.sender,
        subject_pattern: header.subject_pattern,
        ...mastersData,
      },
      index,
    });
  };

  const handleSave = () => {
    const readyHeaders = state.headers
      .filter((h) => h.status === "done" && h.template)
      .map(({ status, ...rest }) => rest);
    setupMutation.mutate({
      email: user?.email || "",
      keywords: state.keywords,
      headers: readyHeaders,
    });
  };

  const renderStep = () => {
    switch (state.step) {
      case 0:
        return (
          <KeywordStep
            state={state}
            dispatch={dispatch}
            onSearch={handleSearch}
          />
        );
      case 1:
        return (
          <ProcessHeadersStep
            state={state}
            dispatch={dispatch}
            onGenerateTemplate={handleGenerateTemplate}
            generatingIndex={generatingIndex}
            onBuildTemplate={handleBuildTemplate}
            buildingIndex={buildingIndex}
            onConfirmTemplate={handleConfirmTemplate}
            confirmingIndex={confirmingIndex}
          />
        );
      case 2:
        return (
          <VerificationStep
            state={state}
            onConfirm={nextStep}
            onBack={prevStep}
          />
        );
      case 3:
        return (
          <ConfirmationStep
            state={state}
            userEmail={user?.email || ""}
            onSave={handleSave}
            isSaving={setupMutation.isPending}
            isSuccess={setupSuccess}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Email Setup</h1>
        <p className="mt-1 text-sm text-gray-500">
          Configure PocketMoney to track your transaction emails
        </p>
      </div>

      <Stepper steps={STEPS} currentStep={state.step} />

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        {renderStep()}
      </div>

      {/* Footer navigation — step 1 gets Back + Continue, step 2 gets Back only */}
      {state.step === 1 && !setupSuccess && (
        <div className="mt-6 flex items-center justify-between">
          <Button variant="outline" onClick={prevStep}>
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 17l-5-5m0 0l5-5m-5 5h12"
              />
            </svg>
            Back
          </Button>

          <Button onClick={nextStep} disabled={!canProceed}>
            Review & Confirm
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 7l5 5m0 0l-5 5m5-5H6"
              />
            </svg>
          </Button>
        </div>
      )}

      {state.step > 1 && state.step < 3 && !setupSuccess && (
        <div className="mt-6 flex items-center justify-start">
          <Button variant="outline" onClick={prevStep}>
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 17l-5-5m0 0l5-5m-5 5h12"
              />
            </svg>
            Back
          </Button>
        </div>
      )}

      {state.step === 3 && !setupSuccess && (
        <div className="mt-6 flex items-center justify-start">
          <Button variant="outline" onClick={prevStep}>
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 17l-5-5m0 0l5-5m-5 5h12"
              />
            </svg>
            Back
          </Button>
        </div>
      )}
    </div>
  );
}
