import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { useQuery } from "@tanstack/react-query";
import { previewSync } from "../../api";
import type { EmailSetupState } from "../../hooks/useEmailSetup";

interface VerificationStepProps {
    state: EmailSetupState;
    onConfirm: () => void;
    onBack: () => void;
}

export function VerificationStep({
    state,
    onConfirm,
    onBack,
}: VerificationStepProps) {
    const readyHeaders = state.headers.filter((h) => h.status === "done" && h.template);

    const { data: previews, isLoading, error } = useQuery({
        queryKey: ["preview-sync", readyHeaders.map(h => h.sender + h.subject_pattern)],
        queryFn: () => previewSync(readyHeaders),
        enabled: readyHeaders.length > 0,
    });

    const formatDate = (dateStr: string) => {
        try {
            return new Intl.DateTimeFormat('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            }).format(new Date(dateStr));
        } catch (e) {
            return dateStr;
        }
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(amount);
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-12">
                <Spinner size="lg" />
                <p className="mt-4 text-sm text-gray-500">Parsing matching emails...</p>
            </div>
        );
    }

    if (error) {
        return (
            <Card className="border-red-100 bg-red-50 p-6 text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                    ⚠️
                </div>
                <p className="text-sm font-medium text-red-900">Failed to preview transactions</p>
                <p className="mt-1 text-xs text-red-600">{(error as any)?.message}</p>
                <Button variant="outline" size="sm" onClick={onBack} className="mt-4">
                    Go Back
                </Button>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-lg font-semibold text-gray-900">
                    Verify Transactions
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                    We've parsed matching emails using your templates. Please verify the data points below.
                </p>
            </div>

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Date & Time</th>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Bank / Acc</th>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Party / Merchant</th>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Amount</th>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Category</th>
                                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Balance</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 bg-white">
                            {previews?.map((tx: any, idx: number) => (
                                <tr key={idx} className="hover:bg-gray-50">
                                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-900">
                                        {formatDate(tx.date_time)}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-900">
                                        <div className="font-medium">{tx.bank_name}</div>
                                        <div className="text-gray-500">{tx.account_no} ({tx.account_type})</div>
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-900">
                                        <div className="font-medium">{tx.merchant}</div>
                                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium ${tx.type === 'debit' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                                            {tx.type}
                                        </span>
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-xs font-bold text-gray-900">
                                        {formatCurrency(tx.amount)}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-gray-900">
                                        <span className="rounded bg-gray-100 px-2 py-1">{tx.category}</span>
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">
                                        {tx.net_balance ? formatCurrency(tx.net_balance) : '-'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            <div className="flex gap-3">
                <Button variant="outline" onClick={onBack} className="flex-1">
                    Back
                </Button>
                <Button onClick={onConfirm} className="flex-[2]">
                    Looks Correct - Save Setup
                </Button>
            </div>
        </div>
    );
}
