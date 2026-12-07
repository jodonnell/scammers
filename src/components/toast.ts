// A tiny toast store: any component can show a short message; <Toaster /> (rendered once per
// site page by SitePage) displays it. Kept outside React state so FactText needs no provider.

export interface ToastMessage {
  id: number
  text: string
  tone: 'success' | 'info'
}

const TOAST_MS = 2600

let current: ToastMessage | null = null
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

export function showToast(text: string, tone: ToastMessage['tone'] = 'success') {
  current = { id: ++seq, text, tone }
  clearTimeout(timer)
  timer = setTimeout(() => {
    current = null
    emit()
  }, TOAST_MS)
  emit()
}

export function subscribeToast(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function currentToast(): ToastMessage | null {
  return current
}
