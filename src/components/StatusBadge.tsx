import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Forward,
  HelpCircle,
  Inbox,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ReportPriority, ReportStatus } from '../types';

export function StatusIndicator({ status }: { status: ReportStatus }) {
  const styles: Record<ReportStatus, { bg: string; text: string; icon: typeof Inbox }> = {
    Baru: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', icon: Inbox },
    Diverifikasi: { bg: 'bg-indigo-50 border-indigo-200', text: 'text-indigo-800', icon: ShieldCheck },
    Diteruskan: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', icon: Forward },
    Diproses: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', icon: Clock },
    'Perlu info': { bg: 'bg-orange-50 border-orange-200', text: 'text-orange-800', icon: HelpCircle },
    Selesai: { bg: 'bg-[#E8F3ED] border-[#B7DBC7]', text: 'text-[#0D5C3B]', icon: CheckCircle2 },
    'Ditolak/Duplikat': { bg: 'bg-slate-100 border-slate-300', text: 'text-slate-700', icon: XCircle },
  };
  const cfg = styles[status] || styles.Baru;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {status}
    </span>
  );
}

export function PriorityIndicator({ prioritas }: { prioritas: ReportPriority }) {
  const styles: Record<ReportPriority, string> = {
    Darurat: 'bg-red-50 border-red-200 text-red-700',
    Tinggi: 'bg-amber-50 border-amber-200 text-amber-800',
    Normal: 'bg-slate-50 border-slate-200 text-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${styles[prioritas]}`}
    >
      {prioritas === 'Darurat' && <AlertCircle className="w-3 h-3 shrink-0" />}
      {prioritas}
    </span>
  );
}
