import { useState, type KeyboardEvent, type Dispatch } from "react";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import type { Action, EmailSetupState } from "../../hooks/useEmailSetup";

interface KeywordStepProps {
  state: EmailSetupState;
  dispatch: Dispatch<Action>;
  onSearch: () => void;
}

export function KeywordStep({ state, dispatch, onSearch }: KeywordStepProps) {
  const [inputValue, setInputValue] = useState("");

  const addKeywords = (raw: string) => {
    const newKeywords = raw
      .split(",")
      .map((k) => k.trim())
      .filter((k) => k.length > 0 && !state.keywords.includes(k));

    if (newKeywords.length > 0) {
      dispatch({
        type: "SET_KEYWORDS",
        keywords: [...state.keywords, ...newKeywords],
      });
    }
    setInputValue("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addKeywords(inputValue);
    }
  };

  const removeKeyword = (keyword: string) => {
    dispatch({
      type: "SET_KEYWORDS",
      keywords: state.keywords.filter((k) => k !== keyword),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">
          Search Your Email
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Enter keywords to find transaction alert emails in your Gmail inbox.
          We'll discover the email patterns you receive.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex gap-3">
          <div className="flex-1">
            <Input
              placeholder="Enter keywords like 'transaction alert', 'debit', 'credit card'"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => addKeywords(inputValue)}
            disabled={inputValue.trim().length === 0}
          >
            Add
          </Button>
        </div>
        <p className="text-xs text-gray-400">
          Separate multiple keywords with commas, or press Enter to add
        </p>
      </div>

      {state.keywords.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-gray-700">
            Keywords ({state.keywords.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {state.keywords.map((keyword) => (
              <span
                key={keyword}
                className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-sm font-medium text-orange-700 ring-1 ring-inset ring-orange-200"
              >
                {keyword}
                <button
                  onClick={() => removeKeyword(keyword)}
                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-orange-400 hover:bg-orange-200 hover:text-orange-600"
                  aria-label={`Remove ${keyword}`}
                >
                  <svg
                    className="h-3 w-3"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M3 3l6 6M9 3l-6 6" />
                  </svg>
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2">
        <Button
          onClick={onSearch}
          disabled={state.keywords.length === 0 || state.isSearching}
          size="lg"
          className="w-full"
        >
          {state.isSearching ? (
            <>
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Searching Gmail...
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
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              Search Gmail
            </>
          )}
        </Button>
      </div>

      {state.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {state.error}
        </div>
      )}
    </div>
  );
}
