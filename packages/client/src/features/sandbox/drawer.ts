import { el } from '../../shared/dom';

export interface DrawerLabels {
  show: string;
  hide: string;
  /** Short text on the tab; the full label goes to screen readers and the tooltip. */
  showIcon: string;
  hideIcon: string;
}

export interface Drawer {
  readonly element: HTMLElement;
  readonly content: HTMLElement;
  isOpen(): boolean;
}

/**
 * A panel that floats over the table and slides out of the way. The tab rides on the panel's edge,
 * so it stays on screen while the panel is hidden. The table underneath never changes size.
 */
export function drawer(className: string, labels: DrawerLabels, onToggle: (open: boolean) => void = () => {}): Drawer {
  const content = el('div', { class: 'drawer-content' });
  const tab = el('button', { type: 'button', class: 'drawer-tab' });
  const element = el('div', { class: `drawer ${className}` }, tab, content);
  const setOpen = (open: boolean) => {
    element.classList.toggle('closed', !open);
    tab.setAttribute('aria-expanded', String(open));
    tab.setAttribute('aria-label', open ? labels.hide : labels.show);
    tab.title = open ? labels.hide : labels.show;
    tab.textContent = open ? labels.hideIcon : labels.showIcon;
  };
  const isOpen = () => !element.classList.contains('closed');
  tab.addEventListener('click', () => {
    setOpen(!isOpen());
    onToggle(isOpen());
  });
  setOpen(true);
  return { element, content, isOpen };
}
