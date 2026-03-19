import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { SummaryCards } from "../components/dashboard/SummaryCards";
import { AccountBalanceCards } from "../components/dashboard/AccountBalanceCards";
import { RecentTransactions } from "../components/dashboard/RecentTransactions";
import { QuickStats } from "../components/dashboard/QuickStats";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (user && !user.has_email_setup) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="max-w-md text-center">
          <div className="mb-4 text-4xl">✉️</div>
          <h2 className="mb-2 text-xl font-bold text-gray-900">
            Set Up Email Tracking
          </h2>
          <p className="mb-6 text-sm text-gray-500">
            Connect your Gmail account and configure transaction alert parsing
            to start tracking your finances.
          </p>
          <Button onClick={() => navigate("/app/email-setup")}>
            Get Started
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SummaryCards />
      <AccountBalanceCards />
      <div className="grid gap-6 lg:grid-cols-2">
        <RecentTransactions />
        <QuickStats />
      </div>
    </div>
  );
}
