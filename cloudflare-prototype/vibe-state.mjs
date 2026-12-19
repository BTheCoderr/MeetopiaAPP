import {getTheme,isBridgeChoice,validateCreation} from './vibe-themes.mjs';
const roles=['alpha','beta'];
const other=r=>r==='alpha'?'beta':'alpha';
const curveball={id:'curveball-first-adventure',title:'THE CURVEBALL',subtitle:'Choose privately. Reveal together.',prompt:'You have one free evening. Which plan feels more like you?',options:[{id:'explore',label:'Go somewhere new and explore'},{id:'cozy',label:'Find a cozy spot and talk for hours'}]};
const real={id:'real-talk-connection',title:'THE REAL TALK',subtitle:'No perfect answers. Just a real conversation.',prompt:'What helps you feel understood when meeting someone new?'};
export function startVibe(sessionId,themeId){
 if(!getTheme(themeId)||typeof sessionId!=='string')return null;
 return {sessionId,themeId,index:0,completed:false,answers:{},ready:[],contributions:{},approvals:[],revision:0,finalCreation:null};
}
export function applyVibe(s,role,m){
 if(!s||!roles.includes(role)||!m||m.sessionId!==s.sessionId||s.completed)return null;
 const n=structuredClone(s);
 if(m.type==='vibe-room-next'){
  if(n.index===3||n.ready.includes(role)||(n.index===1&&Object.keys(n.answers).length!==2))return null;
  n.ready.push(role);if(n.ready.length===2){n.ready=[];n.answers={};n.index++;}
 }else if(m.type==='vibe-room-answer'){
  if(n.index!==1||n.answers[role]||!curveball.options.some(o=>o.id===m.choice))return null;n.answers[role]=m.choice;
 }else if(m.type==='vibe-room-contribute'){
  if(n.index!==3||!isBridgeChoice(n.themeId,role==='alpha'?'activity':'setting',m.choice)||n.contributions[role]===m.choice)return null;
  n.contributions[role]=m.choice;n.revision++;n.approvals=[];
 }else if(m.type==='vibe-room-approve'){
  if(n.index!==3||Object.keys(n.contributions).length!==2||!Number.isInteger(m.revision)||m.revision!==n.revision||m.share!==true||n.approvals.includes(role))return null;
  n.approvals.push(role);
  if(n.approvals.length===2){n.finalCreation=validateCreation({themeId:n.themeId,activity:n.contributions.alpha,setting:n.contributions.beta});if(!n.finalCreation)return null;n.completed=true;}
 }else return null;
 return n;
}
export function vibeSnapshot(s,role){
 if(!s||!roles.includes(role))return null;
 const t=getTheme(s.themeId),peer=other(role),both=Object.keys(s.answers).length===2,contributed=Object.keys(s.contributions).length===2;
 const round=s.index===0?{id:'spark-'+s.themeId,title:'THE SPARK',subtitle:'A story behind your chosen theme.',prompt:t.spark}:s.index===1?curveball:s.index===2?real:{id:'the-bridge-'+s.themeId,title:'THE BRIDGE',subtitle:'Create an adventure together. Both must approve to save it.',prompt:t.bridgePrompt};
 const bridge=s.index!==3?null:{role:role==='alpha'?'activity':'setting',options:role==='alpha'?t.activities:t.settings,myChoice:s.contributions[role]||null,waitingForPartner:Boolean(s.contributions[role]&&!contributed),proposal:contributed?{activity:s.contributions.alpha,setting:s.contributions.beta}:null,proposalLabels:contributed?{activity:t.activities.find(x=>x.id===s.contributions.alpha)?.label||'',setting:t.settings.find(x=>x.id===s.contributions.beta)?.label||''}:null,revision:s.revision,approved:s.approvals.includes(role),otherApproved:s.approvals.length===1&&!s.approvals.includes(role)};
 return {sessionId:s.sessionId,themeId:s.themeId,themeTitle:t.title,index:s.index,total:4,completed:s.completed,round:s.completed?null:round,ready:s.ready.includes(role),waitingForPartner:s.ready.includes(role)&&s.ready.length!==2,myChoice:s.index===1?s.answers[role]||null:null,waitingForAnswer:s.index===1&&Boolean(s.answers[role])&&!both,revealed:s.index===1&&both,reveal:s.index===1&&both?[{label:'You',choice:s.answers[role]},{label:'Them',choice:s.answers[peer]}]:null,bridge,finalCreation:s.completed?{...s.finalCreation}:null};
}
