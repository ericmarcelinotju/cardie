import type { GameDefinitionInput } from '@tabletop/engine';
import { blankTable, standardCards } from './standard-cards';

export interface Preset {
  id: string;
  load: () => GameDefinitionInput;
}

export const PRESETS: Preset[] = [
  { id: 'standard', load: () => standardCards },
  { id: 'blank', load: () => blankTable },
];
