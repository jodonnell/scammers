import { useSyncExternalStore } from 'react'
import { currentToast, subscribeToast } from './toast'
import './toast.css'

/** Shows the latest toast (see toast.ts) at the bottom of the page. */
export function Toaster() {
  const toast = useSyncExternalStore(subscribeToast, currentToast)
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className={`toast toast-${toast.tone}`}>
          {toast.tone === 'success' && (
            <span className="toast-icon" aria-hidden="true">
              ✓
            </span>
          )}
          {toast.text}
        </div>
      )}
    </div>
  )
}
