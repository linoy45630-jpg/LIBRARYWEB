import { initSecret1Shelf } from './secret-1-shelf.js';
import { presentDialogue } from './dialogue-events.js';
// Scene-level reading geometry only; progression and narration stay in Secret 1.
export function initSecret1Reading({ section, reader, buttons, windowRef = window }) {
  if (!section.style?.setProperty || !reader.style?.setProperty) return { refresh() {} };
  let previousPhase = 'closed', lastHeight = null;
  function refresh() {
    if (reader.hidden) { previousPhase = 'closed'; return; }
    if (lastHeight !== reader.offsetHeight) {
      lastHeight = reader.offsetHeight;
      section.style.setProperty('--secret-1-reading-height', lastHeight + 'px');
    }
    const phase = section.dataset.bookState;
    if ((phase === 'opening' && previousPhase === 'closed') || (phase === 'closing' && previousPhase !== 'closing')) {
      reader.style.animation = 'none';
      const source = buttons.find(button => button.getAttribute('aria-expanded') === 'true')?.getBoundingClientRect();
      const target = reader.getBoundingClientRect();
      if (source && target.width && target.height) {
        reader.style.setProperty('--book-flight-x', (source.left + source.width / 2 - target.left - target.width / 2) + 'px');
        reader.style.setProperty('--book-flight-y', (source.top + source.height / 2 - target.top - target.height / 2) + 'px');
        reader.style.setProperty('--book-flight-scale', String(Math.min(source.width / target.width, source.height / target.height)));
      }
      reader.style.animation = '';
    }
    previousPhase = phase;
  }
  windowRef.addEventListener('resize', refresh);
  if (globalThis.ResizeObserver) new ResizeObserver(() => windowRef.requestAnimationFrame(refresh)).observe(reader);
  return { refresh };
}


// Presentation adapter only. The existing native close event remains the sole
// completion trigger in secret-1.js. No SCORM/progress/reporting code lives here.
export function initSceneBookPresentation({ dialog, cardSlot, windowRef = window, documentRef = document }) {
  const section=documentRef.querySelector('#secret-1'), get=id=>documentRef.querySelector('#'+id);
  const reader=get('secret-1-reading');
  if(!reader)return null; // Legacy DOM fixtures still exercise the unchanged controller contract.
  const spread=get('secret-1-open-book'), cover=get('secret-1-spread-cover');
  let buttons=[], currentIndex=null, timer=null, shelfLayout=null, readingLayout=null;
  const reduced=()=>windowRef.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
  const schedule=fn=>setTimeout(fn,600);
  function phase(value){
    section.dataset.bookState=value;spread.dataset.phase=value;
    get('secret-1-book-actions').hidden=value==='closed';
    buttons.forEach((button,index)=>{button.classList.toggle('is-reading',value!=='closed'&&index===currentIndex);button.setAttribute('aria-expanded',String(value!=='closed'&&index===currentIndex));});
    shelfLayout?.refresh();readingLayout?.refresh();
  }
  function cancel(){if(timer!==null)clearTimeout(timer);timer=null;}
  function finish(){if(section.dataset.bookState==='opening'){cancel();phase('open');}else if(section.dataset.bookState==='closing'){cancel();reader.hidden=true;phase('closed');get('secret-1-card').replaceChildren();currentIndex=null;}}
  dialog.addEventListener('close',()=>{
    if(reader.hidden)return;
    cancel();presentDialogue('secret-1',[],{presentation:'book-close'});
    // Native close is already being dispatched: the original tracking listener
    // runs now, without waiting for this purely visual closing animation.
    phase(reduced()?'closed':'closing');
    if(reduced()){reader.hidden=true;get('secret-1-card').replaceChildren();currentIndex=null;}
    else timer=schedule(finish);
  });
  get('secret-1-close-book').addEventListener('click',()=>dialog.close());
  get('secret-1-replay').addEventListener('click',()=>{if(dialog.open)presentDialogue('secret-1',[],{presentation:'book-replay'});});
  section.addEventListener('keydown',event=>{if(event.key==='Escape'&&dialog.open){event.preventDefault();dialog.close();}});
  cover.addEventListener('animationend',event=>{if(event.target===cover)finish();});
  return {
    open(index){
      cancel();currentIndex=index;reader.hidden=false;
      get('secret-1-book-title').textContent=get('dialog-title').textContent;
      get('secret-1-book-copy').textContent=get('dialog-copy').textContent;
      const target=get('secret-1-card');target.replaceChildren(...cardSlot.children);target.hidden=cardSlot.hidden;
      get('secret-1-page-vignette').hidden=!cardSlot.hidden;
      get('secret-1-spread-cover-title').textContent=index+1;section.dataset.coverNumber=String(index+1);
      // Open the existing element non-modally and keep it hidden. Its native
      // .close() API and close-event task are unchanged; no showModal/backdrop.
      dialog.hidden=true;dialog.open=true;
      phase(reduced()?'open':'opening');if(!reduced())timer=schedule(finish);
    },
    focus(){get('secret-1-book-title').focus({preventScroll:true});},
    attach(items){
      buttons=items;
      buttons.forEach(button=>{
        button.removeAttribute?.('aria-haspopup');button.setAttribute('aria-controls','secret-1-reading');button.setAttribute('aria-expanded','false');
        const number=button.querySelector('.book-number'), state=button.querySelector('.book-state');
        const edge=documentRef.createElement('span');edge.className='book-edge';edge.setAttribute('aria-hidden','true');
        const front=documentRef.createElement('span');front.className='book-cover';front.append(number);
        state.className='book-state visually-hidden';button.replaceChildren(edge,front,state);
        const locked=()=>button.classList.toggle('is-locked',button.disabled);
        locked();if(globalThis.MutationObserver)new MutationObserver(locked).observe(button,{attributes:true,attributeFilter:['disabled']});
      });
      shelfLayout=initSecret1Shelf({section,windowRef,documentRef});readingLayout=initSecret1Reading({section,reader,buttons,windowRef});
      const chrome=['.site-header','.review-banner','.site-footer'].map(selector=>documentRef.querySelector(selector)).filter(Boolean);
      const resize=()=>section.style?.setProperty('--secret-1-chrome',Math.ceil(chrome.reduce((height,node)=>height+node.getBoundingClientRect().height,0))+'px');
      resize();windowRef.addEventListener?.('resize',resize);
      if(globalThis.ResizeObserver){const observer=new ResizeObserver(resize);chrome.forEach(node=>observer.observe(node));}
    }
  };
}
