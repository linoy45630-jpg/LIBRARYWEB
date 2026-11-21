import { approved } from './content.js';
import { openingLink } from './provisional-content.js';
import { normalizeDialogue } from './dialogue-data.js';

export const introScenes = [
  { speaker: 'owl', displayText: approved.scenes[0].lines[0], expression: 'idle', background: 'entrance', scene: 1 },
  { speaker: 'tuli', displayText: approved.scenes[1].lines[0], expression: 'excited', background: 'panorama', scene: 2 },
  { speaker: 'tuli', displayText: approved.scenes[2].lines[0], expression: 'confused', background: 'panorama', scene: 2 },
  { speaker: 'owl', displayText: openingLink, expression: 'encouraging', background: 'main', scene: 3 }
].map(normalizeDialogue);

// Only an explicit learner action advances scenes; speech completion never does.
export function createIntroSequence({ onScene, onFinish = () => {}, onCancel = () => {}, onPause = () => {}, onResume = () => {}, isActive = () => true }) {
  let index = 0, generation = 0, running = false, paused = false, finished = false;
  function show() {
    if (!isActive()) return;
    const ticket = ++generation;
    onScene({ ...introScenes[index], onComplete: () => complete(ticket) }, index);
  }
  function next() {
    if (!running || paused || !isActive()) return;
    if (index < introScenes.length - 1) { index++; show(); }
    else { generation++; running = false; finished = true; onFinish(); }
  }
  function complete(ticket) { if (ticket !== generation || !running || !isActive()) return; }
  return {
    get index() { return index; }, get paused() { return paused; }, get finished() { return finished; },
    start() { if (!isActive()) return; onCancel(); index = 0; running = true; paused = false; finished = false; show(); },
    next,
    pause() { if (!running || paused) return; paused = true; onPause(); },
    resume() { if (!running || !paused || !isActive()) return; paused = false; onResume(); },
    skip() { if (!isActive()) return; generation++; running = false; paused = false; finished = true; onCancel(); onFinish(); },
    cancel() { generation++; running = false; paused = false; onCancel(); }
  };
}
