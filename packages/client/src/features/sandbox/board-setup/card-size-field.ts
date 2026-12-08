import { LIMITS, type CardSize } from '@tabletop/engine';
import { el } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { CARD_SIZES, sizeName, type CardSizeName } from './card-sizes';

const CUSTOM = 'custom';

/** Picks a deck's card size: a common preset, or any width and height in centimetres. */
export function cardSizeField(size: CardSize, onChange: (size: CardSize) => void): HTMLElement {
  const s = t.setup;
  const preset = el(
    'select',
    {
      'aria-label': s.cardSize,
      onChange: () => {
        const picked = CARD_SIZES[preset.value as CardSizeName] as CardSize | undefined;
        if (picked) onChange({ ...picked });
      },
    },
    ...(Object.keys(CARD_SIZES) as CardSizeName[]).map((name) =>
      el('option', { value: name, selected: sizeName(size) === name }, sizeLabel(name)),
    ),
    el('option', { value: CUSTOM, selected: sizeName(size) === null }, s.customSize),
  );
  const centimetres = (value: number, label: string, set: (cm: number) => void) =>
    el('input', {
      type: 'number',
      min: LIMITS.cardSideCm.min,
      max: LIMITS.cardSideCm.max,
      step: 0.1,
      value,
      class: 'narrow',
      'aria-label': label,
      onChange: (e: Event) => {
        const cm = Number((e.target as HTMLInputElement).value);
        if (cm >= LIMITS.cardSideCm.min && cm <= LIMITS.cardSideCm.max) set(cm);
      },
    });
  return el(
    'div',
    { class: 'row wrap card-size' },
    el('label', {}, s.cardSize),
    preset,
    centimetres(size.width, s.widthCm, (width) => onChange({ ...size, width })),
    '×',
    centimetres(size.height, s.heightCm, (height) => onChange({ ...size, height })),
    'cm',
    el(
      'button',
      { type: 'button', class: 'link', onClick: () => onChange({ width: size.height, height: size.width }) },
      s.turnSideways,
    ),
  );
}

const sizeLabel = (name: CardSizeName) => {
  const { width, height } = CARD_SIZES[name];
  return `${t.setup.cardSizes[name]} (${width} × ${height} cm)`;
};
