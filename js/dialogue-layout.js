// Source-pixel anchors, inspected on the unchanged illustrations.
export const characterAnchors = Object.freeze({
  owl:{width:490,height:503,mouthX:268,mouthY:160,visibleHeight:493},
  tuli:{width:432,height:710,mouthX:320,mouthY:275,visibleHeight:675},
  confused:{width:390,height:710,mouthX:290,mouthY:296,visibleHeight:679}
});
export const bubbleAnchor = Object.freeze({width:754,height:466,tailX:636,tailY:452});

export function initDialogueLayout({panel,body,audioTray,copy,inner,name,onResize=()=>{},windowRef=window}) {
  if(!panel.style?.setProperty)return {refresh(){},fit:()=>100};
  panel.classList.add('dialogue-anchored');
  let frame=null, disposed=false;
  function refresh() {
    if(!panel.offsetWidth)return;
    const cinematic=panel.className.split(/\s+/).includes('is-cinematic'), requestedSpeaker=panel.dataset.speaker||'owl';
    if(!cinematic){
      panel.classList.add('dialogue-flow');
      panel.style.removeProperty('height'); panel.style.removeProperty('--dialogue-mouth-line');
      body.style.removeProperty('width'); body.style.removeProperty('left'); body.style.removeProperty('top');
      audioTray.style.removeProperty('top');
      panel.querySelectorAll('.guide-character').forEach(figure=>{figure.style.removeProperty('left');figure.style.removeProperty('top');});
      return;
    }
    panel.classList.remove('dialogue-flow');
    const width=panel.clientWidth, figures=[...panel.querySelectorAll('.guide-character')];
    const sizes=figures.map(figure=>{
      const image=figure.querySelector('img'), meta=characterAnchors[figure.dataset.artwork==='confused'?'confused':figure.dataset.character];
      const height=parseFloat(windowRef.getComputedStyle(image).height), artWidth=height*meta.width/meta.height;
      return {figure,meta,height,width:artWidth};
    });
    const owl=sizes.find(item=>item.figure.dataset.character==='owl'), tuli=sizes.find(item=>item.figure.dataset.character==='tuli');
    const speaker=sizes.some(item=>item.figure.dataset.character===requestedSpeaker)?requestedSpeaker:'owl';
    const active=sizes.find(item=>item.figure.dataset.character===speaker)||owl;
    if(!active)return;
    const narrow=width<360, gap=12;
    let bubbleWidth,bodyX;
    if(cinematic && width>=620){bubbleWidth=Math.min(480,width-(owl?.width||0)-(tuli?.width||0)-gap*2);bodyX=(width-bubbleWidth)/2;}
    else if(cinematic || narrow){bubbleWidth=Math.min(width,cinematic?360:320);bodyX=speaker==='tuli'?width-bubbleWidth:0;}
    else {bubbleWidth=Math.min(420,width-active.width-gap);bodyX=speaker==='tuli'?active.width+gap:0;}
    const cssMaximum=parseFloat(windowRef.getComputedStyle(body).maxWidth);
    bubbleWidth=Math.max(150,Math.min(bubbleWidth,Number.isFinite(cssMaximum)?cssMaximum:Infinity));
    if((cinematic&&width<620)||narrow)bodyX=speaker==='tuli'?width-bubbleWidth:0;
    body.style.width=bubbleWidth+'px';body.style.left=bodyX+'px';body.style.top='0px';
    const adaptiveBubble=windowRef.getComputedStyle(body).aspectRatio==='auto';
    const bubbleHeight=adaptiveBubble?Math.max(body.offsetHeight,body.scrollHeight):bubbleWidth*bubbleAnchor.height/bubbleAnchor.width;
    const mouthLine=adaptiveBubble?bubbleHeight*.9:bubbleHeight*bubbleAnchor.tailY/bubbleAnchor.height;
    panel.style.setProperty('--dialogue-mouth-line',mouthLine+'px');
    let bottom=bubbleHeight; const positions=new Map();
    for(const item of sizes){
      let left;
      if(cinematic && width>=620) left=item.figure.dataset.character==='owl'?bodyX+bubbleWidth+gap:bodyX-gap-item.height*item.meta.visibleHeight/item.meta.height*.16-item.meta.mouthX/item.meta.height*item.height;
      else left=item.figure.dataset.character==='owl'?width-item.width:0;
      const top=mouthLine-item.meta.mouthY/item.meta.height*item.height;
      item.figure.style.left=left+'px';item.figure.style.top=top+'px';
      positions.set(item.figure,left);
      item.figure.dataset.mouthY=String(mouthLine);
      if(cinematic || item.figure===active.figure || panel.closest('#secret-1'))bottom=Math.max(bottom,top+item.height);
    }
    const mouthX=positions.get(active.figure)+active.meta.mouthX/active.meta.height*active.height;
    const tailFraction=speaker==='tuli'?1-bubbleAnchor.tailX/bubbleAnchor.width:bubbleAnchor.tailX/bubbleAnchor.width;
    const tailGap=parseFloat(windowRef.getComputedStyle(panel).getPropertyValue('--dialogue-tail-gap'))||80;
    const alignedLeft=mouthX-tailFraction*bubbleWidth+(speaker==='tuli'?tailGap:-tailGap);
    body.style.left=Math.max(0,Math.min(width-bubbleWidth,alignedLeft))+'px';
    audioTray.style.top=(bottom+12)+'px';
    panel.style.height=(bottom+(audioTray.offsetHeight?audioTray.offsetHeight+12:0))+'px';
  }
  function fit(entry,paginate) {
    refresh();
    if(!inner.clientHeight)return 100;
    let limit=100, pages;
    const previous=copy.textContent;
    do {
      pages=paginate(entry,limit);
      const fits=pages.every(page=>{copy.textContent=page.displayText;return inner.scrollHeight<=inner.clientHeight+1&&inner.scrollWidth<=inner.clientWidth+1;});
      if(fits)break;
      limit-=8;
    } while(limit>=20);
    copy.textContent=previous;
    return Math.max(20,limit);
  }
  function schedule(){if(disposed||frame!==null)return;frame=windowRef.requestAnimationFrame(()=>{frame=null;refresh();onResize();});}
  windowRef.addEventListener('resize',schedule);
  let observer;
  if(globalThis.ResizeObserver){observer=new ResizeObserver(schedule);observer.observe(panel);observer.observe(audioTray);}
  document.fonts?.ready?.then(schedule);
  return {refresh,fit,destroy(){disposed=true;observer?.disconnect();windowRef.removeEventListener?.('resize',schedule);if(frame!==null)windowRef.cancelAnimationFrame(frame);}};
}
