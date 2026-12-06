import type { ZoneInput } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

/** Editable table of zones. Calls onChange with the edited list after every change. */
export function zoneEditor(zones: ZoneInput[], onChange: (zones: ZoneInput[]) => void): HTMLElement {
  const update = (index: number, patch: Partial<ZoneInput>) =>
    onChange(zones.map((zone, i) => (i === index ? { ...zone, ...patch } : zone)));
  const remove = (index: number) => onChange(zones.filter((_, i) => i !== index));
  const add = () => onChange([...zones, nextZone(zones)]);

  const header = el(
    'tr',
    {},
    ...[
      t.setup.zoneId,
      t.setup.zoneName,
      t.setup.col,
      t.setup.row,
      t.setup.capacity,
      t.setup.faceUp,
      t.setup.hostOnly,
      t.setup.tags,
      '',
    ].map((label) => el('th', { scope: 'col' }, label)),
  );
  const rows = zones.map((zone, index) =>
    zoneRow(
      zone,
      (patch) => update(index, patch),
      () => remove(index),
    ),
  );

  return el(
    'div',
    { class: 'zone-editor' },
    el('table', {}, el('thead', {}, header), el('tbody', {}, ...rows)),
    el('button', { type: 'button', onClick: add }, t.setup.addZone),
  );
}

function zoneRow(zone: ZoneInput, update: (patch: Partial<ZoneInput>) => void, remove: () => void): HTMLElement {
  const text = (value: string, onValue: (v: string) => void, label: string) =>
    el('input', { value, 'aria-label': label, onChange: (e: Event) => onValue((e.target as HTMLInputElement).value) });
  const number = (value: number | null, onValue: (v: number | null) => void, label: string) =>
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
  const toggle = (checked: boolean, onValue: (v: boolean) => void, label: string) =>
    el('input', {
      type: 'checkbox',
      checked,
      'aria-label': label,
      onChange: (e: Event) => onValue((e.target as HTMLInputElement).checked),
    });

  return el(
    'tr',
    {},
    el(
      'td',
      {},
      text(zone.id, (id) => update({ id }), t.setup.zoneId),
    ),
    el(
      'td',
      {},
      text(zone.name, (name) => update({ name }), t.setup.zoneName),
    ),
    el(
      'td',
      {},
      number(zone.col, (col) => update({ col: col ?? 0 }), t.setup.col),
    ),
    el(
      'td',
      {},
      number(zone.row, (row) => update({ row: row ?? 0 }), t.setup.row),
    ),
    el(
      'td',
      {},
      number(zone.capacity, (capacity) => update({ capacity }), t.setup.capacity),
    ),
    el(
      'td',
      {},
      toggle(zone.faceUp, (faceUp) => update({ faceUp }), t.setup.faceUp),
    ),
    el(
      'td',
      {},
      toggle(
        zone.placeableBy === 'host',
        (hostOnly) => update({ placeableBy: hostOnly ? 'host' : 'anyone' }),
        t.setup.hostOnly,
      ),
    ),
    el(
      'td',
      {},
      text((zone.acceptsTags ?? []).join(', '), (tags) => update({ acceptsTags: splitTags(tags) }), t.setup.tags),
    ),
    el('td', {}, el('button', { type: 'button', class: 'link', onClick: remove }, t.setup.remove)),
  );
}

const splitTags = (raw: string) =>
  raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

function nextZone(zones: ZoneInput[]): ZoneInput {
  const taken = new Set(zones.map((zone) => `${zone.col},${zone.row}`));
  let col = 0;
  while (taken.has(`${col},0`)) col++;
  return {
    id: `zone-${zones.length + 1}`,
    name: `Zone ${zones.length + 1}`,
    col,
    row: 0,
    capacity: null,
    faceUp: true,
    placeableBy: 'anyone',
  };
}
