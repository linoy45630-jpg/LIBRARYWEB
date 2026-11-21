import { writeFile } from 'node:fs/promises';
const runners=[['secret-1','runSecret1Tests'],['secret-2','runSecret2Tests'],['secret-3','runSecret3Tests'],['assessment','runAssessmentTests'],['revised-flow','runRevisedFlowTests'],['narration','runNarrationTests'],['cinematic-intro','runCinematicTests'],['immersive-library','runImmersiveTests'],['scorm','runScormTests'],['ui-integration','runUiIntegrationTests']];
const results=[];
for(const [file,runner] of runners){try{const module=await import('./'+file+'.test.mjs');const checks=await module[runner]();results.push({suite:file,count:checks.length,checks});console.log(file+': '+checks.length+' passed');}catch(error){console.error(file+': '+error.stack);process.exitCode=1;break;}}
if(!process.exitCode){console.log('Total: '+results.reduce((sum,r)=>sum+r.count,0));if(process.env.UI_TEST_REPORT_PATH)await writeFile(process.env.UI_TEST_REPORT_PATH,JSON.stringify(results,null,2));}
