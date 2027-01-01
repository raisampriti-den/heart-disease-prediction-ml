import { useState } from 'react';
import { RefreshCw, Settings2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { getApiBaseUrl, resetApiBaseUrl, setApiBaseUrl } from '../services/cardioApi';
import type { HealthResponse } from '../utils/apiParsers';

interface BackendStatusBannerProps {
  health: HealthResponse | null;
  checking: boolean;
  error: string | null;
  onRefresh: () => void;
  compact?: boolean;
}

export function BackendStatusBanner({
  health,
  checking,
  error,
  onRefresh,
  compact = false,
}: BackendStatusBannerProps) {
  const [editing, setEditing] = useState(false);
  const [draftUrl, setDraftUrl] = useState(() => getApiBaseUrl());
  const currentUrl = getApiBaseUrl();
  const isConnected = Boolean(health && !error);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(draftUrl);
    setEditing(false);
    onRefresh();
  };

  const handleReset = () => {
    const def = resetApiBaseUrl();
    setDraftUrl(def);
    setEditing(false);
    onRefresh();
  };

  return (
    <div
      className={`rounded-2xl border transition-colors ${
        isConnected
          ? 'bg-[#F0F7F6] border-[#B9DCD9] text-[#0D1B2A]'
          : 'bg-[#FFF6F6] border-[#F4CED4] text-[#0D1B2A]'
      } ${compact ? 'px-4 py-3' : 'px-5 py-4'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {isConnected ? (
            <CheckCircle2 className="w-5 h-5 text-[#397D7A] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-5 h-5 text-[#D9524C] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium">
              <span>
                {checking
                  ? 'Checking FastAPI backend…'
                  : isConnected
                    ? 'FastAPI Backend Connected'
                    : 'FastAPI Backend Not Reachable'}
              </span>
              <span aria-hidden="true" className="text-[#8B9AA8]">·</span>
              <span className="font-mono text-xs text-[#3D5673] break-all">{currentUrl}</span>
            </div>
            {!compact && (
              <p className="text-xs text-[#4C6278] mt-1 leading-relaxed">
                {isConnected
                  ? 'Live predictions, MRI segmentation, and model metrics will come directly from your Python service.'
                  : error ||
                    (import.meta.env.DEV
                      ? 'Start your local FastAPI server (uvicorn) with CORS enabled for this origin. CardioVision never fabricates predictions or MRI results.'
                      : 'Set VITE_API_BASE_URL to your deployed FastAPI backend and allow this frontend origin in backend CORS. CardioVision never fabricates predictions or MRI results.')}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftUrl(getApiBaseUrl());
              setEditing((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#16283D] bg-white border border-[#E5DBD1] hover:bg-[#FAF7F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {editing ? <X className="w-3.5 h-3.5" aria-hidden="true" /> : <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {editing ? 'Close' : 'Configure URL'}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-white bg-[#0D1B2A] hover:bg-[#16283D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="mt-3 pt-3 border-t border-[#E5DBD1]/80 flex flex-col sm:flex-row sm:items-center gap-2.5"
        >
          <label htmlFor="api-base-url-input" className="text-xs font-medium text-[#233B56] whitespace-nowrap">
            API Base URL
          </label>
          <input
            id="api-base-url-input"
            type="url"
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            placeholder={import.meta.env.DEV ? 'http://127.0.0.1:8000' : 'https://your-backend.hf.space'}
            className="flex-1 px-3 py-2 text-xs font-mono rounded-xl bg-white border border-[#D8CEC3] text-[#0D1B2A] focus:outline-none focus:ring-2 focus:ring-[#4D9E9B]/50"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-white bg-[#397D7A] hover:bg-[#2F6A67] transition-colors whitespace-nowrap cursor-pointer"
            >
              Save & Test
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 rounded-xl text-xs font-medium text-[#3D5673] hover:text-[#0D1B2A] transition-colors whitespace-nowrap cursor-pointer"
            >
              Reset Default
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
