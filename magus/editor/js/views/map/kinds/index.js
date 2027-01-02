import { guard, npc } from './actors.js';
import { interactable, prop } from './objects.js';
import { door, secretWall, trap } from './structures.js';
import { entryPoint, exit, hazard, heatSource, trigger } from './zones.js';
import { encounter, guide } from './logic.js';
import { conversation } from './conversations.js';

export const KIND_LIST = [guard, npc, interactable, prop, entryPoint, exit, door, secretWall, trap, trigger, hazard, heatSource, encounter, guide, conversation];
export const KINDS = Object.fromEntries(KIND_LIST.map((k) => [k.kind, k]));
export const HIT_ORDER = ['guard', 'npc', 'interactable', 'prop', 'entry_point', 'exit', 'door', 'secret_wall', 'trap', 'trigger', 'hazard', 'heat_source'];
