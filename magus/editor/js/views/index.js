import { VIEW_META } from '../view-meta.js';
import { render as campaign } from './campaign.js';
import { render as graph } from './graph.js';
import { render as story } from './story.js';
import { render as map } from './map/index.js';
import { render as dialogues } from './dialogues.js';
import { render as items } from './items.js';
import { render as characters } from './characters/index.js';
import { render as props } from './props.js';
import { render as issues } from './issues.js';
import { render as verifier } from './verifier.js';
import { render as history } from './history.js';
import { render as json } from './json.js';
import { render as manual } from './manual.js';

const RENDERERS = { campaign, graph, story, map, dialogues, items, characters, props, issues, verifier, history, json, manual };

export const VIEWS = VIEW_META.map((view) => ({ ...view, render: RENDERERS[view.id] }));
