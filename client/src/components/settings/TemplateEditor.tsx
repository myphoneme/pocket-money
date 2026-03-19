import type { EmailAccount } from "../../types/email";
import { Modal } from "../ui/Modal";

interface TemplateEditorProps {
  account: EmailAccount | null;
  open: boolean;
  onClose: () => void;
}

export function TemplateEditor({
  account,
  open,
  onClose,
}: TemplateEditorProps) {
  if (!account) return null;

  const headersWithTemplates = account.headers.filter(
    (h) => h.included && h.template
  );

  return (
    <Modal open={open} onClose={onClose} title="Email Templates">
      <div className="max-h-[60vh] space-y-4 overflow-y-auto">
        {headersWithTemplates.length === 0 ? (
          <p className="text-sm text-gray-500">
            No templates configured for this account.
          </p>
        ) : (
          headersWithTemplates.map((header, i) => (
            <div key={i} className="rounded-lg border border-gray-200 p-4">
              <p className="mb-1 text-sm font-medium text-gray-900">
                {header.sender}
              </p>
              <p className="mb-3 text-xs text-gray-500">
                {header.subject_pattern}
              </p>

              <div className="mb-3">
                <p className="mb-1 text-xs font-medium text-gray-500">
                  Pattern
                </p>
                <pre className="overflow-x-auto rounded-md bg-gray-50 p-2 text-xs text-gray-700">
                  {header.template!.raw_pattern}
                </pre>
              </div>

              <div>
                <p className="mb-1 text-xs font-medium text-gray-500">
                  Fields
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {header.template!.fields.map((f) => (
                    <span
                      key={f.name}
                      className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700"
                    >
                      {f.name}
                    </span>
                  ))}
                </div>
              </div>

              {header.template!.sample_parsed && (
                <div className="mt-3">
                  <p className="mb-1 text-xs font-medium text-gray-500">
                    Sample Parse
                  </p>
                  <div className="rounded-md bg-gray-50 p-2">
                    {Object.entries(header.template!.sample_parsed).map(
                      ([key, val]) => (
                        <div key={key} className="flex gap-2 text-xs">
                          <span className="font-medium text-gray-600">
                            {key}:
                          </span>
                          <span className="text-gray-900">{val}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
