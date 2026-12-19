import React, { useState } from 'react';
import { X, Flag } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useToast } from './Toast.tsx';

interface ReportModalProps {
  targetType: 'user' | 'post' | 'comment' | 'live' | 'message';
  targetId: string;
  targetLabel?: string;
  onClose: () => void;
}

const REASONS = [
  'Spam or misleading promotion',
  'Harassment or disrespectful conduct',
  'Inappropriate content',
  'Missed live session / no-show',
  'Impersonation or fake account',
  'Other',
];

export function ReportModal({ targetType, targetId, targetLabel, onClose }: ReportModalProps) {
  const { toast } = useToast();
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/users/reports', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId, reason, details }),
      });
      toast('Report submitted for moderation review.', 'success');
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to submit report.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#0E0D15]/55 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#171522] border border-[#E8E6F2] dark:border-[#262338] shadow-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-display font-semibold text-base">
            <Flag className="w-4 h-4 text-[#E1497A]" />
            <span>Report {targetType}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {targetLabel && (
          <p className="text-xs text-[#66617A] dark:text-[#A39EB8] mb-3 truncate">{targetLabel}</p>
        )}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Additional context (optional)</label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share any details helpful for reviewers..."
              className="w-full rounded-xl border border-[#DFDCEB] dark:border-[#2E2A44] bg-[#FAFAFC] dark:bg-[#11101A] px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#5B3FD9]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-[#66617A] hover:bg-[#F3F1FA] dark:hover:bg-[#232034]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-[#E1497A] hover:bg-[#C93667] text-white disabled:opacity-60"
            >
              {busy ? 'Sending...' : 'Submit report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
