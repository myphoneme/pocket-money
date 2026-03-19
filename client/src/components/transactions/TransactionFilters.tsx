import type { TransactionFilters as Filters } from "../../types/transaction";
import { CATEGORIES } from "../../utils/categories";
import { useAccountMasters } from "../../hooks/useAccountMasters";
import { Input, Select } from "../ui/Input";
import { Button } from "../ui/Button";

interface TransactionFiltersProps {
  filters: Filters;
  onChange: (filters: Partial<Filters>) => void;
  onReset: () => void;
}

export function TransactionFilters({
  filters,
  onChange,
  onReset,
}: TransactionFiltersProps) {
  const { data: accounts } = useAccountMasters();

  const accountOptions = [
    { value: "", label: "All Accounts" },
    ...(accounts || []).map((a) => ({
      value: a.account_no,
      label: a.account_name || a.account_no,
    })),
  ];

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Input
        label="From"
        type="date"
        value={filters.start_date || ""}
        onChange={(e) => onChange({ start_date: e.target.value || undefined })}
      />
      <Input
        label="To"
        type="date"
        value={filters.end_date || ""}
        onChange={(e) => onChange({ end_date: e.target.value || undefined })}
      />
      <Select
        label="Type"
        value={filters.type || ""}
        onChange={(e) => onChange({ type: e.target.value || undefined })}
        options={[
          { value: "", label: "All Types" },
          { value: "debit", label: "Debit" },
          { value: "credit", label: "Credit" },
        ]}
      />
      <Select
        label="Category"
        value={filters.category || ""}
        onChange={(e) => onChange({ category: e.target.value || undefined })}
        options={[
          { value: "", label: "All Categories" },
          ...CATEGORIES.map((c) => ({ value: c, label: c })),
        ]}
      />
      <Select
        label="Account"
        value={filters.account_no || ""}
        onChange={(e) => onChange({ account_no: e.target.value || undefined })}
        options={accountOptions}
      />
      <Input
        label="Bank"
        placeholder="Filter by bank"
        value={filters.bank_name || ""}
        onChange={(e) => onChange({ bank_name: e.target.value || undefined })}
      />
      <Button variant="ghost" size="sm" onClick={onReset}>
        Reset
      </Button>
    </div>
  );
}
