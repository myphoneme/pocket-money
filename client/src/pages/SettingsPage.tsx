import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAccounts } from "../hooks/useAccounts";
import type { EmailAccount } from "../types/email";
import { PageSpinner } from "../components/ui/Spinner";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { AccountCard } from "../components/settings/AccountCard";
import { TemplateEditor } from "../components/settings/TemplateEditor";
import { AccountMastersSection } from "../components/settings/AccountMastersSection";
import { MerchantMastersSection } from "../components/settings/MerchantMastersSection";
import { CategoryMastersSection } from "../components/settings/CategoryMastersSection";
import { GlobalTemplateMastersSection } from "../components/settings/GlobalTemplateMastersSection";

type Tab = "emails" | "accounts" | "merchants" | "categories" | "patterns";

export function SettingsPage() {
  const { data: accounts, isLoading } = useAccounts();
  const navigate = useNavigate();
  const [viewAccount, setViewAccount] = useState<EmailAccount | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("emails");

  if (isLoading) return <PageSpinner />;

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: "emails", label: "Email Sync", icon: "✉️" },
    { id: "accounts", label: "Bank Accounts", icon: "🏦" },
    { id: "merchants", label: "Merchants", icon: "🏪" },
    { id: "categories", label: "Categories", icon: "🏷️" },
    { id: "patterns", label: "Email Patterns", icon: "📧" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Settings</h2>
        <p className="text-sm text-gray-500">
          Manage your accounts, merchants, and transaction categories
        </p>
      </div>

      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex items-center gap-2 whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium
                ${activeTab === tab.id
                  ? "border-orange-500 text-orange-600"
                  : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                }
              `}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="mt-6">
        {activeTab === "emails" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-gray-900">Email Sources</h3>
              <Button onClick={() => navigate("/app/email-setup")}>
                Add Email Source
              </Button>
            </div>
            {!accounts || accounts.length === 0 ? (
              <EmptyState
                icon="✉️"
                title="No email accounts configured"
                description="Set up your first email account to start tracking transactions."
                action={
                  <Button onClick={() => navigate("/app/email-setup")}>
                    Set Up Email
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {accounts.map((account) => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    onViewTemplates={setViewAccount}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "accounts" && <AccountMastersSection />}
        {activeTab === "merchants" && <MerchantMastersSection />}
        {activeTab === "categories" && <CategoryMastersSection />}
        {activeTab === "patterns" && <GlobalTemplateMastersSection />}
      </div>

      <TemplateEditor
        account={viewAccount}
        open={!!viewAccount}
        onClose={() => setViewAccount(null)}
      />
    </div>
  );
}
