import type { ZoneDisplay, ZoneInput, ZoneTake } from '@tabletop/engine';
import { el } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { numberField, selectField, splitList, textField, toggleField } from './form-fields';

/** Editable table of zones. Calls onChange with the edited list after every change. */
export function zoneEditor(zones: ZoneInput[], onChange: (zones: ZoneInput[]) => void): HTMLElement {
  const update = (index: number, patch: Partial<ZoneInput>) =>
    onChange(zones.map((zone, i) => (i === index ? { ...zone, ...patch } : zone)));
  const remove = (index: number) => onChange(zones.filter((_, i) => i !== index));
  const add = () => onChange([...zones, nextZone(zones)]);

  const s = t.setup;
  const header = el(
    'tr',
    {},
    ...[s.zoneId, s.zoneName, s.col, s.row, s.capacity, s.faceUp, s.hostOnly, s.tags, s.display, s.takeable, ''].map(
      (label) => el('th', { scope: 'col' }, label),
    ),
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
    el('button', { type: 'button', onClick: add }, s.addZone),
  );
}

function zoneRow(zone: ZoneInput, update: (patch: Partial<ZoneInput>) => void, remove: () => void): HTMLElement {
  const s = t.setup;
  const cells = [
    textField(zone.id, s.zoneId, (id) => update({ id })),
    textField(zone.name, s.zoneName, (name) => update({ name })),
    numberField(zone.col, s.col, (col) => update({ col: col ?? 0 })),
    numberField(zone.row, s.row, (row) => update({ row: row ?? 0 })),
    numberField(zone.capacity, s.capacity, (capacity) => update({ capacity })),
    toggleField(zone.faceUp, s.faceUp, (faceUp) => update({ faceUp })),
    toggleField(zone.placeableBy === 'host', s.hostOnly, (hostOnly) =>
      update({ placeableBy: hostOnly ? 'host' : 'anyone' }),
    ),
    textField((zone.acceptsTags ?? []).join(', '), s.tags, (tags) => update({ acceptsTags: splitList(tags) })),
    selectField<ZoneDisplay>(zone.display ?? 'fan', s.display, s.displays, (display) => update({ display })),
    selectField<ZoneTake>(zone.takeable ?? 'no', s.takeable, s.takeables, (takeable) => update({ takeable })),
    el('button', { type: 'button', class: 'link', onClick: remove }, s.remove),
  ];
  return el('tr', {}, ...cells.map((cell) => el('td', {}, cell)));
}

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
