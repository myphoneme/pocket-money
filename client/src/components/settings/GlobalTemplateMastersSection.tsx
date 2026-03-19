import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getGlobalTemplates, updateGlobalTemplate, deleteGlobalTemplate } from "../../api";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";
import { Input } from "../ui/Input";

function GlobalTemplateRow({ template }: { template: any }) {
    const queryClient = useQueryClient();
    const [isEditing, setIsEditing] = useState(false);
    const [sender, setSender] = useState(template.sender);
    const [subject, setSubject] = useState(template.subject_pattern);
    const [regex, setRegex] = useState(template.template?.raw_pattern || "");

    const updateMut = useMutation({
        mutationFn: (updates: any) => updateGlobalTemplate(template._id, updates),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["global-templates"] });
            setIsEditing(false);
        },
    });

    const deleteMut = useMutation({
        mutationFn: () => deleteGlobalTemplate(template._id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["global-templates"] });
        },
    });

    const handleCancel = () => {
        setSender(template.sender);
        setSubject(template.subject_pattern);
        setRegex(template.template?.raw_pattern || "");
        setIsEditing(false);
    };

    return (
        <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
            <td className="px-4 py-3">
                {isEditing ? (
                    <div className="space-y-2">
                        <input
                            value={sender}
                            onChange={(e) => setSender(e.target.value)}
                            placeholder="Sender"
                            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
                        />
                        <input
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Subject Pattern"
                            className="w-full rounded border border-gray-300 px-2 py-1 text-sm focus:ring-1 focus:ring-orange-500"
                        />
                    </div>
                ) : (
                    <div className="flex flex-col">
                        <span className="text-sm font-semibold text-gray-900">{template.sender}</span>
                        <span className="text-xs text-gray-500 truncate max-w-xs">{template.subject_pattern}</span>
                        <span className="mt-1 inline-flex w-fit items-center rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 uppercase">
                            Global
                        </span>
                    </div>
                )}
            </td>
            <td className="px-4 py-3">
                {isEditing ? (
                    <textarea
                        value={regex}
                        onChange={(e) => setRegex(e.target.value)}
                        rows={2}
                        className="w-full rounded border border-gray-300 px-2 py-1 font-mono text-xs focus:ring-1 focus:ring-orange-500"
                    />
                ) : (
                    <code className="rounded bg-gray-50 px-2 py-1 text-[10px] text-gray-600 font-mono break-all block max-w-md">
                        {template.template?.raw_pattern}
                    </code>
                )}
            </td>
            <td className="px-4 py-3 text-right">
                <div className="flex justify-end gap-2">
                    {isEditing ? (
                        <>
                            <Button
                                size="sm"
                                onClick={() => updateMut.mutate({
                                    sender,
                                    subject_pattern: subject,
                                    template: { ...template.template, raw_pattern: regex }
                                })}
                                disabled={updateMut.isPending}
                            >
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
                                title="Edit pattern"
                            >
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                            </button>
                            <button
                                onClick={() => {
                                    if (window.confirm("Delete this global email pattern? This will affect all future syncs.")) {
                                        deleteMut.mutate();
                                    }
                                }}
                                disabled={deleteMut.isPending}
                                className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Delete pattern"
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

function AddGlobalTemplateForm() {
    const queryClient = useQueryClient();
    const [isOpen, setIsOpen] = useState(false);
    const [sender, setSender] = useState("");
    const [subject, setSubject] = useState("");
    const [regex, setRegex] = useState("");

    const createMut = useMutation({
        mutationFn: (payload: any) => import("../../api").then(api => api.updateGlobalTemplate("new", payload)),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["global-templates"] });
            setSender("");
            setSubject("");
            setRegex("");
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
                Add Global Pattern
            </button>
        );
    }

    return (
        <div className="space-y-4 rounded-lg border border-orange-200 bg-orange-50 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Input
                    label="Email Sender"
                    placeholder="e.g. alerts@bank.com"
                    value={sender}
                    onChange={(e) => setSender(e.target.value)}
                />
                <Input
                    label="Subject Pattern"
                    placeholder="e.g. Transaction Alert"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                />
            </div>
            <Input
                label="Regex Pattern"
                placeholder="e.g. Paid (?P<amount>\d+) to (?P<merchant>.*)"
                value={regex}
                onChange={(e) => setRegex(e.target.value)}
            />
            <div className="flex gap-2">
                <Button size="sm" onClick={() => createMut.mutate({
                    sender,
                    subject_pattern: subject,
                    template: { raw_pattern: regex, fields: [] }
                })} disabled={!sender || !regex || createMut.isPending}>
                    {createMut.isPending ? <Spinner size="sm" /> : "Add Pattern"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setIsOpen(false)}>Cancel</Button>
            </div>
        </div>
    );
}

export function GlobalTemplateMastersSection() {
    const { data: templates, isLoading, isError } = useQuery<any[]>({
        queryKey: ["global-templates"],
        queryFn: getGlobalTemplates,
    });

    if (isLoading) return <div className="flex justify-center py-8"><Spinner /></div>;
    if (isError) return <p className="py-4 text-sm text-red-500 text-center">Failed to load templates.</p>;

    return (
        <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h2 className="text-lg font-semibold text-gray-900">Email Patterns (Global Masters)</h2>
                    <p className="text-sm text-gray-500">
                        Global regex patterns used to extract transaction data from emails.
                    </p>
                </div>
                <span className="shrink-0 pt-1 text-sm text-gray-400">
                    {templates?.length || 0} patterns
                </span>
            </div>

            <AddGlobalTemplateForm />

            <Card className="overflow-hidden p-0">
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-gray-50 border-b border-gray-200">
                                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Email Identity</th>
                                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Regex Logic</th>
                                <th className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(!templates || templates.length === 0) ? (
                                <tr>
                                    <td colSpan={3} className="px-4 py-8 text-center text-sm text-gray-400">
                                        No global patterns found.
                                    </td>
                                </tr>
                            ) : (
                                templates.map((t) => (
                                    <GlobalTemplateRow key={t._id} template={t} />
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <p className="text-[10px] text-gray-400 italic">
                * Caution: Editing these patterns affects transaction extraction for all synced emails matching these headers.
            </p>
        </div>
    );
}
