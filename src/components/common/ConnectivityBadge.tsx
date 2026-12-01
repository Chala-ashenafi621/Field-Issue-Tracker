import { CloudOff, Loader2, ServerCrash, Wifi } from 'lucide-react';
import { useSync } from '../../context/SyncContext';

export function ConnectivityBadge() {
  const { connectivity, checkConnection } = useSync();

  const config = {
    online: {
      label: 'Online',
      classes:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300',
      Icon: Wifi,
      spin: false,
    },
    offline: {
      label: 'Offline',
      classes:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300',
      Icon: CloudOff,
      spin: false,
    },
    connecting: {
      label: 'Connecting',
      classes:
        'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300',
      Icon: Loader2,
      spin: true,
    },
    server_unavailable: {
      label: 'Server unavailable',
      classes:
        'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300',
      Icon: ServerCrash,
      spin: false,
    },
  }[connectivity];

  const Icon = config.Icon;

  return (
    <button
      type="button"
      onClick={() => checkConnection()}
      title="Click to re-check backend API connectivity"
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${config.classes}`}
    >
      <Icon className={`h-3.5 w-3.5 ${config.spin ? 'animate-spin' : ''}`} />
      <span>{config.label}</span>
    </button>
  );
}
