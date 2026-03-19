import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getMerchants, createMerchant, updateMerchant, deleteMerchant, getCategories } from "../../api";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import type { MerchantMaster, CategoryMaster } from "../../types/master";

function MerchantRow({
  merchant,
  allCategories,
}: {
  merchant: MerchantMaster;
  allCategories: CategoryMaster[];
}) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [selectedCategoryName, setSelectedCategoryName] = useState(merchant.category_name || "");

  const updateMut = useMutation({
    mutationFn: () => {
      const cat = allCategories.find((c) => c.name === selectedCategoryName);
      return updateMerchant(merchant.id, {
        category_name: selectedCategoryName,
        category_id: cat?.id,
        category: selectedCategoryName, // backward-compat
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["merchants"] });
      setIsEditing(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () => deleteMerchant(merchant.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["merchants"] }),
  });

  const handleCancel = () => {
    setSelectedCategoryName(merchant.category_name || "");
    setIsEditing(false);
  };

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
      <td className="px-4 py-3">
        <span className="text-sm font-medium text-gray-900">{merchant.merchant_name}</span>
      </td>
      <td className="px-4 py-3">
        {isEditing ? (
          <select
            value={selectedCategoryName}
            onChange={(e) => setSelectedCategoryName(e.target.value)}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
          >
            <option value="">— None —</option>
            {allCategories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        ) : (
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {merchant.category_name || "—"}
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex justify-end gap-2">
          {isEditing ? (
            <>
              <Button size="sm" onClick={() => updateMut.mutate()} disabled={updateMut.isPending}>
                {updateMut.isPending ? <Spinner size="sm" /> : "Save"}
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
                title="Edit merchant"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Delete merchant "${merchant.merchant_name}"?`)) {
                    deleteMut.mutate();
                  }
                }}
                disabled={deleteMut.isPending}
                className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Delete merchant"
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

function AddMerchantForm({ allCategories }: { allCategories: CategoryMaster[] }) {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [selectedCategoryName, setSelectedCategoryName] = useState(allCategories[0]?.name || "");

  const createMut = useMutation({
    mutationFn: () => {
      const cat = allCategories.find((c) => c.name === selectedCategoryName);
      return createMerchant({
        merchant_name: name.trim(),
        category_name: selectedCategoryName || undefined,
        category_id: cat?.id,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["merchants"] });
      setName("");
      setSelectedCategoryName(allCategories[0]?.name || "");
      setIsOpen(false);
    },
  });

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 text-sm font-medium text-orange-600 hover:text-orange-700 transition-colors"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Add Merchant
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-orange-200 bg-orange-50 p-4">
      <div className="flex-1 min-w-[180px]">
        <label className="block text-xs font-semibold text-gray-600 mb-1">Merchant Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Westside, D-Mart"
          className="w-full rounded border border-gray-300 px-3 py-1.5 text-sm focus:ring-1 focus:ring-orange-500"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1">Category</label>
        <select
          value={selectedCategoryName}
          onChange={(e) => setSelectedCategoryName(e.target.value)}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm bg-white"
        >
          <option value="">— None —</option>
          {allCategories.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => createMut.mutate()} disabled={!name.trim() || createMut.isPending}>
          {createMut.isPending ? <Spinner size="sm" /> : "Add"}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

export function MerchantMastersSection() {
  const { data: merchants, isLoading } = useQuery<MerchantMaster[]>({
    queryKey: ["merchants"],
    queryFn: getMerchants,
  });

  const { data: categories = [] } = useQuery<CategoryMaster[]>({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  const sortedCategories = [...categories].sort((a, b) => a.name.localeCompare(b.name));

  if (isLoading) return <div className="flex justify-center py-8"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Merchant Masters</h2>
          <p className="text-sm text-gray-500">
            Global merchant → category mappings shared across all users. Used for automatic transaction classification.
          </p>
        </div>
        <span className="shrink-0 pt-1 text-sm text-gray-400">
          {merchants?.length || 0} merchants
        </span>
      </div>

      <AddMerchantForm allCategories={sortedCategories} />

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Merchant</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Category</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(!merchants || merchants.length === 0) ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-gray-400">
                    No merchants mapped yet.
                  </td>
                </tr>
              ) : (
                merchants.map((m) => (
                  <MerchantRow key={m.id} merchant={m} allCategories={sortedCategories} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
