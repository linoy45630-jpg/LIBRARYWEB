import { paginateDialogue } from '../js/dialogue-pagination.js';
import assert from 'node:assert/strict';
import { createSpeechController } from '../js/speech-controller.js';
import { createCharacters } from '../js/character-controller.js';
import { initDialogueController } from '../js/dialogue-controller.js';
import { approved } from '../js/content.js';
import { subscribeDialogue, presentDialogue } from '../js/dialogue-events.js';
import { createTestDocument } from './dom-fixture.mjs';

export function runNarrationTests() {
  const results = [];
  const test = (name, action) => { action(); results.push({ test: name, passed: true }); };
  let utterances = [], cancels = 0, states = [], available = [{name:'Microsoft Hila Desktop',lang:'he-IL',voiceURI:'hebrew'}];
  const synth = { getVoices: () => available, cancel: () => cancels++, speak: u => utterances.push(u), pause() {}, resume() {} };
  class Utterance { constructor(text) { this.text = text; } }
  const speech = createSpeechController({ synthesis: synth, Utterance, onState: state => states.push(state) });
  // The owl is the only guide; a second owl line stands in for any following dialogue.
  const owl = {character:'owl',text:'שלום'}, tuli = {character:'owl',text:'בואו נמשיך!'};
  test('No narration before explicit audio interaction', () => { speech.setLine(owl); assert.equal(utterances.length,0); });
  test('Enable chooses Hebrew voice and child-friendly rate', () => { speech.enable(); assert.equal(utterances[0].lang,'he-IL'); assert.equal(utterances[0].voice,available[0]); assert.equal(utterances[0].rate,.85); });
  test('Animation lifecycle follows start, pause, resume and end', () => { utterances.at(-1).onstart(); assert.equal(speech.state,'speaking'); speech.pause(); assert.equal(speech.state,'paused'); speech.resume(); assert.equal(speech.state,'speaking'); utterances.at(-1).onend(); assert.equal(speech.state,'idle'); });
  test('Replay keeps exact current line and cancels previous audio', () => { const count=cancels; speech.replay(); assert.equal(utterances.at(-1).text,owl.text); assert.ok(cancels>count); });
  test('New dialogue cancels narration; stale callbacks cannot change scene', () => { const previous=utterances.at(-1); speech.setLine(tuli); utterances.at(-1).onstart(); previous.onend(); previous.onerror(); assert.equal(speech.state,'speaking'); assert.equal(utterances.at(-1).text,tuli.text); });
  test('One Hebrew voice is shared when no second voice exists', () => assert.equal(utterances.at(-1).voice,available[0]));
  test('The owl (ינשופה) prefers a female Hebrew voice, and no other speaker can be configured', () => { available.push({name:'Other',lang:'he-IL',voiceURI:'other'}); speech.setVoicePreference('tuli',{voiceURI:'other'}); speech.setLine(owl); assert.equal(utterances.at(-1).voice.name,'Microsoft Hila Desktop'); available.push({name:'Microsoft Asaf',lang:'he-IL',voiceURI:'asaf'}); speech.setVoicePreference('owl',{voiceURI:'asaf'}); speech.setLine(owl); assert.equal(utterances.at(-1).voice.name,'Microsoft Hila Desktop'); speech.setVoicePreference('owl',{voiceURI:''}); available.pop(); available.pop(); });
  test('Mute cancels, survives new lines, and replay never unmutes', () => { speech.toggleMute(); const count=utterances.length; speech.setLine(tuli); speech.replay(); assert.equal(utterances.length,count); assert.equal(speech.muted,true); speech.toggleMute(); assert.equal(utterances.length,count); speech.replay(); assert.equal(utterances.length,count+1); });
  test('Stop invalidates callbacks including completion callback', () => { let called=false; speech.setLine({...owl,onComplete:()=>called=true}); const old=utterances.at(-1); speech.stop(); old.onstart(); old.onend(); assert.equal(called,false); assert.equal(speech.state,'idle'); });
  test('Speech errors return recoverable state', () => { speech.replay(); utterances.at(-1).onerror(); assert.equal(speech.state,'error'); speech.replay(); utterances.at(-1).onstart(); assert.equal(speech.state,'speaking'); });
  test('Missing Hebrew voice fails gracefully without unrelated voice', () => { available=[{name:'English',lang:'en-US'}]; const count=utterances.length; speech.setLine(owl); assert.equal(speech.state,'unavailable'); assert.equal(utterances.length,count); });
  // Updated to the current voice logic: the ינשופה falls back to any Hebrew voice when no female voice is known.
  test('A generic Hebrew voice is used as the owl fallback', () => { available=[{name:'Generic Hebrew',lang:'he-IL',voiceURI:'generic'}]; const count=utterances.length; speech.setLine(owl); assert.equal(utterances.length,count+1); assert.equal(utterances.at(-1).voice.name,'Generic Hebrew'); speech.stop(); });
  test('Missing speech API does not throw', () => { const missing=createSpeechController({synthesis:null,Utterance:null}); missing.setLine(owl); assert.equal(missing.enable(),false); assert.equal(missing.state,'unavailable'); });
  test('The owl remains the single visual guide for every dialogue speaker', () => { const document=createTestDocument(); const characters=createCharacters(document); assert.equal(characters.element.querySelectorAll('img').length,1); characters.set('owl','speaking'); assert.equal(characters.element.children[0].dataset.state,'speaking'); assert.equal(characters.element.children[0].className.includes('is-active'),true); assert.ok(characters.element.children[0].children[0].src.endsWith('owl-welcome.png')); });
  test('Dialogue events preserve speaker and exact text without learning mutation', () => { let received; const remove=subscribeDialogue(event=>received=event); presentDialogue('secret-2',[owl,tuli]); assert.equal(received.lines[1].text,tuli.text); assert.equal(received.lines[1].character,'owl'); remove(); });
  test('Silent review does not automatically replay saved narration', () => { available=[{name:'Microsoft Hila Desktop',lang:'he-IL',voiceURI:'hila'}]; const count=utterances.length; speech.setLine(owl,{auto:false}); assert.equal(utterances.length,count); });
  test('Integrated controls match characters and navigation cancels stale speech', () => {
    const originalDocument=globalThis.document, originalWindow=globalThis.window, originalSynth=globalThis.speechSynthesis, originalUtterance=globalThis.SpeechSynthesisUtterance;
    const document=createTestDocument(), handlers={};
    document.getElementById=id=>document.querySelector('#'+id);
    for (const id of ['opening','secret-1','secret-2','secret-3','assessment','completion','component-dialog']) { const node=document.createElement('section'); node.id=id; document.append(node); }
    const start=document.createElement('button');start.id='intro-start';document.querySelector('#opening').append(start);
    const storyboard=document.createElement('div');storyboard.id='intro-storyboard';storyboard.hidden=true;document.querySelector('#opening').append(storyboard);
    const cinema=document.createElement('div');cinema.id='cinematic-stage';storyboard.append(cinema);
    const openingAudio=document.createElement('div');openingAudio.id='opening-audio';openingAudio.hidden=true;document.querySelector('#opening').append(openingAudio);
    const pause=document.createElement('button');pause.id='intro-pause';pause.hidden=true;openingAudio.append(pause);
    const skip=document.createElement('button');skip.id='intro-skip';openingAudio.append(skip);
    const openingText=document.createElement('p');openingText.id='opening-dialogue-text';document.querySelector('#opening').append(openingText);
    globalThis.document=document; globalThis.window={addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)}; globalThis.speechSynthesis=synth; globalThis.SpeechSynthesisUtterance=Utterance;
    try {
      const utteranceCount=utterances.length;
      let openingCompleted=0;const {panel,speech:integrated,environment}=initDialogueController({onOpeningComplete:()=>openingCompleted++});
      assert.equal(panel.querySelector('strong').textContent,'');
      assert.equal(utterances.length,utteranceCount);assert.equal(storyboard.hidden,true);
      start.click();assert.equal(storyboard.hidden,false);assert.equal(openingAudio.hidden,false);
      assert.equal(panel.querySelector('strong').textContent,'הינשופה');
      assert.equal(panel.querySelector('p').textContent,approved.openingNarration);
      assert.equal(openingText.textContent,`הינשופה: ${approved.openingNarration}`);
      assert.equal(utterances.at(-1).text,approved.openingNarration);
      start.click();assert.equal(utterances.length,utteranceCount+1);
      assert.equal(panel.className.includes('is-compact'),false);
      assert.equal(panel.querySelector('p').hidden,false);
      const old=utterances.at(-1); old.onstart();assert.equal(pause.hidden,false);
      assert.equal(panel.querySelector('.guide-character').dataset.state,'speaking');
      old.onend();assert.equal(openingCompleted,1);
      handlers['library-stage-change'][0]({detail:'secret-2'});
      utterances.at(-1).onstart(); old.onend(); assert.equal(integrated.state,'speaking');
      assert.equal(panel.querySelector('p').textContent,paginateDialogue(approved.secret2Introduction)[0].displayText);
      assert.equal(panel.className.includes('is-compact'),false);
      assert.equal(panel.querySelector('p').hidden,false);
      handlers['library-stage-change'][0]({detail:'opening'});assert.equal(storyboard.hidden,true);assert.equal(start.hidden,false);assert.equal(environment.current,'entrance');
      handlers['library-stage-change'][0]({detail:'completion'});assert.equal(integrated.state,'pending');integrated.stop();assert.equal(integrated.state,'idle');
    } finally { globalThis.document=originalDocument; globalThis.window=originalWindow; globalThis.speechSynthesis=originalSynth; globalThis.SpeechSynthesisUtterance=originalUtterance; }
  });
  return results;
}
