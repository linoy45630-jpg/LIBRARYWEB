import { approved } from './content.js';
import { subscribeDialogue, presentDialogue } from './dialogue-events.js';
import { createCharacters } from './character-controller.js';
import { createSpeechController } from './speech-controller.js';
import { createIntroSequence } from './cinematic-intro.js';
import { createLibraryEnvironment } from './library-environment.js';
import { normalizeDialogue } from './dialogue-data.js';
import { paginateDialogue } from './dialogue-pagination.js';
import { initDialogueLayout } from './dialogue-layout.js';

export function initDialogueController({ video = false, initialStage = 'opening', onOpeningComplete = () => {}, allowAutoSpeech = () => true } = {}) {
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
  const audioOptions = document.createElement('details'); audioOptions.className = 'audio-options';
  const audioSummary = document.createElement('summary'); audioSummary.textContent = 'בקרות שמע';
  const audioTray = document.createElement('div'); audioTray.className = 'dialogue-audio';
  const progressLabel = document.createElement('span'); progressLabel.className = 'dialogue-progress'; progressLabel.setAttribute('role','status');
  let stage = null, lines = [], position = 0, current = null, viewToken = 0, cinematic = false, bookPresentation = null, destroyed = false, openingStarted = false;
  const saved = new Map();
  let next = null, intro = null;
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
    updateNext();
    setIcon(pause, state === 'paused' ? 'המשך הקראה' : 'השהיית הקראה', state === 'paused' ? '▶' : 'Ⅱ');
    pause.disabled = !['speaking', 'paused'].includes(state);
    // Voice verification and provisional-source notes belong in review documentation.
    voiceNotice.textContent = ''; voiceNotice.hidden = true;
  } });
  function setIcon(node, label, glyph) {
    node.setAttribute('aria-label', label); node.title = label; node.querySelector('span').textContent = glyph;
    node.dataset.label = label.includes('המשך') ? 'המשך' : label.includes('השה') ? 'השהיה' : label.includes('עציר') ? 'עצירה' : label.includes('חוזרת') ? 'האזנה חוזרת' : label.includes('השתק') ? 'השתקה' : '';
  }
  // Every narration control is shown directly, with no extra menu to open.
  function button(label, glyph, action, container = controls) {
    const node = document.createElement('button'); node.type = 'button'; node.className = 'narration-icon';
    const icon = document.createElement('span'); icon.setAttribute('aria-hidden', 'true'); node.append(icon); setIcon(node, label, glyph);
    node.addEventListener('click', action); container.append(node); return node;
  }
  const replay = button('השמעה חוזרת של התוכן וההנחיות בעמוד הזה', '↻', replayAll, controls);
  const pause = button('השהיית הקראה', 'Ⅱ', () => speech.state === 'paused' ? speech.resume() : speech.pause(), controls); pause.disabled = true;
  button('עצירת הקראה', '■', () => speech.stop());
  const mute = button('השתקת קריינות', '♪', () => { const muted = speech.toggleMute(); setIcon(mute, muted ? 'ביטול השתקה' : 'השתקת קריינות', muted ? '×♪' : '♪'); mute.setAttribute('aria-pressed', String(muted)); }); mute.setAttribute('aria-pressed', 'false');
  next = button('להמשך הדיאלוג', 'המשך', () => { if (!bookPresentation) advance(); }, controls); next.classList.add('dialogue-next');
  const activation = document.createElement('button'); activation.type = 'button'; activation.className = 'narration-activate'; activation.textContent = 'האזנה לינשופה';
  activation.addEventListener('click', () => { if (cinematic && intro.paused) intro.resume(); speech.enable(); });
  function placeControls(target) {
    if (stage === 'opening') { target.append(status, voiceNotice); return; }
    audioOptions.replaceChildren(audioSummary, activation, controls, progressLabel, status, voiceNotice);
    target.append(audioOptions);
  }
  function nextLine() { if (position + 1 < lines.length) { position++; show(); } }
  // While narration plays, the owl moves through every bubble of the stage by itself.
  // Continue is offered only when there is no narration to follow (muted, unavailable or not started).
  function narrating() { return speech.enabled && !speech.muted && !['unavailable', 'blocked', 'error'].includes(speech.state); }
  function remaining() { return segmentIndex + 1 < segments.length || (cinematic ? !intro.finished : position + 1 < lines.length); }
  function updateNext() { if (!next || !intro) return; next.hidden = !!bookPresentation || !remaining() || narrating(); }
  function advance(auto = true) {
    if (segmentIndex + 1 < segments.length) { segmentIndex++; renderSegment(auto); }
    else if (cinematic) intro.next();
    else if (position + 1 < lines.length) { position++; show(auto); }
  }
  function replayAll() {
    if (bookPresentation) { speech.replay(); return; }
    if (cinematic) { if (intro.paused) intro.resume(); speech.replay(); return; }
    // Replay repeats the page's own content and instructions, never feedback from attempts.
    const base = pageContent(stage); if (!base.length) return;
    lines = base.map(normalizeDialogue); position = 0; show(false, 0); speech.enable();
  }
  function pageContent(id) {
    if (id === 'assessment') return [approved.assessmentIntroduction, document.getElementById('current-question-title')?.textContent || approved.assessmentInstruction];
    return initial[id] || [];
  }
  function renderSegment(auto = true) {
    const entry=segments[segmentIndex];if(!entry)return;
    const ticket=++viewToken,entryStage=stage;
    // Finishing a bubble's narration moves straight on to the next bubble of the same stage.
    current={...entry,onComplete:()=>{if(destroyed||stage!==entryStage||ticket!==viewToken)return;advance(true);}};
    copy.textContent=entry.displayText;
    if (stage === 'opening' && openingDialogue) openingDialogue.textContent = `${name.textContent}: ${entry.displayText}`;
    progressLabel.textContent=segments.length>1?(segmentIndex+1)+' מתוך '+segments.length:'';
    progressLabel.hidden=segments.length<2;
    updateNext();
    characters.set(entry.character,'idle',entry.expression);speech.setLine(current,{auto:auto&&allowAutoSpeech()});
    saved.set(stage,{lines,position,segmentStart:entry.start});layout?.refresh();
  }
  function show(auto = true, offset = 0) {
    const entry = lines[position]; if (!entry) return;
    name.textContent = 'הינשופה'; proposal.hidden = true;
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
    // A resize or text-size change may repaginate the same text. It must not
    // start the narration again; replay remains an explicit learner action.
    if(limit!==segmentLimit)show(false,segments[segmentIndex]?.start||0);
  }});
  const cinema = document.getElementById('cinematic-stage');
  const sequencePause = document.getElementById('intro-pause');
  intro = createIntroSequence({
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
    'secret-3': [approved.secret3Introduction, approved.secret3Explanation, approved.secret3LetterIntroduction, approved.secret3SurnamePrompt],
    assessment: [approved.assessmentIntroduction, approved.assessmentInstruction],
    // The heading and the three-step list stay on the page; the owl says only what is not shown there.
    completion: [approved.completionAction]
  };
  function endBookPresentation() {
    if (!bookPresentation) return;
    viewToken++; speech.stop();
    replay.hidden = false;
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
      replay.hidden = true;
      panel.dataset.presentation = 'book'; next.hidden = true;
      progressLabel.hidden = true;
      // The owl stays in the stage guide. Book-specific replay/close actions
      // remain directly below the open book, so there is no duplicate replay.
      placeControls(document.getElementById('secret-1-guide-audio') || audioTray);
      speech.setLine(bookPresentation.entry); return;
    }
    if (stage === 'secret-1' && event.presentation === 'book-close') { endBookPresentation(); return; }
    if (stage === 'secret-1' && event.presentation === 'book-replay') { if (bookPresentation) speech.replay(); return; }
    endBookPresentation();
    cinematic = !!event.cinematic;
    lines = event.lines; position = event.position || 0;
    const target = event.inDialog ? document.querySelector('#component-dialog .dialog-surface') : stage === 'opening' && cinema ? cinema : stage === 'secret-1' ? document.getElementById('secret-1-guide') || document.getElementById(stage) : document.getElementById(stage);
    mount(target); show(!event.silent,event.segmentStart||0);
    // Feedback after an action is shown in the bubble only, so bring the bubble into view if it scrolled away.
    if (event.reveal) revealPanel();
  });
  function revealPanel() {
    const rect = panel.getBoundingClientRect?.(); if (!rect) return;
    const top = document.querySelector('.site-header')?.getBoundingClientRect?.().bottom || 0;
    if (rect.top >= top && rect.bottom <= (window.innerHeight || 0)) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }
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
      const feedback = id === 'completion' && document.getElementById('completion-feedback')?.textContent;
      const entries = feedback ? [feedback, ...initial[id]] : initial[id];
      presentDialogue(id, previous?.lines || entries, { position: previous?.position || 0, segmentStart:previous?.segmentStart||0 });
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
