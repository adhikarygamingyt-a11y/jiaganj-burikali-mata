import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { getInitialOnlineState, subscribeNetworkStatus } from '@/lib/androidBridge';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    void getInitialOnlineState().then(setIsOnline);
    return subscribeNetworkStatus(setIsOnline);
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl border border-amber-400/50 bg-[#20111a]/95 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-xl backdrop-blur"
    >
      <WifiOff size={15} className="shrink-0 text-amber-400" />
      <span>Offline mode — showing cached temple info</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-1 text-[11px] text-amber-100 hover:bg-amber-500/30"
      >
        <RefreshCw size={11} /> Retry
      </button>
    </div>
  );
}
