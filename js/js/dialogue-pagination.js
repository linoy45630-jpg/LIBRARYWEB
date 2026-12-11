import { normalizeDialogue } from './dialogue-data.js';
import { narrationTimeAt } from './narration-audio.js';

// Keep every character, including whitespace, so segments join to the exact source.
export function splitDialogueText(text, limit = 100) {
  const chunks=[]; let rest=text;
  while (rest.length > limit) {
    const slice=rest.slice(0,limit+1), boundaries=[...slice.matchAll(/[.!?…,:;]\s+|\s+/g)];
    const natural=boundaries.filter(match=>/[.!?…,:;]/.test(match[0]) && match.index>limit*.3);
    const boundary=natural.at(-1)||boundaries.at(-1);
    // An unusually long word remains intact; CSS allows it to wrap inside the safe area.
    const end=boundary ? boundary.index+boundary[0].length : (rest.indexOf(' ',limit)+1 || rest.length);
    chunks.push(rest.slice(0,end));rest=rest.slice(end);
  }
  if(rest || !chunks.length)chunks.push(rest);
  return chunks;
}

export function paginateDialogue(source, limit = 100) {
  const entry=normalizeDialogue(source), chunks=splitDialogueText(entry.displayText,limit);
  const plain=text=>text.replace(/[\u0591-\u05c7]/g,'');
  let speechChunks;
  if (plain(entry.speechText)===plain(entry.displayText)) {
    const positions=[];
    for(let i=0;i<entry.speechText.length;i++)if(!/[\u0591-\u05c7]/.test(entry.speechText[i]))positions.push(i);
    positions.push(entry.speechText.length);
    let offset=0;
    speechChunks=chunks.map(chunk=>{const start=offset;offset+=plain(chunk).length;return entry.speechText.slice(positions[start],positions[offset]);});
  }
  const total=plain(entry.displayText).length||1;
  const timeAt=index=>narrationTimeAt(plain(chunks.slice(0,index).join('')).length/total,entry.recording);
  // A recorded line is cut at natural pauses so each page plays only its own words.
  const segmentAudio=index=>{
    if(chunks.length===1||!entry.audioSrc||!entry.recording)return null;
    const audioStart=timeAt(index), audioEnd=index+1<chunks.length?timeAt(index+1):null;
    return audioStart===null&&index>0?null:{audioStart:audioStart??0,audioEnd};
  };
  let offset=0;
  return chunks.map((displayText,index)=>{
    const start=offset;offset+=displayText.length;const timing=segmentAudio(index);
    return {...entry,displayText,text:displayText,speechText:chunks.length===1?entry.speechText:speechChunks?.[index]??normalizeDialogue(displayText).speechText,
      ...(timing||{}),
      audioSrc:chunks.length===1||timing?entry.audioSrc:null,audio:chunks.length===1||timing?entry.audio:null,start,end:offset};
  });
}
