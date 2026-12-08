export function parseDump(text){return text.split(/\n|;/).map(s=>s.replace(/^\s*[-*•\d.)]+\s*/, '').trim()).filter(Boolean).slice(0,100)}
export function taskValue(task){return Number.isInteger(task.value)&&task.value>=1&&task.value<=5?task.value:null}
export function rankTasks(tasks){return tasks.filter(t=>!t.done).map((task,index)=>({task,index})).sort((a,b)=>(taskValue(b.task)??0)-(taskValue(a.task)??0)||(Number(b.task.priority)||1)-(Number(a.task.priority)||1)||a.index-b.index).map(item=>item.task)}
export function recommend(tasks,minutes,energy,exclude){const ranked=rankTasks(tasks);const candidates=ranked.filter(t=>t.id!==exclude);const pool=candidates.length?candidates:ranked;return pool.find(t=>t.minutes<=minutes&&t.energy<=energy)||pool[0]}

export function smaller(title){if(/email|reply|follow.up|message/i.test(title))return 'Open the conversation and write the first sentence.';if(/website|build|code|app/i.test(title))return 'Open the project and write down one change to make.';if(/clean|tidy|organize/i.test(title))return 'Choose one small area and put away three things.';if(/call|book|appointment/i.test(title))return 'Find the contact details and write what you need to ask.';if(/write|draft|post/i.test(title))return 'Open a blank note and write one rough sentence.';return 'Open what you need and name the smallest action you can take in two minutes.'}
export function classifyAdmin(title){
 const text=String(title).toLowerCase();
 const external=/\b(send|publish|post|pay|payment|purchase|buy|delete|remove|cancel|book|transfer|submit|sign|password|credential|medical|legal|tax|bank|invoice|refund)\b/.test(text);
 const draft=/\b(draft|outline|summari[sz]e|proofread|format|research|compare|collect|organize|sort|spreadsheet|data entry|follow.up|email|appointment)\b/.test(text);
 return {candidate:draft||external,autoEligible:draft&&!external&&/^(draft|outline|summari[sz]e|proofread|format|research|compare)\b/.test(text),reason:external?'Needs your review before any external action.':draft?'An agent may help with preparation. Review its output.':'Keep this with you, or describe a preparation task for an agent.'};
}

export function timezoneLabel(offsetMinutes,name){
 const zone=String(name??'').trim();
 if(!Number.isFinite(offsetMinutes))return zone||'your device’s local time';
 const east=-offsetMinutes,abs=Math.abs(east);
 const utc='UTC'+(east<0?'-':'+')+String(Math.floor(abs/60)).padStart(2,'0')+':'+String(abs%60).padStart(2,'0');
 return zone?zone+' ('+utc+')':utc;
}
export function deviceTimezoneLabel(date=new Date()){
 const when=date instanceof Date&&Number.isFinite(date.getTime())?date:new Date();
 let zone='';try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch{}
 return timezoneLabel(when.getTimezoneOffset(),zone);
}
