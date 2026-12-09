import assert from 'node:assert/strict';
import { createIntroSequence, introScenes } from '../js/cinematic-intro.js';
import { createSpeechController } from '../js/speech-controller.js';
import { approved } from '../js/content.js';

export function runCinematicTests() {
  const results=[];
  const test=(name,action)=>{action();results.push({test:name,passed:true});};
  let scenes=[], finished=0, cancelled=0, pauses=0, resumes=0;
  const intro=createIntroSequence({onScene:(line,index)=>scenes.push({line,index}),onFinish:()=>finished++,onCancel:()=>cancelled++,onPause:()=>pauses++,onResume:()=>resumes++});
  test('Opening contains one approved owl narration without Tuli',()=>{
    assert.equal(introScenes.length,1);
    assert.equal(introScenes[0].text,approved.openingNarration);
    assert.equal(introScenes[0].character,'owl');
    assert.equal(introScenes[0].text.includes('תולי'),false);
  });
  test('Start displays the owl narration and ignores a double start',()=>{assert.equal(intro.start(),true);assert.equal(intro.start(),false);assert.equal(intro.index,0);assert.equal(scenes.length,1);assert.equal(finished,0);});
  test('Pause and resume use the compact audio hooks',()=>{intro.pause();assert.equal(pauses,1);assert.equal(intro.paused,true);intro.resume();assert.equal(resumes,1);assert.equal(intro.paused,false);});
  test('Speech completion advances automatically to the first stage callback',()=>{scenes.at(-1).line.onComplete();assert.equal(intro.finished,true);assert.equal(finished,1);});
  test('Replay resets opening; old callbacks cannot skip the new first scene',()=>{const old=scenes.at(-1).line.onComplete;intro.start();old();assert.equal(intro.index,0);assert.equal(intro.finished,false);});
  test('Skip cancels pending speech and reveals continuation',()=>{const old=scenes.at(-1).line.onComplete;const count=cancelled;intro.skip();old();assert.equal(intro.finished,true);assert.equal(intro.index,0);assert.ok(cancelled>count);});
  test('Manual skip works without audio and stale callbacks cannot finish twice',()=>{const count=finished;intro.start();const old=scenes.at(-1).line.onComplete;intro.skip();old();assert.equal(intro.finished,true);assert.equal(finished,count+1);});
  let spoken=[], callbacks=[], states=[], cancellations=0;
  const synthesis={getVoices:()=>[{lang:'he-IL',name:'Microsoft Hila Desktop',voiceURI:'hila'}],speak:u=>spoken.push(u),cancel:()=>cancellations++};
  class Utterance {constructor(text){this.text=text;}}
  const speech=createSpeechController({synthesis,Utterance,onState:s=>states.push(s),schedule:fn=>{callbacks.push(fn);return callbacks.length;},clearSchedule:()=>{}});
  test('Initial load without user activation makes no autoplay attempt',()=>{speech.setLine(introScenes[0]);assert.equal(speech.attemptAutoplay({isActive:false,hasBeenActive:false}),false);assert.equal(spoken.length,0);});
  test('Allowed user activation starts the single narration',()=>{speech.attemptAutoplay({isActive:true});assert.equal(spoken.length,1);assert.equal(spoken[0].text,approved.openingNarration);});
  test('Blocked browser policy returns an actionable state',()=>{spoken.at(-1).onerror({error:'not-allowed'});assert.equal(speech.state,'blocked');speech.enable();assert.equal(speech.state,'pending');});
  test('No-start watchdog reports blocked playback without advancing dialogue',()=>{let ended=false;speech.setLine({...introScenes[0],onComplete:()=>ended=true});callbacks.at(-1)();assert.equal(speech.state,'blocked');assert.equal(ended,false);});
  test('Watchdog cannot stop a started line or a newer replay',()=>{speech.replay();const obsolete=callbacks.at(-1);speech.replay();spoken.at(-1).onstart();obsolete();callbacks.at(-1)();assert.equal(speech.state,'speaking');});
  test('Pause before speech starts cancels queued audio; resume retries current line',()=>{speech.setLine(introScenes[0]);const old=spoken.at(-1);speech.pause();old.onstart();assert.equal(speech.state,'paused');speech.resume();assert.equal(speech.state,'pending');assert.equal(spoken.at(-1).text,introScenes[0].text);});
  test('Mute remains effective for the opening narration',()=>{speech.toggleMute();const count=spoken.length;speech.setLine(introScenes[0]);speech.attemptAutoplay({hasBeenActive:true});assert.equal(spoken.length,count);assert.equal(speech.muted,true);speech.stop();assert.ok(cancellations>0);});
  return results;
}
