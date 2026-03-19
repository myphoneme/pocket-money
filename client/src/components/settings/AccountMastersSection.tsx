import { useState } from "react";
import { useAccountMasters, useUpdateAccountMaster, useDeleteAccountMaster } from "../../hooks/useAccountMasters";
import type { AccountMaster, AccountMasterUpdate } from "../../types/account";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

const ACCOUNT_TYPES = [
  { value: "", label: "Not set" },
  { value: "Savings", label: "Savings" },
  { value: "Current", label: "Current" },
  { value: "Credit Card", label: "Credit Card" },
];

function AccountMasterRow({ account }: { account: AccountMaster }) {
  const [isEditing, setIsEditing] = useState(false);
  const [edits, setEdits] = useState<AccountMasterUpdate>({
    account_name: account.account_name || "",
    typeofaccount: account.typeofaccount || "",
    opening_balance: account.opening_balance,
  });

  const updateMutation = useUpdateAccountMaster();
  const deleteMut = useDeleteAccountMaster();

  const handleSave = () => {
    updateMutation.mutate(
      { id: account.id, updates: edits },
      { onSuccess: () => setIsEditing(false) }
    );
  };

  const handleCancel = () => {
    setEdits({
      account_name: account.account_name || "",
      typeofaccount: account.typeofaccount || "",
      opening_balance: account.opening_balance,
    });
    setIsEditing(false);
  };

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
      <td className="px-4 py-3">
        <div className="flex flex-col">
          <span className="font-mono text-sm font-semibold text-gray-900">
            {account.account_no}
          </span>
          {account.bank_name && (
            <span className="text-[10px] text-gray-400 uppercase tracking-wider">
              {account.bank_name}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3">
        {isEditing ? (
          <input
            type="text"
            value={edits.account_name || ""}
            onChange={(e) => setEdits((p) => ({ ...p, account_name: e.target.value }))}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
            placeholder="Account Name"
          />
        ) : (
          <span className="text-sm text-gray-600">{account.account_name || "-"}</span>
        )}
      </td>
      <td className="px-4 py-3">
        {isEditing ? (
          <select
            value={edits.typeofaccount || ""}
            onChange={(e) => setEdits((p) => ({ ...p, typeofaccount: e.target.value }))}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
          >
            {ACCOUNT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800">
            {account.typeofaccount || "N/A"}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        {isEditing ? (
          <input
            type="number"
            value={edits.opening_balance || 0}
            onChange={(e) => setEdits((p) => ({ ...p, opening_balance: parseFloat(e.target.value) || 0 }))}
            className="w-24 rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
          />
        ) : (
          <span className="text-sm text-gray-600 font-medium">
            ₹{account.opening_balance?.toLocaleString() || "0"}
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex justify-end gap-2">
          {isEditing ? (
            <>
              <Button size="sm" onClick={handleSave} disabled={updateMutation.isPending}>
                {updateMutation.isPending ? <Spinner size="sm" /> : "Save"}
              </Button>
              <Button variant="outline" size="sm" onClick={handleCancel}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <button
                onClick={() => setIsEditing(true)}
                className="p-1 rounded text-gray-400 hover:text-orange-600 hover:bg-orange-50 transition-colors"
                title="Edit account"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Delete bank account ${account.account_no}?`)) {
                    deleteMut.mutate(account.id);
                  }
                }}
                disabled={deleteMut.isPending}
                className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Delete account"
              >
                {deleteMut.isPending ? <Spinner size="sm" /> : (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                )}
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

export function AccountMastersSection() {
  const { data: accounts, isLoading } = useAccountMasters();

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Bank Accounts</h2>
          <p className="text-sm text-gray-500">
            Manage your bank accounts, names, and opening balances.
          </p>
        </div>
        <span className="shrink-0 pt-1 text-sm text-gray-400">
          {accounts?.length || 0} accounts
        </span>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Account No</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Account Name</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Type</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Opening Bal</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(!accounts || accounts.length === 0) ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-400">
                    No bank accounts discovered yet.
                  </td>
                </tr>
              ) : (
                accounts.map((account) => (
                  <AccountMasterRow key={account.id} account={account} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
