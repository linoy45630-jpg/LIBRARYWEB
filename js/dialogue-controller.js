import { approved } from './content.js';
import { subscribeDialogue, presentDialogue } from './dialogue-events.js';
import { createCharacters } from './character-controller.js';
import { createSpeechController } from './speech-controller.js';
import { createIntroSequence } from './cinematic-intro.js';
import { createLibraryEnvironment } from './library-environment.js';
import { normalizeDialogue } from './dialogue-data.js';
import { paginateDialogue } from './dialogue-pagination.js';
import { initDialogueLayout } from './dialogue-layout.js';

export function initDialogueController({ video = false, initialStage = 'opening', onOpeningComplete = () => {} } = {}) {
  const disposers = [];
  function listen(target, type, handler, options) { target?.addEventListener(type, handler, options); disposers.push(() => target?.removeEventListener?.(type, handler, options)); }
  const environment = createLibraryEnvironment();
  const opening = document.getElementById('opening');
  const openingStart = document.getElementById('intro-start');
  const openingSkip = document.getElementById('intro-skip');
  const openingPause = document.getElementById('intro-pause');
  const openingStoryboard = document.getElementById('intro-storyboard');
  const openingAudio = document.getElementById('opening-audio');
  const openingDialogue = document.getElementById('opening-dialogue-text');
  const panel = document.createElement('aside'); panel.className = 'integrated-dialogue'; panel.setAttribute('aria-label', 'הדמויות והקריינות');
  const characters = createCharacters();
  const body = document.createElement('div'); body.className = 'integrated-dialogue-body speech-bubble';
  const bubbleArt = document.createElement('img'); bubbleArt.className = 'speech-bubble-art'; bubbleArt.src = 'assets/derived/components/speech-rect-intact.png'; bubbleArt.alt = ''; bubbleArt.width = 754; bubbleArt.height = 466; bubbleArt.setAttribute('aria-hidden', 'true');
  const inner = document.createElement('div'); inner.className = 'speech-bubble-inner';
  inner.setAttribute('aria-label', 'הדיאלוג הנוכחי');
  const name = document.createElement('strong'), copy = document.createElement('p'), status = document.createElement('p'), proposal = document.createElement('p'), voiceNotice = document.createElement('p');
  voiceNotice.className = 'voice-fallback-note';
  proposal.className = 'dialogue-proposal'; proposal.textContent = 'נוסח מקשר מוצע — טרם אושר כקריינות הסרטון'; proposal.hidden = true;
  status.className = 'narration-status'; status.setAttribute('role', 'status');
  const controls = document.createElement('div'); controls.className = 'narration-controls dialogue-navigation';
  const secondaryControls = document.createElement('div'); secondaryControls.className = 'narration-controls narration-secondary';
  const audioOptions = document.createElement('details'); audioOptions.className = 'audio-options';
  const audioSummary = document.createElement('summary'); audioSummary.textContent = 'בקרות שמע נוספות';
  audioOptions.append(audioSummary, secondaryControls);
  const audioTray = document.createElement('div'); audioTray.className = 'dialogue-audio';
  const progressLabel = document.createElement('span'); progressLabel.className = 'dialogue-progress'; progressLabel.setAttribute('role','status');
  let stage = null, lines = [], position = 0, current = null, viewToken = 0, cinematic = false, bookPresentation = null, destroyed = false, openingStarted = false;
  const saved = new Map();
  let segments=[], segmentIndex=0, segmentLimit=100, layout=null;
  const speech = createSpeechController({ onState(state) {
    const speakingEntry = bookPresentation?.entry || current;
    characters.set(speakingEntry?.character || 'owl', state === 'speaking' ? 'speaking' : state === 'paused' ? 'listening' : 'idle', speakingEntry?.expression);
    status.textContent = state === 'unavailable' ? 'לא נמצא קול עברי זמין בדפדפן. אפשר להמשיך לקרוא וללמוד.' : state === 'blocked' ? 'נדרשת לחיצה להפעלת הקול. הטקסט זמין לקריאה.' : state === 'error' ? 'ההקראה לא הופעלה. אפשר לנסות שוב או להמשיך לקרוא.' : '';
    if (stage === 'opening' && openingStarted) {
      const failed = ['unavailable', 'blocked', 'error'].includes(state);
      if (openingPause) {
        openingPause.hidden = failed || !['speaking', 'paused'].includes(state);
        openingPause.textContent = state === 'paused' ? 'המשך' : 'השהיה';
      }
      if (openingSkip) openingSkip.textContent = failed ? 'לשלב הראשון' : 'דילוג לשלב הראשון';
    }
    activation.hidden = !!bookPresentation || (speech.enabled && !['blocked', 'error'].includes(state));
    setIcon(pause, state === 'paused' ? 'המשך הקראה' : 'השהיית הקראה', state === 'paused' ? '▶' : 'Ⅱ');
    pause.disabled = !['speaking', 'paused'].includes(state);
    // Voice verification and provisional-source notes belong in review documentation.
    voiceNotice.textContent = ''; voiceNotice.hidden = true;
  } });
  function setIcon(node, label, glyph) { node.setAttribute('aria-label', label); node.title = label; node.querySelector('span').textContent = glyph; }
  function button(label, glyph, action, container = secondaryControls) {
    const node = document.createElement('button'); node.type = 'button'; node.className = 'narration-icon';
    const icon = document.createElement('span'); icon.setAttribute('aria-hidden', 'true'); node.append(icon); setIcon(node, label, glyph);
    node.addEventListener('click', action); container.append(node); return node;
  }
  button('האזנה חוזרת לדיאלוג הנוכחי', '↻', () => { if (cinematic && intro.paused) intro.resume(); speech.replay(); });
  const pause = button('השהיית הקראה', 'Ⅱ', () => speech.state === 'paused' ? speech.resume() : speech.pause()); pause.disabled = true;
  button('עצירת הקראה', '■', () => speech.stop());
  const mute = button('השתקת קריינות', '♪', () => { const muted = speech.toggleMute(); setIcon(mute, muted ? 'ביטול השתקה' : 'השתקת קריינות', muted ? '×♪' : '♪'); mute.setAttribute('aria-pressed', String(muted)); }); mute.setAttribute('aria-pressed', 'false');
  const next = button('להמשך הדיאלוג', 'המשך', () => {
    if(bookPresentation)return;
    if(segmentIndex+1<segments.length){segmentIndex++;renderSegment();}
    else if(cinematic)intro.next();else nextLine();
  }, controls); next.classList.add('dialogue-next');
  const activation = document.createElement('button'); activation.type = 'button'; activation.className = 'narration-activate'; activation.textContent = 'האזנה לינשוף';
  activation.addEventListener('click', () => { if (cinematic && intro.paused) intro.resume(); speech.enable(); });
  function placeControls(target) {
    if (stage === 'opening') { target.append(status, voiceNotice); return; }
    target.append(activation, controls, audioOptions, progressLabel, status, voiceNotice);
  }
  function nextLine() { if (position + 1 < lines.length) { position++; show(); } }
  function renderSegment(auto = true) {
    const entry=segments[segmentIndex];if(!entry)return;
    const ticket=++viewToken,entryStage=stage;
    // Completing speech never turns a page. Only the visible Continue control does.
    current={...entry,onComplete:()=>{if(destroyed||stage!==entryStage||ticket!==viewToken)return;if(cinematic)intro.next();}};
    copy.textContent=entry.displayText;
    if (stage === 'opening' && openingDialogue) openingDialogue.textContent = `${name.textContent}: ${entry.displayText}`;
    progressLabel.textContent=segments.length>1?(segmentIndex+1)+' מתוך '+segments.length:'';
    progressLabel.hidden=segments.length<2;
    next.hidden=segmentIndex+1>=segments.length&&(cinematic?intro.finished:position+1>=lines.length);
    characters.set(entry.character,'idle',entry.expression);speech.setLine(current,{auto});
    saved.set(stage,{lines,position,segmentStart:entry.start});layout?.refresh();
  }
  function show(auto = true, offset = 0) {
    const entry = lines[position]; if (!entry) return;
    name.textContent = entry.speaker === 'tuli' ? 'תולי' : 'הינשופון'; proposal.hidden = true;
    panel.dataset.speaker = entry.character; panel.classList.toggle('is-cinematic', cinematic);
    panel.dataset.presentation = 'dialogue';
    placeControls(stage === 'opening' ? document.getElementById('opening-audio') || audioTray : stage === 'secret-1' ? document.getElementById('secret-1-guide-audio') || audioTray : audioTray);
    characters.set(entry.character,'idle',entry.expression);
    segmentLimit=stage === 'opening' ? 1000 : layout?.fit(entry,paginateDialogue)??100;
    segments=paginateDialogue(entry,segmentLimit);
    segmentIndex=Math.max(0,segments.findIndex(segment=>segment.end>offset));
    renderSegment(auto);
  }
  inner.append(name, copy, proposal); body.append(bubbleArt, inner); panel.append(characters.element, body, audioTray);
  layout=initDialogueLayout({panel,body,audioTray,copy,inner,name,onResize(){
    if(destroyed||bookPresentation||!lines[position])return;
    if(stage === 'opening')return;
    const limit=layout.fit(lines[position],paginateDialogue);
    if(limit!==segmentLimit)show(true,segments[segmentIndex]?.start||0);
  }});
  const cinema = document.getElementById('cinematic-stage');
  const sequencePause = document.getElementById('intro-pause');
  const intro = createIntroSequence({
    isActive: () => !destroyed && stage === 'opening',
    onScene(line, index) {
      if (destroyed || stage !== 'opening') return;
      environment.show(line.background || 'entrance');
      const entranceName = document.getElementById('entrance-name'); if (entranceName) entranceName.hidden = line.background !== 'entrance';
      if (cinema) { cinema.dataset.scene = String(line.scene); cinema.dataset.line = String(index + 1); cinema.dataset.playback = 'playing'; }
      if (sequencePause) { sequencePause.disabled = false; sequencePause.textContent = 'השהיית הפתיחה'; }
      presentDialogue('opening', line, { cinematic: true });
    },
    onFinish() { if (destroyed || stage !== 'opening') return; if (cinema) cinema.dataset.playback = 'finished'; if (sequencePause) sequencePause.disabled = true; next.hidden = true; characters.set(current?.character || 'owl', 'idle'); onOpeningComplete(); },
    onCancel() { viewToken++; speech.stop(); if (cinema) cinema.dataset.playback = 'stopped'; },
    onPause() { speech.pause(); if (cinema) cinema.dataset.playback = 'paused'; if (sequencePause) sequencePause.textContent = 'המשך הפתיחה'; },
    onResume() { speech.resume(); if (cinema) cinema.dataset.playback = 'playing'; if (sequencePause) sequencePause.textContent = 'השהיית הפתיחה'; }
  });
  function mount(target) {
    if (target.insertBefore) target.insertBefore(panel, target.querySelector('.section-heading')?.nextSibling || target.firstChild);
    else target.append(panel);
  }
  const initial = {
    'secret-1': [approved.secret1Instruction],
    'secret-2': [approved.secret2Introduction, approved.secret2Explanation, approved.secret2Prompt, approved.secret2Action],
    'secret-3': [{ character: 'tuli', text: approved.secret3TuliIntroduction }, approved.secret3Explanation, approved.secret3LetterIntroduction, approved.secret3SurnamePrompt],
    assessment: [approved.assessmentIntroduction, approved.assessmentInstruction],
    completion: [approved.completionTitle, { character: 'tuli', text: approved.completionBody, expression: 'celebrating' }, approved.completionAction, ...approved.completionSummary]
  };
  function endBookPresentation() {
    if (!bookPresentation) return;
    viewToken++; speech.stop();
    const guide = bookPresentation.guide; bookPresentation = null; characters.restore();
    lines = guide.lines; position = guide.position; show(false,guide.segmentStart);
  }
  const unsubscribe = subscribeDialogue(event => {
    if (destroyed || event.stage !== stage || (stage === 'opening' && video)) return;
    // Secret 1 page text is its own visual source: never copy it into a bubble.
    if (stage === 'secret-1' && event.presentation === 'book') {
      endBookPresentation();
      const guide = { lines, position, segmentStart:segments[segmentIndex]?.start||0 };
      if (event.guideText) { lines = [normalizeDialogue(event.guideText)]; position = 0; show(false); }
      viewToken++; bookPresentation = { entry: event.lines[0], guide };
      characters.place('tuli', document.getElementById(event.characterTarget));
      panel.dataset.presentation = 'book'; next.hidden = true;
      progressLabel.hidden = true;
      placeControls(document.getElementById(event.controlTarget));
      speech.setLine(bookPresentation.entry); return;
    }
    if (stage === 'secret-1' && event.presentation === 'book-close') { endBookPresentation(); return; }
    if (stage === 'secret-1' && event.presentation === 'book-replay') { if (bookPresentation) speech.replay(); return; }
    endBookPresentation();
    cinematic = !!event.cinematic;
    lines = event.lines; position = event.position || 0;
    const target = event.inDialog ? document.querySelector('#component-dialog .dialog-surface') : stage === 'opening' && cinema ? cinema : stage === 'secret-1' ? document.getElementById('secret-1-guide') || document.getElementById(stage) : document.getElementById(stage);
    mount(target); show(!event.silent,event.segmentStart||0);
  });
  function enter(id) {
    if (destroyed || stage === id) return;
    endBookPresentation();
    intro.cancel(); viewToken++; stage = id;
    environment.show(id === 'opening' ? 'entrance' : 'main');
    const entranceName = document.getElementById('entrance-name'); if (entranceName) entranceName.hidden = true;
    if (id === 'opening') {
      if (video) return;
      resetOpening();
    } else {
      const previous = saved.get(id);
      presentDialogue(id, previous?.lines || initial[id], { position: previous?.position || 0, segmentStart:previous?.segmentStart||0 });
    }
  }
  function resetOpening() {
    openingStarted = false; cinematic = false; intro.cancel();
    opening?.classList?.remove?.('intro-active');
    if (openingStart) openingStart.hidden = false;
    if (openingStoryboard) openingStoryboard.hidden = true;
    if (openingAudio) openingAudio.hidden = true;
    if (openingPause) { openingPause.hidden = true; openingPause.textContent = 'השהיה'; }
    if (openingSkip) openingSkip.textContent = 'דילוג לשלב הראשון';
    if (openingDialogue) openingDialogue.textContent = '';
    if (cinema) cinema.dataset.playback = 'idle';
  }
  function startOpening() {
    if (destroyed || stage !== 'opening' || openingStarted) return;
    openingStarted = true;
    opening?.classList?.add?.('intro-active');
    if (openingStart) openingStart.hidden = true;
    if (openingStoryboard) openingStoryboard.hidden = false;
    if (openingAudio) openingAudio.hidden = false;
    intro.start();
    speech.enable();
  }
  listen(window, 'library-stage-change', event => enter(event.detail));
  listen(document.querySelector('#component-dialog'), 'close', () => { if (stage === 'secret-1' && panel.closest('dialog')) { viewToken++; speech.stop(); mount(document.getElementById(stage)); } });
  listen(document.querySelector('#intro-replay'), 'click', () => { if (stage === 'opening' && !video) { intro.cancel(); openingStarted = false; startOpening(); } });
  listen(openingStart, 'click', startOpening);
  listen(sequencePause, 'click', () => intro.paused ? intro.resume() : intro.pause());
  // Cancel the intro before the existing start-learning handler enters Secret 1.
  listen(document.getElementById('intro-skip'), 'click', () => intro.skip(), { capture: true });
  listen(window, 'pagehide', () => intro.cancel());
  enter(initialStage);
  return { speech, panel, intro, environment, get stage() { return stage; }, get pagination(){return {index:segmentIndex,segments};}, destroy() { endBookPresentation(); intro.cancel(); destroyed = true; viewToken++; layout?.destroy?.(); speech.destroy(); characters.restore(); placeControls(audioTray); unsubscribe(); disposers.forEach(dispose => dispose()); panel.remove?.(); } };
}
