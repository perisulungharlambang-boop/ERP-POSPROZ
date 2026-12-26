import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface FeedbackBannerProps {
  type: 'error' | 'success';
  message: string;
  onDismiss?: () => void;
}

export function FeedbackBanner({
  type,
  message,
  onDismiss,
}: FeedbackBannerProps) {
  const isError = type === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm flex items-start gap-3 ${
        isError
          ? 'bg-red-50 border-red-200 text-red-900'
          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
      }`}
    >
      {isError ? (
        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
      )}
      <div className="flex-1 min-w-0 break-words leading-relaxed">
        <div className="font-medium text-xs mb-0.5">
          {isError ? 'Ditolak / Error Database' : 'Berhasil Diproses'}
        </div>
        <div className="font-mono text-xs">{message}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pesan"
          className="text-slate-500 hover:text-slate-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
