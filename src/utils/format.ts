import type { JobStatus, QAStatus, SupportLevel } from '../shared/types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function shortHash(hash: string | null): string {
  if (!hash) return '—';
  return `${hash.slice(0, 12)}…${hash.slice(-6)}`;
}

export function jobStatusColor(status: JobStatus): string {
  switch (status) {
    case 'completed':
      return 'text-emerald-400';
    case 'queued':
    case 'running':
      return 'text-blue-400';
    case 'blocked':
    case 'unsigned':
      return 'text-amber-400';
    case 'failed':
      return 'text-rose-400';
    default:
      return 'text-slate-400';
  }
}

export function jobStatusLabel(status: JobStatus): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'queued':
      return 'Queued (CI)';
    case 'running':
      return 'Running';
    case 'blocked':
      return 'Blocked';
    case 'unsigned':
      return 'Unsigned';
    case 'failed':
      return 'Failed';
    default:
      return status;
  }
}

export function supportLevelStyle(level: SupportLevel): { text: string; color: string } {
  switch (level) {
    case 'supported':
      return { text: 'Supported', color: 'text-emerald-400' };
    case 'conditional':
      return { text: 'Conditional (CI required)', color: 'text-amber-400' };
    case 'blocked':
      return { text: 'Blocked', color: 'text-rose-400' };
    default:
      return { text: 'Manual review', color: 'text-slate-400' };
  }
}

export function qaStatusColor(status: QAStatus): string {
  switch (status) {
    case 'PASS':
      return 'text-emerald-400';
    case 'FAIL':
      return 'text-rose-400';
    case 'BLOCKED':
      return 'text-amber-400';
    default:
      return 'text-slate-400';
  }
}
