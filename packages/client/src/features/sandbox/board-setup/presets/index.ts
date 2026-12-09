import type { GameDefinitionInput } from '@tabletop/engine';
import { arcaneClash } from './arcane-clash';
import { bigTwo } from './big-two';
import { crazyEights } from './crazy-eights';
import { creatureDuel } from './creature-duel';
import { hearts } from './hearts';
import { spiderSolitaire } from './spider';
import { blankTable, standardCards } from './standard-cards';

export interface Preset {
  id: string;
  load: () => GameDefinitionInput;
}

export const PRESETS: Preset[] = [
  { id: 'standard', load: () => standardCards },
  { id: 'big-two', load: () => bigTwo },
  { id: 'crazy-eights', load: () => crazyEights },
  { id: 'hearts', load: () => hearts },
  { id: 'creature-duel', load: () => creatureDuel },
  { id: 'arcane-clash', load: () => arcaneClash },
  { id: 'spider', load: () => spiderSolitaire },
  { id: 'blank', load: () => blankTable },
];
