import { approved } from './content.js';
import { normalizeDialogue } from './dialogue-data.js';

export const introScenes = [
  { speaker: 'owl', displayText: approved.openingNarration, expression: 'encouraging', background: 'entrance', scene: 1 }
].map(normalizeDialogue);

// The learner starts the single opening line. Its successful completion advances
// automatically; the visible skip action remains the fallback.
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
  function complete(ticket) { if (ticket !== generation || !running || !isActive()) return; next(); }
  return {
    get index() { return index; }, get paused() { return paused; }, get finished() { return finished; },
    start() { if (!isActive() || running) return false; onCancel(); index = 0; running = true; paused = false; finished = false; show(); return true; },
    next,
    pause() { if (!running || paused) return; paused = true; onPause(); },
    resume() { if (!running || !paused || !isActive()) return; paused = false; onResume(); },
    skip() { if (!isActive()) return; generation++; running = false; paused = false; finished = true; onCancel(); onFinish(); },
    cancel() { generation++; running = false; paused = false; onCancel(); }
  };
}
