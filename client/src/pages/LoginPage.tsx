import { Navigate } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { GoogleLoginButton } from "../components/auth/GoogleLoginButton";
import { useAuth } from "../hooks/useAuth";
import { GOOGLE_CLIENT_ID } from "../utils/constants";

export function LoginPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="w-full max-w-md px-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-500 text-3xl font-bold text-white shadow-md">
              $
            </div>
            <h1 className="mb-2 text-2xl font-bold text-gray-900">
              PocketMoney
            </h1>
            <p className="text-sm text-gray-500">
              Track your bank transactions from email alerts
            </p>
          </div>

          <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <GoogleLoginButton />
          </GoogleOAuthProvider>

          <p className="mt-6 text-center text-xs text-gray-400">
            We'll access your Gmail to read transaction alert emails.
            <br />
            Your data stays private and secure.
          </p>
        </div>
      </div>
    </div>
  );
}
