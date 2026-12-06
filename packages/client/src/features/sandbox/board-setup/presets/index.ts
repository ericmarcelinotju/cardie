import type { GameDefinitionInput } from '@tabletop/engine';
import { bigTwo } from './big-two';
import { spiderSolitaire } from './spider';
import { blankTable, standardCards } from './standard-cards';

export interface Preset {
  id: string;
  load: () => GameDefinitionInput;
}

export const PRESETS: Preset[] = [
  { id: 'standard', load: () => standardCards },
  { id: 'big-two', load: () => bigTwo },
  { id: 'spider', load: () => spiderSolitaire },
  { id: 'blank', load: () => blankTable },
];
