import { RefreshCw } from 'lucide-react';

interface DocNumberFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onGenerateNew: () => void;
  isGenerating: boolean;
  showGenerateHighlight?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function DocNumberField({
  id,
  label,
  value,
  onChange,
  onGenerateNew,
  isGenerating,
  showGenerateHighlight = false,
  disabled = false,
  placeholder,
}: DocNumberFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-600 mb-1.5"
      >
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700 disabled:bg-slate-50"
        />
        <button
          type="button"
          onClick={onGenerateNew}
          disabled={isGenerating || disabled}
          className={`h-10 px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
            showGenerateHighlight
              ? 'border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
          <span>Generate Nomor Baru</span>
        </button>
      </div>
    </div>
  );
}
