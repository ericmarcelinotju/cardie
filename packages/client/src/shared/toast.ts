import { el } from './dom';

const TOAST_MS = 3500;

export function showToast(message: string, kind: 'info' | 'error' = 'info'): void {
  const container = document.getElementById('toasts');
  if (!container) return;
  const toast = el('div', { class: `toast toast-${kind}` }, message);
  container.append(toast);
  setTimeout(() => toast.remove(), TOAST_MS);
}
