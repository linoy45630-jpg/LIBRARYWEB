import { libraryBackgrounds } from './library-environment.js';

// Measured upper edges of the original gold shelf beams; source image unchanged.
export const shelfArtwork = Object.freeze({ xStart: 340, xEnd: 990, surfaces: [67,203,342,483,628,770,913,1060,1205,1350,1496] });
export const bookProportions = Object.freeze([{width:1.02,height:1},{width:.96,height:.98},{width:1.06,height:1.04},{width:1,height:.96}]);
const clamp = (min, value, max) => Math.max(min, Math.min(value, max));

export function coverTransform(viewport, image = libraryBackgrounds.main) {
  const scale = Math.max(viewport.width / image.width, viewport.height / image.height);
  const tokens = image.position.split(/\s+/);
  const fraction = (token, axis) => token === 'center' ? .5 : token === 'right' || token === 'bottom' ? 1 : token === 'left' || token === 'top' ? 0 : token?.endsWith('%') ? parseFloat(token)/100 : axis === 'x' ? 0 : .5;
  return { scale, left: (viewport.left || 0) + (viewport.width-image.width*scale)*fraction(tokens[0],'x'), top: (viewport.top || 0) + (viewport.height-image.height*scale)*fraction(tokens[1] || 'center','y') };
}

export function computeSecret1Shelf({ viewport, section = {left:0,top:0}, headerBottom = 90, footerHeight = 40, padding = 24 }) {
  if (viewport.width < 1200 || viewport.height < 600) return { mode:'flow' };
  const transform = coverTransform(viewport), gap = clamp(24, viewport.width*.025, 52);
  const bandLeft = transform.left+shelfArtwork.xStart*transform.scale, bandRight = transform.left+shelfArtwork.xEnd*transform.scale;
  const desiredHeight = clamp(230, viewport.height*.28, 288);
  const baseHeight = Math.min(desiredHeight, (bandRight-bandLeft-gap*3)/(.62*4.04));
  if (baseHeight < 200) return { mode:'flow' };
  const width = baseHeight*.62, books = bookProportions.map(proportion=>({width:width*proportion.width,height:baseHeight*proportion.height}));
  const maxHeight = Math.max(...books.map(book=>book.height));
  const surfaces = shelfArtwork.surfaces.map(sourceY=>({sourceY,y:transform.top+sourceY*transform.scale})).filter(surface=>surface.y-maxHeight>=headerBottom+20 && surface.y<=(viewport.top||0)+viewport.height-footerHeight-104);
  if (!surfaces.length) return {mode:'flow'};
  const surface = surfaces.at(-1), rowWidth = books.reduce((total,book)=>total+book.width,0)+gap*3;
  const left = (bandLeft+bandRight-rowWidth)/2, uiLeft = section.left+padding, uiWidth = Math.min(520,left-uiLeft-24);
  if (uiWidth < 440) return {mode:'flow'};
  let cursor = left+rowWidth;
  const rectangles = books.map(book=>{cursor-=book.width;const result={...book,left:cursor,top:surface.y-book.height,bottom:surface.y};cursor-=gap;return result;});
  return {mode:'anchored',sourceShelfY:surface.sourceY,baseline:surface.y,left:left-section.left,top:surface.y-maxHeight-section.top,width:rowWidth,maxHeight,baseHeight,bookWidth:width,gap,uiWidth,books:rectangles,transform};
}

export function initSecret1Shelf({ section, windowRef = window, documentRef = document } = {}) {
  const world = documentRef.getElementById?.('library-environment'), shelf = section.querySelector('.discovery-shelf');
  if (!world || !shelf || !section.style?.setProperty) return {refresh(){}};
  let frame = null;
  function update() {
    frame = null; if (section.hidden) return;
    const active = [...world.querySelectorAll('.environment-layer')].find(layer=>layer.className.split(/\s+/).includes('is-visible'))?.querySelector('img');
    if (windowRef.innerWidth >= 1200 && active?.getAttribute('src') !== libraryBackgrounds.main.path) { section.dataset.shelfMode='pending'; return; }
    const viewport = world.getBoundingClientRect(), sectionRect = section.getBoundingClientRect();
    const padding = parseFloat(windowRef.getComputedStyle?.(section).paddingLeft) || 24;
    const layout = computeSecret1Shelf({viewport,section:sectionRect,padding,headerBottom:documentRef.querySelector('.site-header')?.getBoundingClientRect().bottom || 90,footerHeight:documentRef.querySelector('.site-footer')?.getBoundingClientRect().height || 40});
    section.dataset.shelfMode = layout.mode;
    if (layout.mode !== 'anchored') return;
    const values = {'--secret-1-shelf-left':layout.left,'--secret-1-shelf-top':layout.top,'--secret-1-shelf-width':layout.width,'--secret-1-shelf-height':layout.maxHeight,'--secret-1-book-height':layout.baseHeight,'--secret-1-book-width':layout.bookWidth,'--secret-1-book-gap':layout.gap,'--secret-1-ui-width':layout.uiWidth};
    for (const [name,value] of Object.entries(values)) section.style.setProperty(name,value.toFixed(3)+'px');
    section.dataset.shelfSourceY = String(layout.sourceShelfY);
  }
  function refresh() { if (frame !== null) return; if (windowRef.requestAnimationFrame) frame=windowRef.requestAnimationFrame(update); else update(); }
  windowRef.addEventListener('resize',refresh); windowRef.addEventListener('scroll',refresh,{passive:true});
  windowRef.addEventListener('library-stage-change',refresh);
  if (globalThis.ResizeObserver) { const observer=new ResizeObserver(refresh); observer.observe(world); for (const selector of ['.site-header','.site-footer']) {const element=documentRef.querySelector(selector);if(element)observer.observe(element);} }
  if (globalThis.MutationObserver) new MutationObserver(refresh).observe(world,{attributes:true,subtree:true,attributeFilter:['class','src','data-background']});
  refresh(); return {refresh};
}
