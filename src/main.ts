import './style.css';
import { createGame } from './game/config';

import { sfx } from './game/sfx';

for (const gesture of ['pointerup', 'keydown'] as const) {
  window.addEventListener(gesture, () => sfx.unlock(), { once: true });
}
createGame('game');
