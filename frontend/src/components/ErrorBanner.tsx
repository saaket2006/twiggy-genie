import { AlertCircle, X } from 'lucide-react';

export function ErrorBanner({
  message,
  onDismiss,
  className = '',
}: {
  message: string;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-3 text-sm text-[#7F1D1D] ${className}`}
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
      <div className="flex-1 leading-snug">{message}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md p-0.5 text-[#991B1B]/70 transition hover:bg-[#FEE2E2] hover:text-[#7F1D1D]"
          aria-label="Dismiss error"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
