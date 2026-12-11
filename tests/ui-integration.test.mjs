import assert from 'node:assert/strict';
import { createTestDocument } from './dom-fixture.mjs';
import { initSecret1 } from '../js/secret-1.js';
import { paginateDialogue } from '../js/dialogue-pagination.js';
import { approved } from '../js/content.js';
import { initDialogueController } from '../js/dialogue-controller.js';

function fixture(scene=true,reduced=true){
 const previous={document:globalThis.document,window:globalThis.window};const document=createTestDocument(),nodes={},listeners={};
 document.getElementById=id=>document.querySelector('#'+id);
 const add=(id,parent=document,tag='div')=>{const n=document.createElement(tag);n.id=id;nodes[id]=n;parent.append(n);return n;};
 const section=add('secret-1');section.dataset.bookState='closed';
 for(const id of ['opening','secret-2','secret-3','assessment','completion'])add(id);
 add('secret-2-title',nodes['secret-2']);
 for(const id of ['discovery-books','books-status','secret-1-summary','secret-1-next'])add(id,section);
 nodes['secret-1-summary'].hidden=true;
 const dialog=add('component-dialog',document,'dialog');for(const id of ['dialog-title','dialog-copy','dialog-book-card'])add(id,dialog);
 const oldClose=add('old-close',dialog,'button');oldClose.className='close-dialog';
 if(scene){
  add('secret-1-title',section);add('secret-1-guide-zone',section);add('secret-1-guide',nodes['secret-1-guide-zone']);add('secret-1-guide-audio',nodes['secret-1-guide-zone']);
  const reader=add('secret-1-reading',section);reader.hidden=true;
  const spread=add('secret-1-open-book',reader);for(const id of ['secret-1-book-title','secret-1-book-copy','secret-1-card','secret-1-page-vignette'])add(id,spread);
  const cover=add('secret-1-spread-cover',spread);add('secret-1-spread-cover-title',cover);
  add('secret-1-tuli',reader);add('secret-1-book-audio',reader);const actions=add('secret-1-book-actions',reader);add('secret-1-close-book',actions,'button');add('secret-1-replay',actions,'button');
 }
 let nativeModals=0;const modal=dialog.showModal.bind(dialog);dialog.showModal=()=>{nativeModals++;modal();};
 const window={location:{hash:''},matchMedia:()=>({matches:reduced}),addEventListener(type,handler){(listeners[type]??=[]).push(handler);},removeEventListener(){}};
 globalThis.document=document;globalThis.window=window;let completed=0;initSecret1({onComplete:()=>completed++});
 return {document,window,nodes,dialog,get completed(){return completed;},get nativeModals(){return nativeModals;},get books(){return nodes['discovery-books'].querySelectorAll('button');},locks(){return this.books.map(b=>b.disabled);},stage(id){for(const fn of listeners['library-stage-change']||[])fn({detail:id});},restore(){globalThis.document=previous.document;globalThis.window=previous.window;}};
}
export async function runUiIntegrationTests(){
 const results=[],test=(name,check)=>{check();results.push({name,passed:true});};
 const texts=[];function collect(value){if(typeof value==='string')texts.push(value);else if(value&&typeof value==='object')Object.values(value).forEach(collect);}collect(approved);
 test('All approved wording and pronunciation survive segmentation verbatim',()=>{for(const text of texts)for(const limit of [20,44,68,100]){const pages=paginateDialogue(text,limit);assert.equal(pages.map(p=>p.displayText).join(''),text);assert.equal(pages.map(p=>p.speechText).join('').replace(/[\u0591-\u05c7]/g,''),text);}});
 const traces=[];
 for(const scene of [false,true]){
  const f=fixture(scene),trace=[];
  try{
   trace.push(f.locks());f.books[3].click();assert.equal(f.dialog.open,false);
   for(let index=0;index<4;index++){f.books[index].click();trace.push([f.dialog.open,f.completed,f.nodes['secret-1-next'].disabled]);if(scene){assert.equal(f.nodes['secret-1-book-copy'].textContent,approved.books[index].text);assert.equal(f.nodes['secret-1-card'].hidden,index<2);}f.dialog.close();trace.push([f.locks(),f.completed,f.nodes['secret-1-next'].disabled]);}
   f.books[0].click();f.dialog.close();trace.push(f.completed);traces.push(trace);
   test((scene?'Scene':'Legacy contract')+' completes once and retains sequential review',()=>{assert.equal(f.completed,1);assert.deepEqual(f.locks(),[false,false,false,false]);});
   if(scene)test('Large books never invoke native modal presentation',()=>assert.equal(f.nativeModals,0));
  }finally{f.restore();}
 }
 test('Scene UI preserves the exact legacy progression and completion event trace',()=>assert.deepEqual(traces[1],traces[0]));
 const originalTimer=globalThis.setTimeout,originalClear=globalThis.clearTimeout;const pending=[];globalThis.setTimeout=fn=>{pending.push(fn);return pending.length;};globalThis.clearTimeout=()=>{};
 const f=fixture(true,false);
 try{
  f.books[0].click();test('Opening animation does not complete a book',()=>{assert.equal(f.nodes['secret-1'].dataset.bookState,'opening');assert.deepEqual(f.locks(),[false,true,true,true]);});
  f.dialog.close();test('Tracking close is immediate and never waits for a visual timer',()=>{assert.equal(f.nodes['secret-1'].dataset.bookState,'closing');assert.deepEqual(f.locks(),[false,false,true,true]);assert.equal(f.document.activeElement,f.books[0]);});
  pending.at(-1)();test('Finishing the closing animation changes presentation only',()=>{assert.equal(f.nodes['secret-1-reading'].hidden,true);assert.deepEqual(f.locks(),[false,false,true,true]);assert.equal(f.completed,0);});
 }finally{f.restore();globalThis.setTimeout=originalTimer;globalThis.clearTimeout=originalClear;}
 const ui=fixture(true),saved={synthesis:globalThis.speechSynthesis,Utterance:globalThis.SpeechSynthesisUtterance,storage:globalThis.localStorage};let controller,spoken=[];
 try{
  globalThis.speechSynthesis={getVoices:()=>[{name:'Microsoft Hila Desktop',lang:'he-IL',voiceURI:'test'}],speak:u=>spoken.push(u),cancel(){}};globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};globalThis.localStorage={getItem:()=>null,setItem(){}};
  controller=initDialogueController();ui.stage('secret-1');const copy=controller.panel.querySelector('.speech-bubble-inner').querySelector('p');const buttons=ui.nodes['secret-1-guide-audio'].querySelectorAll('button');
  const continueButton=buttons.find(button=>button.getAttribute('aria-label')==='להמשך הדיאלוג');const replayButton=buttons.find(button=>button.getAttribute('aria-label')==='השמעה חוזרת של התוכן וההנחיות בעמוד הזה');
  test('Without narration, a long dialogue offers a Continue control outside the bubble',()=>{assert.ok(controller.pagination.segments.length>1);assert.equal(continueButton.querySelector('span').textContent,'המשך');assert.equal(continueButton.hidden,false);});
  controller.speech.enable();test('Only the visible segment is narrated, and Continue is not needed while the owl speaks',()=>{assert.equal(spoken.at(-1).text,copy.textContent);assert.equal(continueButton.hidden,true);});
  spoken.at(-1).onstart();spoken.at(-1).onend();test('Finishing a segment moves on to the next one by itself',()=>{assert.equal(controller.pagination.index,1);assert.equal(spoken.at(-1).text,copy.textContent);});
  const stale=spoken.at(-1);replayButton.click();test('Replay starts again from the first thing the owl said in this stage',()=>{assert.equal(controller.pagination.index,0);assert.equal(spoken.at(-1).text,copy.textContent);});
  stale.onend();test('Replay invalidates old callbacks',()=>assert.equal(controller.pagination.index,0));
  ui.books[0].click();test('The owl narrates full book content while guide text stays separate',()=>{assert.equal(controller.speech.current.speaker,'owl');assert.equal(spoken.at(-1).text,approved.books[0].text);assert.notEqual(copy.textContent,approved.books[0].text);});
  ui.nodes['secret-1'].dispatch('keydown',{key:'Escape'});test('Escape closes with original focus and progression',()=>{assert.equal(ui.dialog.open,false);assert.deepEqual(ui.locks(),[false,false,true,true]);assert.equal(ui.document.activeElement,ui.books[0]);});
 }finally{controller?.destroy();ui.restore();globalThis.speechSynthesis=saved.synthesis;globalThis.SpeechSynthesisUtterance=saved.Utterance;globalThis.localStorage=saved.storage;}
 return results;
}
