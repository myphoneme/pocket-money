import { useReducer, useMemo } from "react";
import type { EmailHeader } from "../types/email";

interface EmailSetupState {
  step: number;
  keywords: string[];
  headers: EmailHeader[];
  activeHeaderIndex: number | null;
  isSearching: boolean;
  isGeneratingTemplate: boolean;
  error: string | null;
}

type Action =
  | { type: "SET_STEP"; step: number }
  | { type: "SET_KEYWORDS"; keywords: string[] }
  | { type: "SET_SEARCHING"; isSearching: boolean }
  | { type: "SET_SEARCH_RESULTS"; results: EmailHeader[] }
  | { type: "SET_ACTIVE_HEADER"; index: number | null }
  | { type: "SET_HEADER_STATUS"; index: number; status: "pending" | "done" | "skipped" }
  | { type: "UPDATE_HEADER_TEMPLATE"; index: number; template: EmailHeader["template"] }
  | { type: "SET_GENERATING_TEMPLATE"; isGeneratingTemplate: boolean }
  | { type: "SET_ERROR"; error: string | null }
  | { type: "UPDATE_READABLE_TEMPLATE"; index: number; readableTemplate: string }
  | { type: "RESET" };

const initialState: EmailSetupState = {
  step: 0,
  keywords: [],
  headers: [],
  activeHeaderIndex: null,
  isSearching: false,
  isGeneratingTemplate: false,
  error: null,
};

function reducer(state: EmailSetupState, action: Action): EmailSetupState {
  switch (action.type) {
    case "SET_STEP":
      return { ...state, step: action.step, error: null };
    case "SET_KEYWORDS":
      return { ...state, keywords: action.keywords };
    case "SET_SEARCHING":
      return { ...state, isSearching: action.isSearching };
    case "SET_SEARCH_RESULTS":
      return {
        ...state,
        headers: action.results.map((h) => ({ ...h, status: "pending" as const })),
        isSearching: false,
      };
    case "SET_ACTIVE_HEADER": {
      const headers = [...state.headers];
      // Collapse previously active header
      if (state.activeHeaderIndex !== null) {
        const prev = headers[state.activeHeaderIndex];
        headers[state.activeHeaderIndex] = {
          ...prev,
          status: prev.template ? "done" : "pending",
        };
      }
      // Expand new header
      if (action.index !== null) {
        headers[action.index] = { ...headers[action.index], status: "active" };
      }
      return { ...state, headers, activeHeaderIndex: action.index };
    }
    case "SET_HEADER_STATUS": {
      const headers = state.headers.map((h, i) =>
        i === action.index ? { ...h, status: action.status } : h
      );
      return {
        ...state,
        headers,
        activeHeaderIndex:
          state.activeHeaderIndex === action.index
            ? null
            : state.activeHeaderIndex,
      };
    }
    case "UPDATE_HEADER_TEMPLATE": {
      const headers = state.headers.map((h, i) =>
        i === action.index ? { ...h, template: action.template } : h
      );
      return { ...state, headers };
    }
    case "SET_GENERATING_TEMPLATE":
      return { ...state, isGeneratingTemplate: action.isGeneratingTemplate };
    case "UPDATE_READABLE_TEMPLATE": {
      const headers = state.headers.map((h, i) => {
        if (i !== action.index || !h.template) return h;
        return {
          ...h,
          template: {
            ...h.template,
            readable_template: action.readableTemplate,
          },
        };
      });
      return { ...state, headers };
    }
    case "SET_ERROR":
      return { ...state, error: action.error };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

export function useEmailSetup() {
  const [state, dispatch] = useReducer(reducer, initialState);

  const nextStep = () => {
    if (state.step < 3) {
      dispatch({ type: "SET_STEP", step: state.step + 1 });
    }
  };

  const prevStep = () => {
    if (state.step > 0) {
      dispatch({ type: "SET_STEP", step: state.step - 1 });
    }
  };

  const canProceed = useMemo(() => {
    switch (state.step) {
      case 0:
        return state.keywords.length > 0 && !state.isSearching;
      case 1:
        return state.headers.some((h) => h.status === "done");
      case 2:
        return true;
      case 3:
        return true;
      default:
        return false;
    }
  }, [state]);

  return { state, dispatch, nextStep, prevStep, canProceed };
}

export type { EmailSetupState, Action };
