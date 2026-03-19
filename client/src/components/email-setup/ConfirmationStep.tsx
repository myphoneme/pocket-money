import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import type { EmailSetupState } from "../../hooks/useEmailSetup";

interface ConfirmationStepProps {
  state: EmailSetupState;
  userEmail: string;
  onSave: () => void;
  isSaving: boolean;
  isSuccess: boolean;
}

export function ConfirmationStep({
  state,
  userEmail,
  onSave,
  isSaving,
  isSuccess,
}: ConfirmationStepProps) {
  const readyHeaders = state.headers.filter((h) => h.status === "done");
  const skippedHeaders = state.headers.filter((h) => h.status === "skipped");
  const unprocessedHeaders = state.headers.filter(
    (h) => h.status === "pending" || h.status === "active"
  );

  if (isSuccess) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="mb-2 text-xl font-bold text-gray-900">
          Email Setup Complete!
        </h2>
        <p className="mb-4 max-w-md text-sm text-gray-500">
          PocketMoney is now configured to track your transaction emails.
        </p>
        <div className="mb-8 w-full max-w-sm rounded-xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex items-start gap-3 text-left">
            <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
              <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-medium text-blue-900">
                Processing historical emails...
              </p>
              <p className="mt-1 text-xs text-blue-700">
                We are currently extracting transactions from your sample emails and seting up your account masters.
              </p>
            </div>
          </div>
        </div>
        <a
          href="/app/dashboard"
          className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-orange-600"
        >
          Go to Dashboard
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
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">
          Confirm & Save
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Review your email setup configuration. Once confirmed, PocketMoney
          will start monitoring these email patterns for transactions.
        </p>
      </div>

      <Card>
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <span className="text-sm text-gray-500">Email Account</span>
            <span className="text-sm font-medium text-gray-900">
              {userEmail}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <span className="text-sm text-gray-500">Keywords</span>
            <div className="flex flex-wrap justify-end gap-1.5">
              {state.keywords.map((keyword) => (
                <span
                  key={keyword}
                  className="inline-flex rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-inset ring-orange-200"
                >
                  {keyword}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <span className="text-sm text-gray-500">Headers</span>
            <span className="text-sm font-medium text-gray-900">
              {readyHeaders.length} ready
              {skippedHeaders.length > 0 && (
                <span className="ml-1 text-gray-400">
                  ({skippedHeaders.length} skipped)
                </span>
              )}
              {unprocessedHeaders.length > 0 && (
                <span className="ml-1 text-gray-400">
                  ({unprocessedHeaders.length} unprocessed)
                </span>
              )}
            </span>
          </div>

          <div>
            <p className="mb-3 text-sm font-medium text-gray-700">
              Email Headers
            </p>
            <div className="space-y-2">
              {readyHeaders.map((header) => (
                <div
                  key={`${header.sender}-${header.subject_pattern}`}
                  className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50/50 px-4 py-3"
                >
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-green-100">
                    <svg
                      className="h-3.5 w-3.5 text-green-600"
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
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {header.sender}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {header.subject_pattern}
                    </p>
                  </div>
                  <span className="flex-shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                    Template Ready
                  </span>
                </div>
              ))}

              {skippedHeaders.map((header) => (
                <div
                  key={`${header.sender}-${header.subject_pattern}`}
                  className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3"
                >
                  <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-gray-200">
                    <svg
                      className="h-3.5 w-3.5 text-gray-400"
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
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-400">
                      {header.sender}
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {header.subject_pattern}
                    </p>
                  </div>
                  <span className="flex-shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
                    Skipped
                  </span>
                </div>
              ))}

              {unprocessedHeaders.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-medium text-amber-800">
                    {unprocessedHeaders.length} header{unprocessedHeaders.length !== 1 ? "s" : ""} not processed
                  </p>
                  <p className="mt-1 text-xs text-amber-600">
                    These headers were not reviewed and will not be included.
                    Go back to process them if needed.
                  </p>
                  <ul className="mt-2 space-y-1">
                    {unprocessedHeaders.map((header) => (
                      <li
                        key={`${header.sender}-${header.subject_pattern}`}
                        className="text-xs text-amber-700"
                      >
                        {header.sender} - {header.subject_pattern}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {state.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <Button
        onClick={onSave}
        disabled={readyHeaders.length === 0 || isSaving}
        size="lg"
        className="w-full"
      >
        {isSaving ? (
          <>
            <Spinner size="sm" />
            Saving Configuration...
          </>
        ) : (
          <>
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
            Save & Start Syncing
          </>
        )}
      </Button>
    </div>
  );
}
