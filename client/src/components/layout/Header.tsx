import { useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { syncEmails } from "../../api";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

const pageTitles: Record<string, string> = {
  "/app/dashboard": "Dashboard",
  "/app/transactions": "Transactions",
  "/app/analytics": "Analytics",
  "/app/email-setup": "Email Setup",
  "/app/settings": "Settings",
};

export function Header() {
  const { pathname } = useLocation();
  const { logout } = useAuth();
  const queryClient = useQueryClient();

  const syncMutation = useMutation({
    mutationFn: syncEmails,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  const title = pageTitles[pathname] || "PocketMoney";

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-6">
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending}
        >
          {syncMutation.isPending ? (
            <>
              <Spinner size="sm" /> Syncing...
            </>
          ) : (
            "Sync Emails"
          )}
        </Button>
        {syncMutation.isSuccess && (
          <span className="text-xs text-green-600">
            {syncMutation.data.synced_count} synced
          </span>
        )}
        <button
          onClick={logout}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
