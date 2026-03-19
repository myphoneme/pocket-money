import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getCategories, createCategory, updateCategory, deleteCategory } from "../../api";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import type { CategoryMaster } from "../../types/master";

function CategoryRow({ category }: { category: CategoryMaster }) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(category.name);

  const updateMut = useMutation({
    mutationFn: () => updateCategory(category.id, { name: name.trim() || category.name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setIsEditing(false);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () => deleteCategory(category.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });

  const handleCancel = () => {
    setName(category.name);
    setIsEditing(false);
  };

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
      <td className="px-4 py-3">
        {isEditing ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
          />
        ) : (
          <span className="text-sm font-medium text-gray-900">{category.name}</span>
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
                title="Edit category"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Delete category "${category.name}"?`)) {
                    deleteMut.mutate();
                  }
                }}
                disabled={deleteMut.isPending}
                className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Delete category"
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

function AddCategoryForm() {
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");

  const createMut = useMutation({
    mutationFn: () => createCategory({ name: name.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setName("");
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
        Add Category
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-orange-200 bg-orange-50 p-4">
      <div className="flex-1 min-w-[180px]">
        <label className="block text-xs font-semibold text-gray-600 mb-1">Category Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Groceries, Fuel, Rent"
          className="w-full rounded border border-gray-300 px-3 py-1.5 text-sm focus:ring-1 focus:ring-orange-500"
          onKeyDown={(e) => e.key === "Enter" && name.trim() && createMut.mutate()}
        />
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => createMut.mutate()} disabled={!name.trim() || createMut.isPending}>
          {createMut.isPending ? <Spinner size="sm" /> : "Add"}
        </Button>
        <Button variant="outline" size="sm" onClick={() => { setName(""); setIsOpen(false); }}>Cancel</Button>
      </div>
    </div>
  );
}

export function CategoryMastersSection() {
  const { data: categories, isLoading, isError } = useQuery<CategoryMaster[]>({
    queryKey: ["categories"],
    queryFn: getCategories,
  });

  if (isLoading) return <div className="flex justify-center py-8"><Spinner /></div>;
  if (isError) return <p className="py-4 text-sm text-red-500 text-center">Failed to load categories.</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Category Masters</h2>
          <p className="text-sm text-gray-500">
            Global spending categories shared across all users. Used to classify transactions.
          </p>
        </div>
        <span className="shrink-0 pt-1 text-sm text-gray-400">
          {categories?.length || 0} categories
        </span>
      </div>

      <AddCategoryForm />

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Category Name</th>
                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(!categories || categories.length === 0) ? (
                <tr>
                  <td colSpan={2} className="px-4 py-8 text-center text-sm text-gray-400">
                    No categories added yet.
                  </td>
                </tr>
              ) : (
                categories.map((cat) => (
                  <CategoryRow key={cat.id} category={cat} />
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
