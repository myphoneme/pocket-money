import type { EmailAccount } from "../../types/email";
import { formatDateTime } from "../../utils/format";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";

interface AccountCardProps {
  account: EmailAccount;
  onViewTemplates: (account: EmailAccount) => void;
}

export function AccountCard({ account, onViewTemplates }: AccountCardProps) {
  const includedHeaders = account.headers.filter((h) => h.included);

  return (
    <Card>
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            {account.email}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            {includedHeaders.length} headers configured
          </p>
          {account.last_sync_at && (
            <p className="mt-1 text-xs text-gray-400">
              Last synced: {formatDateTime(account.last_sync_at)}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium uppercase text-gray-500">
          Keywords
        </p>
        <div className="flex flex-wrap gap-1.5">
          {account.keywords.map((kw) => (
            <Badge key={kw} color="#ff7200" variant="outline">
              {kw}
            </Badge>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-medium uppercase text-gray-500">
          Headers
        </p>
        <div className="space-y-2">
          {includedHeaders.map((h, i) => (
            <div
              key={i}
              className="rounded-lg bg-gray-50 px-3 py-2 text-sm"
            >
              <p className="font-medium text-gray-900">{h.sender}</p>
              <p className="text-xs text-gray-500">{h.subject_pattern}</p>
            </div>
          ))}
        </div>
      </div>

      <button
        className="mt-4 text-sm font-medium text-orange-500 hover:text-orange-600"
        onClick={() => onViewTemplates(account)}
      >
        View Templates
      </button>
    </Card>
  );
}
