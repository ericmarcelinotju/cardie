import { el } from '../../../shared/dom';

/** Small labelled inputs that report a value on change; shared by the zone and trigger editors. */
export const textField = (value: string, label: string, onValue: (value: string) => void) =>
  el('input', { value, 'aria-label': label, onChange: (e: Event) => onValue((e.target as HTMLInputElement).value) });

export const numberField = (value: number | null, label: string, onValue: (value: number | null) => void) =>
  el('input', {
    type: 'number',
    min: 0,
    value: value ?? '',
    'aria-label': label,
    class: 'narrow',
    onChange: (e: Event) => {
      const raw = (e.target as HTMLInputElement).value;
      onValue(raw === '' ? null : Number(raw));
    },
  });

export const toggleField = (checked: boolean, label: string, onValue: (checked: boolean) => void) =>
  el('input', {
    type: 'checkbox',
    checked,
    'aria-label': label,
    onChange: (e: Event) => onValue((e.target as HTMLInputElement).checked),
  });

export function selectField<V extends string>(
  value: V,
  label: string,
  options: Record<V, string>,
  onValue: (value: V) => void,
): HTMLSelectElement {
  return el(
    'select',
    { 'aria-label': label, onChange: (e: Event) => onValue((e.target as HTMLSelectElement).value as V) },
    ...(Object.entries(options) as [V, string][]).map(([key, text]) =>
      el('option', { value: key, selected: key === value }, text),
    ),
  );
}

export const splitList = (raw: string) =>
  raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

/** Reads "rank=3, suit=diamonds" back into { rank: 3, suit: 'diamonds' }. */
export const parseAttributes = (raw: string): Record<string, string | number> =>
  Object.fromEntries(
    splitList(raw)
      .map((pair) => pair.split('=').map((part) => part.trim()))
      .filter(([name, value]) => name && value)
      .map(([name, value]) => [name, parseValue(value ?? '')]),
  );

/** Numbers stay numbers so they can be compared with "one lower" and friends. */
export const parseValue = (raw: string): string | number =>
  raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw.trim();
