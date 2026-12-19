'use strict';
const $=id=>document.getElementById(id), mk=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const nice={agent:'Agent',tl:'TL',manager:'Manager',process:'Process',sub:'Subprocess',feedback:'Feedback type',date:'Date',month:'Month',overall:'Overall Summary',stamp:'Response timestamp',call:'Call Date'};
const keys=['tl','agent','manager','process','sub','feedback'];
const nf=new Intl.NumberFormat('en-IN'), number=n=>nf.format(n), percent=p=>p===null?'N/A':(100*p).toFixed(2)+'%';
// Integer basis points keep exact ties below the strict "greater than" goal.
let targetBP=9000;
function goodNeeded(r){
 if(targetBP===10000)return Infinity;
 const gap=targetBP*r.n-10000*r.g;
 return gap<0?0:Math.floor(gap/(10000-targetBP))+1;
}
// The surplus must stay positive. A Bad that lands on the target isn't safe.
function badBuffer(r){
 const surplus=r.g*10000-targetBP*r.n;
 if(surplus<=0)return 0;
 return targetBP===0?Infinity:Math.floor((surplus-1)/targetBP);
}
const targetLabel=pct=>pct+'+%';
const neededHeader=()=>targetLabel(targetBP/100);
function targetDetails(r){
 const needed=goodNeeded(r),buffer=badBuffer(r);
 const balance=needed===Infinity?'N/A':needed?number(needed)+' Good needed':
  (buffer===Infinity?'Unlimited':number(buffer))+' Bad buffer';
 const hint=needed===Infinity?'CSAT cannot exceed 100%.':needed?number(needed)+' more Good required to exceed the target.':
  buffer===Infinity?'With a Good response, CSAT stays above 0%.':
  (buffer?'With '+number(buffer)+' more Bad, CSAT stays above target at '+percent(r.g/(r.n+buffer))+'. ':'No Bad buffer. ')+
  'With '+number(buffer+1)+' more Bad, CSAT drops to '+percent(r.g/(r.n+buffer+1))+'.';
 return {needed,buffer,hint,balance};
}
// Fixed scale so the same count keeps its colour across filters and exports.
function balanceColors({needed,buffer}){
 if(needed===Infinity)return {backgroundColor:'#eef2f7',color:'#48586c'};
 // A few Bad responses matter as much visually as several dozen Good.
 const green=needed===0;
 const t=green?(buffer===Infinity?1:buffer/(buffer+1.5)):(needed-1)/(needed+24);
 const [pale,mid,deep]=green?[[227,246,236],[113,213,161],[0,65,43]]:
  [[255,239,238],[251,113,107],[120,5,29]];
 const start=t<.45?pale:mid,end=t<.45?mid:deep;
 const weight=t<.45?t/.45:(t-.45)/.55;
 const rgb=start.map((v,i)=>Math.round(v+(end[i]-v)*weight));
 const [r,g,b]=rgb.map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
 const light=.2126*r+.7152*g+.0722*b;
 const ink=green?'#06452d':'#580c14';
 return {backgroundColor:'rgb('+rgb.join(',')+')',color:light<=.18?'#fff':light<.35?'#080808':ink};
}
const cls=r=>r.p===null?'':(r.needed??goodNeeded(r))===0?'high':r.p>=.8?'mid':'low';
for(let pct=75;pct<=100;pct++)$('editTarget').add(new Option(targetLabel(pct),String(pct)));
$('editTarget').onchange=()=>{
 $('target').value=$('editTarget').value;
 $('target').dispatchEvent(new Event('input'));
};
function syncTarget(){
 const pct=targetBP/100;
 $('targetValue').textContent=targetLabel(pct);
 $('editTarget').value=String(pct);
 $('targetHint').textContent=targetBP===10000?'Cannot exceed 100%':'Use 0–100%';
 $('targetHint').hidden=targetBP!==10000;
}
$('target').oninput=()=>{
 const input=$('target');
 if(!input.validity.valid){$('targetHint').textContent='Use 0–100%';$('targetHint').hidden=false;cancelImageCopy();return;}
 targetBP=Math.round(input.valueAsNumber*100);
 render(false);queueImageCopy(400);
};
$('target').onblur=()=>{
 if(!$('target').validity.valid)$('target').value=String(targetBP/100);
 syncTarget();
};
const iso=t=>t.toISOString().slice(0,10), today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const plus=(d,n)=>{const v=new Date(d+'T00:00:00Z');v.setUTCDate(v.getUTCDate()+n);return iso(v);};
const ceiling=m=>{const [y,mo]=m.split('-').map(Number);return iso(new Date(Date.UTC(y,mo,0)));};
const datesLabel=(x,y)=>x===y?x:(x||'Start')+' to '+(y||'End');
const dateFor=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const byLabel=(a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true});
let w=null,seq=0,job=0,parseJob=0,meta=null,result=null,query=null,pin=null,fileName='',loading=false,reportBusy=false,page=0,sort={key:'p',dir:-1},expanded=new Set(),reportTimer=0,exportId=0,saveLabel='',demo=false,pasted=false;
const state={filters:Object.fromEntries(keys.map(k=>[k,new Set()])),days:new Set(),months:new Set(),periodValues:{},picker:new Map()};
let calling=false;
function syncCallingTarget(){
 const off=calling&&!$('callTargetEnabled').checked;
 $('callReset').hidden=!calling;
 $('callTargetSwitch').hidden=!calling;
 $('editTarget').closest('label').hidden=off;
 $('target').closest('label').hidden=off;
}
function hideTarget(){return calling&&!$('callTargetEnabled').checked;}
$('callTargetEnabled').onchange=()=>{
 syncCallingTarget();
 if(hideTarget()&&sort.key==='needed')sort={key:'p',dir:-1};
 render();
};
function chooseMode(value){
 calling=value;
 $('main').classList.toggle('calling',value);
 $('ticketMode').setAttribute('aria-pressed',String(!value));
 $('callingMode').setAttribute('aria-pressed',String(value));
 $('callHelp').hidden=!value;
 $('pasteForm').reset();showPaste(false);message('');
}
$('callingMode').onclick=()=>chooseMode(true);
$('ticketMode').onclick=()=>chooseMode(false);
$('callBack').onclick=()=>wipe();
function matchingTeams(processes){
 if(!processes.size)return meta.options.tl;
 const allowed=new Set([...processes].flatMap(p=>meta.processTL[p]||[]));
 return meta.options.tl.filter(v=>allowed.has(v.key));
}
function setupCallFilters(){
 const teams=new Set(),processes=new Set(state.filters.process);
 function update(){
  $('teamCount').textContent=!teams.size&&processes.size?'All '+matchingTeams(processes).length+' TLs':teams.size+' selected';
  $('processCount').textContent=processes.size?processes.size+' selected':'All';
  $('callApply').disabled=!teams.size&&!processes.size;
 }
 function fill(prefix,options,selected){
  const list=$(prefix+'List'),search=$(prefix+'Query');
  list.replaceChildren();search.value='';
  for(const v of options){
   const label=mk('label'),box=mk('input');
   box.type='checkbox';box.checked=selected.has(v.key);
   box.onchange=()=>{if(box.checked)selected.add(v.key);else selected.delete(v.key);
    if(prefix==='process'){
     const options=matchingTeams(processes);
     const allowed=new Set(options.map(o=>o.key));
     for(const key of teams)if(!allowed.has(key))teams.delete(key);
     fill('team',options,teams);
    }
    update();};
   label.append(box,document.createTextNode(v.label+(v.code?' - '+v.code:'')));
   list.append(label);
  }
  search.oninput=()=>{
   const term=search.value.trim().toLowerCase();
   for(const label of list.children)label.hidden=!label.textContent.toLowerCase().includes(term);
  };
 }
 fill('team',matchingTeams(processes),teams);
 fill('process',meta.options.process,processes);
 update();
 $('callApply').onclick=()=>{
  if((!teams.size&&!processes.size)||!choosingTL||!calling)return;
  $('group').value='agent';
  state.filters.process.clear();
  for(const key of processes)state.filters.process.add(key);
  state.picker.get('process')();
  startReport(teams);
 };
}
let importing=false,changingData=false,choosingTL=false;
function syncView(){
 const ready=!!meta&&!importing&&!changingData&&!choosingTL;
 $('main').classList.toggle('start',!ready);
 $('workspace').hidden=!ready;
 $('tlChoice').hidden=!choosingTL;
 $('drop').hidden=ready||importing||choosingTL;
 $('back').hidden=!changingData;
 document.querySelector('.modes').hidden=changingData;
 $('file').disabled=$('pasteToggle').disabled=$('pasteData').disabled=$('pasteSubmit').disabled=importing;
 $('main').classList.toggle('importing',importing);
 $('main').classList.toggle('pasting',importing&&pasted);
}
function moreOptions(open){
 $('options').hidden=!open;
 $('more').setAttribute('aria-expanded',String(open));
 $('periodFields').hidden=!open&&$('period').value==='mtd';
}
$('more').onclick=()=>moreOptions($('options').hidden);
$('replace').onclick=()=>{cancelImageCopy();changingData=true;showPaste(false);message('');syncView();$('pasteToggle').focus();};
$('back').onclick=()=>{changingData=false;syncView();$('replace').focus();};
function message(s,{error=false,progress=null,cancel=false}={}){
 if(error&&importing){importing=false;syncView();}
 $('status').hidden=!s;$('status').classList.toggle('error',error);$('statusText').textContent=s||'';$('progress').hidden=progress===null;$('progress').value=progress??0;$('cancel').hidden=!cancel;
}
function freshWorker(){if(w)w.terminate();const uri=URL.createObjectURL(new Blob([window.CSAT_WORKER_SOURCE],{type:'text/javascript'}));w=new Worker(uri);URL.revokeObjectURL(uri);
 w.onmessage=event=>{
  const x=event.data;
  if(x.type==='xlsx'&&x.id===exportId){save(new Blob([x.buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),saveLabel+'.xlsx');message('Excel downloaded.');return;}
  if(x.type==='error'&&x.id===exportId){message(x.message,{error:true});return;}
  if(x.id===parseJob&&x.type==='progress'){message(x.label+'…',{progress:x.percent,cancel:true});return;}
  if(x.id===parseJob&&x.type==='loaded'){
   loading=false;meta=x.meta;
   $('pasteForm').reset();showPaste(false);
   setMeta();
   if(!showTLChoice()){message('Preparing report…',{progress:99,cancel:true});schedule();}
   return;
  }
  if(x.id===parseJob&&(x.type==='error'||x.type==='sheetError')){
   loading=false;reportBusy=false;meta=null;result=null;pin=null;const s=x.sheets||[];
   setSheets(s,x.sheet);if(s.length>1)$('recover').append($('sheetRow'));message(x.message,{error:true});render();return;
  }
  if(x.id===job&&x.type==='report'){importing=false;reportBusy=false;result=x.result;page=0;expanded.clear();message('');render();}
  else if(x.id===job&&x.type==='error'){reportBusy=false;result=null;message(x.message,{error:true});render();}
 };
 w.onerror=()=>{loading=false;reportBusy=false;message('Could not process this workbook. Try again with fewer worksheets or split it into smaller files.',{error:true});render();};
}
function ticketTeams(options){
 // Keep empty slots so secondary shortcuts never replace the two primary cards.
 const patterns=['sah','sun','gai','mas','tan'];
 return patterns.map(pattern=>{
  const matches=options.filter(v=>{
   const first=v.label.trim().toLowerCase().split(/\s+/)[0];
   return first.length>=3&&first.slice(0,2)+first.slice(-1)===pattern;
  });
  return matches.length===1?matches[0]:null;
 });
}
function shortcutLabel(match){
 return match.label==='(Blank)'?match.code:match.label;
}
function showTLChoice(){
 const cards=$('tlCards'),matches=[];
 cards.replaceChildren();
 $('callFilters').hidden=$('callBack').hidden=!calling;
 $('tlHeading').textContent=calling?'Calling CSAT - TL & Process':'Choose a TL';
 if(calling){
  setupCallFilters();
  importing=false;choosingTL=true;message('');syncView();$('tlHeading').focus();
  return true;
 }
 for(const match of ticketTeams(meta.options.tl).slice(0,2).filter(Boolean)){
  matches.push(match.key);
  const button=mk('button'),words=shortcutLabel(match).split(' ');
  const icon=mk('span',words[0][0]+words.at(-1)[0],'tlInitials');
  icon.setAttribute('aria-hidden','true');
  button.type='button';
  button.append(icon,mk('strong',shortcutLabel(match)));
  if(match.code&&match.code!==shortcutLabel(match))button.append(mk('small',match.code));
  button.onclick=()=>startReport([match.key]);
  cards.append(button);
 }
 if(!matches.length)return false;
 $('bothTLs').hidden=matches.length<2;
 $('bothTLs').onclick=()=>startReport(matches);
 $('allTLs').onclick=()=>startReport([]);
 importing=false;choosingTL=true;message('');syncView();
 $('tlHeading').focus();
 return true;
}
function startReport(keys){
 if(!choosingTL)return;
 choosingTL=false;
 for(const key of keys)state.filters.tl.add(key);
 state.picker.get('tl')();state.picker.get('agent')();
 schedule();
}
function pick(host,k,label,empty,choices,get,changed){
 host.textContent='';host.append(mk('span',label));
 const d=mk('details',undefined,'picker'),s=mk('summary',empty),pop=mk('div',undefined,'pop'),f=mk('input'),o=mk('div',undefined,'options'),c=mk('button','Clear selection');
 f.type='search';f.placeholder='Search '+label.toLowerCase();f.setAttribute('aria-label',f.placeholder);
 const isTL=k==='tl';
 const shortcuts=[];
 const selected=mk('div',undefined,'options selectedTLs'),heading=mk('div',undefined,'tlHeading'),count=mk('span');
 if(isTL){
  c.className='quiet';count.setAttribute('aria-live','polite');
  heading.append(count,c);pop.append(heading,selected);
 }
 const fullName=v=>v.label+(v.code?' · '+v.code:'');
 function updateSummary(options,active){
  const chosen=options.filter(v=>active.has(v.key));
  s.textContent=active.size===1?(chosen[0]?.label||'1 selected'):active.size?active.size+' selected':empty;
  s.title=isTL&&chosen.length?chosen.map(fullName).join(', '):s.textContent;
  return chosen;
 }
 function refresh(){
  const filter=f.value.trim().toLowerCase(), options=choices(), active=get();
  const chosen=updateSummary(options,active);
  function addChoice(list,v){
   const l=mk('label'),x=mk('input');x.type='checkbox';x.checked=active.has(v.key);
   l.append(x,mk('span',isTL?v.label:fullName(v)));
   if(isTL&&v.code)l.append(mk('small',v.code));
   x.onchange=()=>{
    if(x.checked)active.add(v.key);else active.delete(v.key);
    if(isTL){refresh();f.focus();f.select();}
    else updateSummary(options,active);
    changed();
   };
   list.append(l);
  }
  if(isTL){
   const teams=calling?[]:ticketTeams(options);
   for(const [i,button] of shortcuts.entries()){
    const match=teams[i];
    const label=match?shortcutLabel(match):'';
    button.textContent=label.split(' ')[0];
    button.setAttribute('aria-label',label);
    button.hidden=!match;
    button.value=match?.key||'';
    button.title=match?fullName(match)+' — Click to select only this TL. Shift+click to add or remove.':'';
    button.setAttribute('aria-pressed',String(!!match&&active.has(match.key)));
   }
   heading.hidden=selected.hidden=!chosen.length;
   count.textContent='Selected TLs ('+chosen.length+')';
   selected.replaceChildren();
   for(const v of chosen)addChoice(selected,v);
  }
  const matches=options.filter(v=>(!isTL||!active.has(v.key))&&(v.label+' '+(v.code||'')).toLowerCase().includes(filter));
  o.replaceChildren();
  for(const v of matches.slice(0,150))addChoice(o,v);
  if(!matches.length)o.append(mk('p',isTL&&chosen.length?(chosen.length===options.length?'All TLs selected.':'No other matching TLs.'):'No choices found.'));
  if(matches.length>150)o.append(mk('p','Showing 150 of '+number(matches.length)+'. Search to find more.'));
 }
 f.oninput=refresh;c.onclick=()=>{get().clear();if(isTL){f.value='';f.focus();}refresh();changed();};
 pop.append(f,o);if(!isTL)pop.append(c);d.append(s,pop);host.append(d);
 if(isTL){
  const bar=mk('div',undefined,'tlShortcuts');
  for(let i=0;i<5;i++){
   const button=mk('button');
   button.type='button';

   button.onclick=e=>{
    const active=get(),key=button.value;
    if(!key)return;
    if(!e.shiftKey){
     if(active.size===1&&active.has(key))return;
     active.clear();
     active.add(key);
    }else if(active.has(key))active.delete(key);
    else active.add(key);
    refresh();changed();
   };
   shortcuts.push(button);
   bar.append(button);
  }
  host.append(bar);
 }
 d.addEventListener('toggle',()=>{if(d.open){document.querySelectorAll('.picker[open]').forEach(other=>{if(other!==d)other.open=false;});if(isTL)f.value='';refresh();f.focus();}});
 d.addEventListener('keydown',e=>{if(e.key==='Escape'){d.open=false;s.focus();}});
 refresh();return refresh;
}
function choices(k){
 if(calling&&meta&&k==='tl')return matchingTeams(state.filters.process);
 const arr=meta?.options[k]||[];
 if(k!=='agent'||!state.filters.tl.size)return arr;
 return arr.filter(a=>meta.agentTL[a.key]?.some(t=>state.filters.tl.has(t)));
}
for(const k of keys)state.picker.set(k,pick($('pick-'+k),k,nice[k],{tl:'All TLs',agent:'All agents',manager:'All managers',process:'All processes',sub:'All subprocesses',feedback:'All feedback types'}[k],()=>choices(k),()=>state.filters[k],()=>{
 if(calling&&k==='process'){
  const allowed=new Set(choices('tl').map(v=>v.key));
  for(const key of state.filters.tl)if(!allowed.has(key))state.filters.tl.delete(key);
  state.picker.get('tl')();
 }
 if(calling&&(k==='process'||k==='tl')&&!state.filters.tl.size){
  state.filters.agent.clear();
  $('group').value='agent';
 }
 if(k==='tl'||(calling&&k==='process')){const allowed=new Set(choices('agent').map(v=>v.key));for(const a of state.filters.agent)if(!allowed.has(a))state.filters.agent.delete(a);state.picker.get('agent')();}
 schedule();
}));
document.addEventListener('click',e=>document.querySelectorAll('.picker[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;}));
function setSheets(list=[],selected){const x=$('sheet');x.textContent='';for(const k of list.length?list:['No file selected']){const o=mk('option',k);o.value=k;x.append(o);}x.disabled=list.length<2;if(selected)x.value=selected;}
function setMeta(){
 $('sheetHome').append($('sheetRow'));
 setSheets(meta.sheets,meta.sheet);const c=$('dateCol');c.textContent='';for(const k of Object.keys(meta.dates)){const o=mk('option',nice[k]);o.value=k;c.append(o);}c.value=meta.dateDefault;
 keys.forEach(k=>{state.filters[k].clear();state.picker.get(k)();});state.days.clear();state.months.clear();periodFields();fileInfo();
}
function fileInfo(){
 const all=meta&&meta.dates[$('dateCol').value]||[];
 $('filemeta').textContent=meta?[
 number(meta.count)+' records',all.length?dateFor(all[0])+' – '+dateFor(all.at(-1)):'No valid reporting dates',
 new Set(all.map(d=>d.slice(0,7))).size+' months',number(meta.options.agent.filter(v=>v.label!=='(Blank)'||v.code).length)+' agents',number(meta.options.tl.filter(v=>v.label!=='(Blank)'||v.code).length)+' TLs',number(meta.options.process.filter(v=>v.label!=='(Blank)').length)+' processes'
 ].join(' · '):'XLSX, XLS or CSV · Select a file or drop it here';
 if(meta){const months=[...new Set(all.map(d=>d.slice(0,7)))].join(', '),process=meta.options.process.map(x=>x.label).join(', ');$('filemeta').title='Months: '+months+' | Processes: '+process;}else $('filemeta').title='';
}
function reset(hard=false){
 $('callTargetEnabled').checked=false;
 syncCallingTarget();
 targetBP=9000;$('target').value='90';$('targetHint').hidden=true;
 keys.forEach(k=>state.filters[k].clear());keys.forEach(k=>state.picker.get(k)());state.days.clear();state.months.clear();state.periodValues={};$('period').value='mtd';
 if(hard){$('group').value='agent';$('rank').checked=false;$('breakdown').checked=false;sort={key:'p',dir:-1};}
 $('search').value='';periodFields();schedule();
}
function wipe(){
 clearTimeout(reportTimer);cancelImageCopy();
 if(w){w.onmessage=null;w.onerror=null;w.terminate();}
 w=null;parseJob=0;job=0;exportId=0;saveLabel='';demo=false;
 // Release selection handlers that close over the previous worksheet.
 for(const id of ['teamQuery','processQuery']){
  $(id).oninput=null;$(id).value='';
 }
 for(const id of ['callApply','bothTLs','allTLs'])$(id).onclick=null;
 $('callApply').disabled=true;
 for(const field of document.querySelectorAll('.picker input[type="search"]'))field.value='';
 for(const panel of document.querySelectorAll('#workspace details[open]'))panel.open=false;
 $('pasteForm').reset();
 $('title').value=$('title').defaultValue;
 expanded.clear();page=0;
 for(const id of ['thead','tbody','tfoot','pageinfo','printOnly','teamList','processList','teamCount','processCount','ticketList','compareView'])$(id).replaceChildren();
 meta=null;result=null;query=null;pin=null;fileName='';loading=false;reportBusy=false;pasted=false;
 importing=false;changingData=false;choosingTL=false;$('tlCards').replaceChildren();moreOptions(false);showPaste(false);
 $('sheetHome').append($('sheetRow'));$('file').value='';$('filename').textContent='';
 setSheets();$('dateCol').textContent='';reset(true);fileInfo();render();message('');
}
async function openFile(file,{isDemo=false,isPaste=false}={}){
 if(!file||importing)return;
 wipe();
 if(calling){$('title').value='Calling CSAT';$('autoCopy').checked=true;}
 else if($('title').value==='Calling CSAT')$('title').value='CSAT Performance Report';
 const validExtension=/\.(xlsx|xls|csv)$/i.test(file.name);
 if(file.size>256*1024*1024){message('This file is over 256 MB. Split it into smaller workbooks; no rows were imported.',{error:true});return;}
 demo=isDemo;pasted=isPaste;fileName=pasted?'Pasted spreadsheet data':file.name;$('filename').textContent=fileName;
 importing=true;loading=true;const n=++seq;parseJob=n;render();message(pasted?'Reading pasted data…':'Reading file…',{progress:10,cancel:true});
 try{const b=await file.arrayBuffer();if(parseJob!==n)return;freshWorker();if(b.byteLength===0)throw Error('This file is empty.');if(!validExtension){const p=new Uint8Array(b,0,Math.min(8,b.byteLength));const excel=(p[0]===80&&p[1]===75&&p[2]===3&&p[3]===4)||(p[0]===208&&p[1]===207&&p[2]===17&&p[3]===224);if(!excel)throw Error('Choose an XLSX, XLS or CSV file.');}w.postMessage({type:'open',calling,tabPaste:isPaste&&new Uint8Array(b,0,Math.min(b.byteLength,4096)).includes(9),id:n,buffer:b},[b]);}
 catch(e){loading=false;message('Could not read file: '+e.message,{error:true});render();}
}
function showPaste(open){
 $('pasteForm').hidden=!open;$('pasteToggle').setAttribute('aria-expanded',String(open));
 $('pasteSubmit').hidden=!$('pasteData').value.trim();if(open)$('pasteData').focus();
}
$('pasteToggle').onclick=()=>showPaste($('pasteForm').hidden);
function importText(text){
 if(importing||$('drop').hidden)return;
 if(!text.trim()){message('Paste spreadsheet rows with their column headers.',{error:true});return;}
 openFile(new File([text],'Pasted data.csv',{type:'text/plain'}),{isPaste:true});
}
// Avoid inserting thousands of spreadsheet rows into a textarea before processing.
document.addEventListener('paste',e=>{
 if(importing){e.preventDefault();return;}
 if($('drop').hidden||!e.clipboardData)return;
 const text=e.clipboardData.getData('text/plain');
 if(text){e.preventDefault();importText(text);}
});
$('pasteData').oninput=e=>{$('pasteSubmit').hidden=!e.target.value.trim();};
$('pasteForm').onsubmit=e=>{e.preventDefault();importText($('pasteData').value);};
$('file').onchange=e=>openFile(e.target.files[0]);
$('clear').onclick=$('quickClear').onclick=()=>{
 wipe();
 $('pasteToggle').focus();
};
$('reset').onclick=()=>reset();
$('callReset').onclick=()=>{
 if(!calling||!meta||!w||loading)return;
 cancelImageCopy();
 pin=null;expanded.clear();page=0;
 $('autoCopy').checked=true;
 $('dateCol').value=meta.dateDefault;
 document.querySelectorAll('.picker[open]').forEach(d=>d.open=false);
 reset(true);
 moreOptions(false);
};
for(const type of ['dragover','drop'])document.addEventListener(type,e=>{if(importing)e.preventDefault();});
$('cancel').onclick=()=>{const wasPaste=pasted;wipe();message('Processing canceled.');if(wasPaste)showPaste(true);};
$('sheet').onchange=()=>{if(!w||importing)return;importing=true;loading=true;meta=null;result=null;pin=null;const n=++seq;parseJob=n;job=0;render();message('Loading worksheet…',{progress:55,cancel:true});w.postMessage({type:'sheet',id:n,name:$('sheet').value});};
for(const ev of ['dragenter','dragover'])$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.add('isOver');});
for(const ev of ['dragleave','drop'])$('drop').addEventListener(ev,e=>{e.preventDefault();$('drop').classList.remove('isOver');if(ev==='drop')openFile(e.dataTransfer.files[0]);});
$('demo').onclick=()=>{
 const lines=['Agent Name,Agent Code,TL Name,TL Code,Manager Name,Process,Subprocess,Response,Feedback,Date,Lead ID'];
 const people=[['Demo Agent 01','DEMO-A01','Demo Team A','DEMO-T01'],['Demo Agent 02','DEMO-A02','Demo Team A','DEMO-T01'],['Demo Agent 03','DEMO-A03','Demo Team B','DEMO-T02'],['Demo Agent 04','DEMO-A04','Demo Team B','DEMO-T02'],['Demo Agent 01','DEMO-A05','Demo Team B','DEMO-T02']];
 for(let i=0;i<96;i++){const p=people[i%5],d=plus(today(),-(i%40)),type=i%23===0?'':i%29===0?'Neutral':i%[5,7,9,11,13][i%5]===0?'Bad':'Good';lines.push([...p,'Demo Manager 01',i%4===0?'Process B':'Process A',i%3===0?'Category A':'Category B',type,i%2?'SMS':'Email',d,'TEST-'+String(i%60+1).padStart(3,'0')].join(','));}
 openFile(new File([lines.join('\n')],'Fictional Demo.csv',{type:'text/csv'}),{isDemo:true});
};
const periodShortcuts=document.querySelectorAll('.periodShortcuts button');
function selectedPeriod(){
 return $('period').value==='other'?$('otherPeriod').value:$('period').value;
}
function periodFields(){
 $('otherPeriod').hidden=$('period').value!=='other';
 if($('otherPeriod').hidden)$('otherPeriod').value='';
 const host=$('periodFields'),p=selectedPeriod();host.textContent='';
 host.hidden=p==='mtd'&&$('options').hidden;
 for(const button of periodShortcuts)button.setAttribute('aria-pressed',String(p===button.id));
 const add=(field,label,type,val)=>{
  const l=mk('label',label),x=mk('input');x.type=type;x.value=state.periodValues[field]??val??'';l.append(x);host.append(l);
  x.onchange=()=>{state.periodValues[field]=x.value;schedule();};
 };
 const d=today(), all=meta?.dates[$('dateCol').value]||[];
 if(p==='specific')add('specific','Report date','date',d);
 if(p==='month')add('singleMonth','Report month','month',d.slice(0,7));
 if(p==='mtd'){add('mtd','MTD month','month',d.slice(0,7));add('cutoff','Optional cutoff date','date');}
 if(p==='custom'){add('from','From date','date',all[0]||d);add('to','To date','date',all.at(-1)||d);}
 if(p==='days'||p==='months'){const isDay=p==='days';const e=mk('div',undefined,'field');host.append(e);
  const val=isDay?all:[...new Set(all.map(x=>x.slice(0,7)))];
  pick(e,p,isDay?'Select dates':'Select months',isDay?'Choose dates':'Choose months',()=>val.map(x=>({key:x,label:x,code:isDay?dateFor(x):''})),()=>isDay?state.days:state.months,schedule);
 }
}
$('period').onchange=$('otherPeriod').onchange=()=>{periodFields();schedule();if(!selectedPeriod())$('otherPeriod').focus();};
$('dateCol').onchange=()=>{state.days.clear();state.months.clear();periodFields();fileInfo();schedule();};$('group').onchange=schedule;$('breakdown').onchange=schedule;$('rank').onchange=render;
for(const button of periodShortcuts)button.onclick=()=>{
 $('period').value=button.id;
 $('period').dispatchEvent(new Event('change'));
};
$('search').oninput=()=>{page=0;render(false);};$('prev').onclick=()=>{page--;render(false);};$('next').onclick=()=>{page++;render(false);};
$('latest').onclick=()=>{const a=meta?.dates[$('dateCol').value]||[];if(!a.length)return;state.periodValues.specific=a.at(-1);$('period').value='other';$('otherPeriod').value='specific';periodFields();schedule();};
function makeQuery(){
 const t=today(), m=t.slice(0,7), d=$('dateCol').value, a=meta.dates[d], val=state.periodValues, period=selectedPeriod();
 const q={group:$('group').value,breakdown:$('breakdown').checked,dateCol:d,filters:Object.fromEntries(keys.map(k=>[k,[...state.filters[k]]])),temporal:period!=='all',period};
 const endpoints=(x,y)=>{q.from=x;q.to=y;};
 if(period==='today')endpoints(t,t);
 if(period==='yesterday')endpoints(plus(t,-1),plus(t,-1));
 if(period==='specific'){const day=val.specific??t;if(!day)throw Error('Choose a report date.');endpoints(day,day);}
 if(period==='days'){q.days=[...state.days].sort();if(!q.days.length)throw Error('Select at least one date.');}
 if(period==='this')endpoints(m+'-01',ceiling(m));
 if(period==='last'){const lm=plus(m+'-01',-1).slice(0,7);endpoints(lm+'-01',ceiling(lm));}
 if(period==='month'){const mv=val.singleMonth??m;if(!mv)throw Error('Choose a month and year.');endpoints(mv+'-01',ceiling(mv));}
 if(period==='months'){q.months=[...state.months].sort();if(!q.months.length)throw Error('Select at least one month.');}
 if(period==='mtd'){
  const mo=val.mtd??m, cut=val.cutoff||'';
  if(!mo)throw Error('Choose an MTD month.');
  if(mo>m)throw Error('MTD month cannot be in the future.');
  if(cut&&(cut.slice(0,7)!==mo||cut>t))throw Error('Choose a cutoff within the selected month, not after today.');
  endpoints(mo+'-01',cut||(mo===m?t:ceiling(mo)));
 }
 if(period.startsWith('last')&&period!=='last')endpoints(plus(t,1-Number(period.slice(4))),t);
 if(period==='custom'){const f=val.from??a[0]??t,z=val.to??a.at(-1)??t;if(!f||!z)throw Error('Choose both dates.');endpoints(f,z);}
 if(period==='until')endpoints(a[0]||'',t);
 if(q.from&&q.to&&q.from>q.to)throw Error('From date must be on or before the end date.');
 return q;
}
function schedule(){
 clearTimeout(reportTimer);if(!meta||!w||loading||choosingTL)return;
 result=null;query=null;reportBusy=true;
 if(calling&&!state.filters.tl.size&&!state.filters.process.size){job=0;reportBusy=false;importing=false;cancelImageCopy();render();showTLChoice();return;}
 if(!selectedPeriod()){job=0;reportBusy=false;importing=false;message('');render();return;}
 let q;try{q=makeQuery();}catch(e){job=0;reportBusy=false;message(e.message,{error:true});render();return;}
 query=q;job=++seq;const n=job;
 render();
 reportTimer=setTimeout(()=>{if(job===n){if(!importing)message('Calculating report…',{cancel:true});w.postMessage({type:'report',id:n,query:q});}},90);
}
function sorted(list){
 return [...list].sort((a,b)=>{const k=sort.key;
 if(k==='label')return sort.dir*byLabel(a,b);
 if(k==='needed')return sort.dir*(goodNeeded(a)-goodNeeded(b)||badBuffer(b)-badBuffer(a))||byLabel(a,b);
 if(a[k]===null)return b[k]===null?byLabel(a,b):1;
 if(b[k]===null)return -1;
 return (a[k]-b[k])*sort.dir||byLabel(a,b);
 });
}
function currentRows(filter=true){if(!result)return [];const word=$('search').value.trim().toLowerCase();return sorted(result.rows).filter(r=>!filter||!word||r.label.toLowerCase().includes(word)||r.children?.some(c=>c.label.toLowerCase().includes(word)));}
function groupLabel(k){return {agent:'Agent Name',tl:'TL Name',manager:'Manager Name',overall:'Summary'}[k]||nice[k]||'Group';}
function actualRange(){
 const q=query, o=result;if(!q||!o)return 'No data loaded';
 const now=today();
 const currentMonth=q.period==='this'||(q.period==='month'&&q.from.slice(0,7)===now.slice(0,7));
 if(o.first&&(q.period==='mtd'||(currentMonth&&o.last<=now))){
  const date=new Date(o.last+'T00:00:00Z');
  const month=style=>date.toLocaleDateString('en-GB',{month:style,timeZone:'UTC'});
  const first=Number(o.first.slice(8)),last=date.getUTCDate();
  const days=first===last?String(last):first+'–'+last;
  return month('long')+' MTD · '+days+' '+month('short')+' '+date.getUTCFullYear();
 }
 const requested=q.days?q.days.join(', '):q.months?q.months.join(', '):q.temporal?datesLabel(q.from,q.to):'All available data';
 const actual=o.first?datesLabel(o.first,o.last):'No matching dates';
 return requested===actual?actual:requested+' · Included: '+actual;
}
function makeCells(parent,r,withRank=false,rank='',child=false,omit=hideTarget()){
 if(withRank)parent.append(mk('td',rank));
 const name=mk('td',undefined,'name');
 if(!child&&r.children?.length){const b=mk('button',expanded.has(r.key)?'-':'+','expand');b.setAttribute('aria-label','Toggle '+r.label);b.setAttribute('aria-expanded',String(expanded.has(r.key)));b.onclick=()=>{if(expanded.has(r.key))expanded.delete(r.key);else expanded.add(r.key);render(false);};name.append(b);}
 const info=r.balance?r:targetDetails(r);
 const cell=mk('td',info.balance,'needed');
 cell.title=info.hint;
 Object.assign(cell.style,balanceColors(info));
 name.append(document.createTextNode(r.label));parent.append(name,mk('td',number(r.b)),mk('td',number(r.g)),mk('td',number(r.n)),mk('td',percent(r.p),cls(r)));if(!omit)parent.append(cell);
}
function headers(g){return [[groupLabel(g),'label'],['Bad','b'],['Good','g'],['Grand Total','n'],['%AGE','p'],...(hideTarget()?[]:[[neededHeader(),'needed']])];}
function render(reportChanged=true){
 syncView();
 syncTarget();
 document.querySelector('.report').hidden=!selectedPeriod();
 const o=result, g=o?.grand;for(const [id,value] of [['good',g?.g],['bad',g?.b],['total',g?.n]])$(id).textContent=value===undefined?'—':number(value);
 $('csat').textContent=g?percent(g.p):'—';
 $('copyBad').hidden=!o?.matched;
 const preview=$('ticketPreview');
 preview.hidden=calling||!o?.badIds;
 if(preview.hidden)preview.open=false;
 $('ticketList').textContent=preview.hidden?'':o.badIds+(o.missingIds?'\n\nMissing IDs on '+o.missingIds+' Bad row(s).':'');
 $('copyBad').textContent='Copy Bad '+(calling?(meta?.idType?meta.idType+' ':''):'Ticket ')+'IDs';
 $('range').textContent=o?actualRange():loading||reportBusy?'Processing…':meta?'Choose report filters':'No data loaded';
 document.querySelectorAll('[data-export]').forEach(x=>x.disabled=!o||(!o.matched&&!(pin&&x.id!=='pin')));
 $('empty').hidden=!!o?.matched;$('tableWrap').hidden=!o?.matched;$('latest').hidden=!!o?.matched||!o||!['today','yesterday','specific'].includes(query?.period)||!(meta?.dates[$('dateCol').value]||[]).length;

 const em=$('empty');em.querySelector('strong').textContent=loading||reportBusy?'Processing data':o?'No records match':meta?'Report not available':'No data loaded';
 em.querySelector('p').textContent=loading||reportBusy?'You can cancel processing if needed.':o?'Try changing the date or another filter.':meta?'Choose valid filters to generate a report.':'Choose a file, paste spreadsheet data, or try the demo.';
 $('pager').hidden=true;
 if(o?.matched){
  const a=currentRows(), size=75;page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(a.length/size)-1)));
  $('thead').textContent='';$('tbody').textContent='';$('tfoot').textContent='';
  const h=mk('tr'), rank=$('rank').checked;if(rank)h.append(mk('th','#'));
  for(const [t,k] of headers(query.group)){const th=mk('th',undefined,k==='label'?'name':'');th.scope='col';th.setAttribute('aria-sort',sort.key===k?(sort.dir===1?'ascending':'descending'):'none');const b=mk('button',t+(sort.key===k?(sort.dir===1?' ↑':' ↓'):''));b.onclick=()=>{sort={key:k,dir:sort.key===k?-sort.dir:k==='label'?1:-1};page=0;render();};th.append(b);h.append(th);}
  $('thead').append(h);a.slice(page*size,(page+1)*size).forEach((r,i)=>{
   const tr=mk('tr');makeCells(tr,r,rank,String(page*size+i+1));$('tbody').append(tr);
   if(expanded.has(r.key))for(const line of sorted(r.children||[]).slice(0,75)){const child=mk('tr',undefined,'child');makeCells(child,line,rank,'',true);$('tbody').append(child);}
   if(expanded.has(r.key)&&r.children?.length>75){const trNote=mk('tr');const td=mk('td','Showing first 75 agents. Select this TL and group by Agent to see and export all.');td.colSpan=h.cells.length;trNote.append(td);$('tbody').append(trNote);}
  });
  if(!a.length){const tr=mk('tr'),td=mk('td','No table rows match this search.');td.colSpan=h.cells.length;tr.append(td);$('tbody').append(tr);}
  const tf=mk('tr');makeCells(tf,g,rank);$('tfoot').append(tf);
  $('tableWrap').style.setProperty('--fit-rows',Math.min(20,$('tbody').rows.length+1));
  $('pager').hidden=a.length<=size;$('pageinfo').textContent=number(page*size+1)+'–'+number(Math.min(a.length,(page+1)*size))+' of '+number(a.length);$('prev').disabled=page===0;$('next').disabled=(page+1)*size>=a.length;
 }
 const v=$('validation');v.textContent='';
 if(meta){const dd=$('dateCol').value,a=meta.dates[dd]||[],months=[...new Set(a.map(i=>i.slice(0,7)))], ps=meta.options.process.map(i=>i.label);
 const lines=['Imported '+number(meta.count)+' · Valid Good/Bad '+number(meta.valid)+' · Excluded responses '+number(meta.blankResponse+meta.unknown)+' (blank '+number(meta.blankResponse)+', unknown '+number(meta.unknown)+') · Empty rows skipped '+number(meta.empty)+'.',
 'Reporting date: '+nice[dd]+' · Invalid or blank dates: '+number(meta.badDates[dd])+' · Months: '+(months.join(', ')||'None')+'.',
 'Processes: '+(ps.join(', ')||'None')+'.'];
 if(o)lines.push('Matched '+number(o.matched)+' · Valid '+number(g.n)+' · Excluded in report '+number(g.x+g.u)+' (blank '+number(g.x)+', unknown '+number(g.u)+') · Invalid date rows excluded by period '+number(o.skipped)+'.');
 if(meta.missing.length)lines.push('Optional columns not found: '+meta.missing.map(k=>nice[k]).join(', ')+'.');
 if(!meta.dates.date)lines.push('Date column not found. '+nice[dd]+' is used as the reporting date.');
 else if(!meta.dates.date.length&&meta.dateDefault!=='date')lines.push('The Date column has no readable dates. The report defaults to '+nice[meta.dateDefault]+'.');
 lines.push('Duplicate feedback rows are counted; Lead IDs are not deduplicated.');
 for(const l of lines)v.append(mk('p',l));
 }else v.textContent='Upload a workbook to see excluded and invalid records.';
 renderPin();
 if(reportChanged)queueImageCopy();
}
function capture(){
 if(!result?.matched)return null;
 const snapshot=r=>({label:r.label,b:r.b,g:r.g,n:r.n,p:r.p,...targetDetails(r)});
 return {title:$('title').value.trim()||'CSAT Performance Report',range:actualRange(),groupLabel:groupLabel(query.group),hideTarget:hideTarget(),neededHeader:neededHeader(),rows:currentRows(false).map(snapshot),grand:snapshot(result.grand),rank:$('rank').checked,filterTags:keys.filter(k=>state.filters[k].size).map(k=>nice[k]+': '+(meta.options[k]||[]).filter(v=>state.filters[k].has(v.key)).map(v=>v.label).join(', '))};
}
function renderPin(){const v=$('compareView');v.textContent='';$('unpin').hidden=!pin;$('compareCount').textContent=pin?' · 1 saved':'';if(pin)v.append(mk('div',pin.title+' · '+pin.range+' · '+percent(pin.grand.p)+' CSAT'+(pin.filterTags.length?' · '+pin.filterTags.join(' / '):''),'mini'));}
$('pin').onclick=()=>{const q=capture();if(q){pin=q;renderPin();message('Current report saved for comparison. Change a filter or period to build the second report.');}};$('unpin').onclick=()=>{pin=null;render();message('Saved comparison removed.');};
function reports(){const r=capture();return [pin,r].filter(Boolean).map(o=>hideTarget()?{...o,hideTarget:true}:o);}
function save(blob,name){const u=URL.createObjectURL(blob),a=mk('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function fname(r){return (r[0]?.title||'CSAT-Report').replace(/[^\w -]+/g,'').trim().replace(/\s+/g,'-').slice(0,70)||'CSAT-Report';}
function printable(r){
 const sec=mk('section');sec.append(mk('h2',r.title),mk('p',r.range));if(r.filterTags.length)sec.append(mk('p',r.filterTags.join(' · ')));
 const t=mk('table'),h=mk('thead'),tr=mk('tr'),b=mk('tbody'),f=mk('tfoot'),fr=mk('tr');
 if(r.rank)tr.append(mk('th','#'));for(const hText of [r.groupLabel,'Bad','Good','Grand Total','%AGE',...(r.hideTarget?[]:[r.neededHeader])])tr.append(mk('th',hText));h.append(tr);
 r.rows.forEach((o,i)=>{const tr=mk('tr');makeCells(tr,o,r.rank,String(i+1),true,r.hideTarget);b.append(tr);});makeCells(fr,r.grand,r.rank,'',true,r.hideTarget);f.append(fr);t.append(h,b,f);sec.append(t);return sec;
}
function textExport(r,whats=false){
 const esc=v=>String(v).replace(/[\t\r\n]+/g,' ').replace(/^[=+\-@]/,"'$&");
 return r.map(o=>whats?[o.title,o.range,...o.filterTags,'Good: '+number(o.grand.g)+' | Bad: '+number(o.grand.b)+' | Total: '+number(o.grand.n)+' | CSAT: '+percent(o.grand.p),...(o.hideTarget?[]:[o.neededHeader+' · Overall: '+o.grand.balance]),...o.rows.map(x=>x.label+' | '+percent(x.p)+' ('+number(x.g)+'/'+number(x.n)+')'+(o.hideTarget?'':' | '+x.balance))].join('\n'):
 [esc(o.title),esc(o.range),[o.groupLabel,'Bad','Good','Grand Total','%AGE',...(o.hideTarget?[]:[o.neededHeader])].join('\t'),...[...o.rows,o.grand].map(x=>[esc(x.label),x.b,x.g,x.n,percent(x.p),...(o.hideTarget?[]:[x.balance])].join('\t'))].join('\n')).join('\n\n');
}
$('copyBad').onclick=async()=>{
 if(!result||reportBusy)return;
 cancelImageCopy();
 if(!result.grand.b)return copyStatus('No Bad feedback for this selection.');
 if(!meta.idType)return copyStatus(calling?'Include a Ticket ID or Lead ID column.':'Ticket ID column missing. Nothing copied.',true);
 if(!result.badIds)return copyStatus('All Bad '+meta.idType+' IDs are blank. Nothing copied.',true);
 const missing=result.missingIds;
 const note=missing?'Missing IDs on '+missing+' Bad row(s).':'';
 try{
  await copyText(['Bad '+meta.idType+' IDs | '+actualRange(),result.badIds,note].filter(Boolean).join('\n\n'));
  copyStatus('Bad '+meta.idType+' IDs copied. '+note,!!missing);
 }catch{copyStatus('Could not copy IDs. Check clipboard access.',true);}
};
async function copyText(v){try{await navigator.clipboard.writeText(v);}catch{const x=mk('textarea');x.value=v;document.body.append(x);x.select();const ok=document.execCommand('copy');x.remove();if(!ok)throw Error('Clipboard unavailable. Use a download instead.');}}
$('copy').onclick=()=>deliverText(false);$('whats').onclick=()=>deliverText(true);
async function deliverText(whats){cancelImageCopy();const r=reports();if(!r.length)return;try{await copyText(textExport(r,whats));message('Copied.');}catch(e){message(e.message,{error:true});}}
$('xlsx').onclick=()=>{const r=reports();if(!r.length||!w)return;exportId=++seq;saveLabel=fname(r);message('Preparing Excel…');w.postMessage({type:'xlsx',id:exportId,reports:r});};
$('print').onclick=()=>{const r=reports();if(!r.length)return;const p=$('printOnly');p.replaceChildren(...r.map(printable));window.print();};
for(const id of ['copyImage','png','pdf'])$(id).onclick=()=>imageExport(id);
function wraps(ctx,text,max){
 const words=String(text).split(/\s+/), ls=[];let l='';
 for(const word of words){
  if(ctx.measureText(word).width>max){if(l){ls.push(l);l='';}let s='';for(const ch of word){if(s&&ctx.measureText(s+ch).width>max){ls.push(s);s='';}s+=ch;}l=s;}
  else{const n=l?l+' '+word:word;if(l&&ctx.measureText(n).width>max){ls.push(l);l=word;}else l=n;}
 }
 if(l||!ls.length)ls.push(l);return ls;
}
const W=806,GAP=20;
function unitHeight(r){
 const c=document.createElement('canvas').getContext('2d');c.font='600 20px Arial';const title=wraps(c,r.title,W-36).length;
 c.font='13px Arial';const meta=wraps(c,r.range,W-36).length+(r.filterTags.length?wraps(c,r.filterTags.join(' · '),W-36).length:0);
 c.font='14px Arial';const cols=r.rank?296:334;
 const heights=r.rows.map(row=>Math.max(28,wraps(c,row.label,cols-20).length*18+10));return {head:29+title*25+meta*18+32,heights,title,meta};
}
function canvasPages(r,limit,layout){
 const detail=r.map(unitHeight), chunks=r.map((o,i)=>{const group=[];let current=[],h=detail[i].head+38;
  for(let j=0;j<o.rows.length;j++){const z=detail[i].heights[j];if(current.length&&h+z>limit){group.push(current);current=[];h=detail[i].head+38;}current.push({row:o.rows[j],n:j+1});h+=z;}
  group.push(current);return group;});
 const pages=[];
 if(layout==='side'&&r.length>1){
  const count=Math.max(...chunks.map(c=>c.length));for(let j=0;j<count;j++)pages.push(chunks.flatMap((c,i)=>c[j]?[{r:r[i],chunk:c[j],piece:j,count:c.length}]:[]));
 }else if(layout==='stack'&&r.length>1&&chunks.every(c=>c.length===1)&&r.reduce((sum,o,i)=>sum+detail[i].head+38+detail[i].heights.reduce((a,b)=>a+b,0),0)<limit){
  pages.push(r.map((o,i)=>({r:o,chunk:chunks[i][0],piece:0,count:1})));
 }else for(const [i,c] of chunks.entries())for(const [j,x] of c.entries())pages.push([{r:r[i],chunk:x,piece:j,count:c.length}]);
 return pages.map(p=>makeCanvas(p,layout));
}
function makeCanvas(blocks,layout,forClipboard=false){
 const model=blocks.map(b=>{const d=unitHeight({...b.r,rows:b.chunk.map(x=>x.row)});return {...b,d,height:d.head+d.heights.reduce((x,y)=>x+y,0)+42};});
 const side=layout==='side'&&model.length>1;
 const width=side?model.length*W+GAP*(model.length-1):W,height=side?Math.max(...model.map(m=>m.height)):model.reduce((a,b)=>a+b.height,0)+(model.length-1)*GAP;
 // Fit long reports in one clipboard image without allocating a huge canvas.
 const scale=forClipboard?Math.min(2,16000/height,Math.sqrt(16000000/(width*height))):2;
 if(scale<1)throw new RangeError('Report too large for one image. Use Download PNG.');
 const c=document.createElement('canvas');c.width=Math.ceil(width*scale);c.height=Math.ceil(height*scale);const ctx=c.getContext('2d');if(!ctx)throw Error('Not enough memory for image export.');
 ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.textBaseline='middle';
 let bx=0,by=0;
 for(const block of model){
  const {r,d,chunk,piece,count}=block;
  let y=by+18;const x=bx+12, cols=[...(r.rank?[38,296]:[334]),66,66,98,86,132];
  if(r.hideTarget){cols.pop();cols.splice(-4,4,96,96,130,126);}
  ctx.textAlign='left';ctx.fillStyle='#172435';ctx.font='600 20px Arial';for(const l of wraps(ctx,r.title,W-36)){ctx.fillText(l,x+6,y+11);y+=25;}
  ctx.fillStyle='#516174';ctx.font='13px Arial';for(const l of wraps(ctx,r.range,W-36)){ctx.fillText(l,x+6,y+9);y+=18;}
  if(r.filterTags.length)for(const l of wraps(ctx,r.filterTags.join(' · '),W-36)){ctx.fillText(l,x+6,y+9);y+=18;}
  y+=7;
  function row(cells,h,kind,record){
   if(r.hideTarget)cells.pop();
   let xx=x;for(const [i,s] of cells.entries()){
    const name=i===(r.rank?1:0);
    const shade=!r.hideTarget&&record&&i===cols.length-1?balanceColors(record):null;
    ctx.fillStyle=shade?shade.backgroundColor:kind!=='data'?'#e8eef7':i===cols.length-(r.hideTarget?1:2)?({high:'#e3f4e9',mid:'#fff0ce',low:'#fde6e6'}[cls(record)]||'#fff'):'#fff';
    ctx.fillRect(xx,y,cols[i],h);ctx.strokeStyle='#b9c8db';ctx.strokeRect(xx+.5,y+.5,cols[i],h);
    ctx.fillStyle=shade?shade.color:'#172435';ctx.font=(kind==='data'&&!shade?'':'600 ')+'14px Arial';ctx.textAlign=name?'left':'right';
    if(name){const ls=wraps(ctx,s,cols[i]-20);ls.forEach((l,j)=>ctx.fillText(l,xx+9,y+h/2+(j-(ls.length-1)/2)*18));}
    else if(i===cols.length-1){
     ctx.textAlign='center';
     ctx.fillText(s,xx+cols[i]/2,y+h/2,cols[i]-12);
    }else ctx.fillText(s,xx+cols[i]-8,y+h/2,cols[i]-12);
    xx+=cols[i];
   }y+=h;
  }
  row([...(r.rank?['#']:[]),r.groupLabel,'Bad','Good','Grand Total','%AGE',r.neededHeader],31,'header');
  for(const [i,{row:o,n}] of chunk.entries())row([...(r.rank?[String(n)]:[]),o.label,number(o.b),number(o.g),number(o.n),percent(o.p),o.balance],d.heights[i],'data',o);
  const o=r.grand;row([...(r.rank?['']:[]),o.label,number(o.b),number(o.g),number(o.n),percent(o.p),o.balance],31,'total',o);
  if(count>1){ctx.textAlign='left';ctx.font='12px Arial';ctx.fillText('Part '+(piece+1)+' of '+count+' · Grand Total covers all parts',x+2,y+10);}
  if(side)bx+=W+GAP;else by+=block.height+GAP;
 }
 return c;
}
const toBlob=(c,type,quality)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(Error('Could not encode the report image.')),type,quality));
let copyTimer=0,copyVersion=0;
function copyStatus(text,warning=false){
 $('copyStatus').classList.toggle('warning',warning);
 $('copyStatus').textContent=text;
}
function cancelImageCopy(){
 clearTimeout(copyTimer);copyVersion++;copyStatus('');
}
function queueImageCopy(delay=150){
 cancelImageCopy();
 if(!$('autoCopy').checked||!result?.matched)return;
 const version=copyVersion;
 copyStatus('Copying image…');
 copyTimer=setTimeout(async()=>{
  try{
   await copyReportImage(reports(),version);
   if(version===copyVersion)copyStatus(calling?'':'Image copied');
  }catch(e){
   if(version===copyVersion)copyStatus(e instanceof RangeError?e.message:'Auto-copy unavailable. Click Copy image.',true);
  }
 },delay);
}
$('autoCopy').onchange=()=>queueImageCopy(0);
$('title').oninput=()=>queueImageCopy(400);
$('layout').onchange=()=>{if(pin)queueImageCopy();};
document.addEventListener('copy',cancelImageCopy);
document.addEventListener('cut',cancelImageCopy);
async function copyReportImage(r,version){
 if(!navigator.clipboard?.write||typeof ClipboardItem!=='function'||!document.hasFocus())throw Error('Clipboard unavailable.');
 if(r.reduce((sum,o)=>sum+o.rows.length,0)>8000)throw new RangeError('Report too large for one image. Narrow the filters.');
 const blocks=r.map(o=>({r:o,chunk:o.rows.map((row,i)=>({row,n:i+1})),piece:0,count:1}));
 const canvas=makeCanvas(blocks,$('layout').value,true);
 try{
  // A newer report or an explicit copy takes priority over a pending auto-copy.
  let png=toBlob(canvas,'image/png');
  if(version!==undefined){
   png=await png;
   if(version!==copyVersion)return;
  }
  await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
 }finally{canvas.width=canvas.height=1;}
}
async function imageExport(kind){
 const r=reports();if(!r.length)return;
 const isPDF=kind==='pdf';const layout=isPDF?'pdf':$('layout').value;
 let pages;
 try{
  const shortest=kind==='copyImage';
  if(r.reduce((a,o)=>a+o.rows.length,0)>8000)throw Error('Image/PDF export supports up to 8,000 grouped rows at once. Narrow the period or export all rows in Excel.');
  if(shortest){
   cancelImageCopy();
   try{await copyReportImage(r);message(calling?'':'Report image copied.');return;}
   catch{/* Only an explicit Copy image click may fall back to downloading. */}
  }
  pages=canvasPages(r,isPDF?960:2500,layout);
  if(isPDF){save(await createPDF(pages),fname(r)+'.pdf');message('PDF downloaded.');}
  else if(pages.length===1){save(await toBlob(pages[0],'image/png'),fname(r)+'.png');message(shortest?'Clipboard unavailable. PNG downloaded instead.':'PNG downloaded.');}
  else{const files=[];for(let i=0;i<pages.length;i++)files.push([fname(r)+'-part-'+(i+1)+'.png',new Uint8Array(await(await toBlob(pages[i],'image/png')).arrayBuffer())]);
   save(zip(files),fname(r)+'-images.zip');message('Downloaded '+pages.length+' PNG parts in one ZIP.');}
 }catch(e){message(e.message,{error:true});}
 finally{for(const c of pages||[]){c.width=1;c.height=1;}}
}
const enc=s=>new TextEncoder().encode(s);
async function createPDF(pages){
 const out=[],offset=[0];let len=0;
 const put=x=>{const a=typeof x==='string'?enc(x):x;out.push(a);len+=a.length;};
 function obj(i,body,bytes){offset[i]=len;put(i+' 0 obj\n'+body);if(bytes){put('\nstream\n');put(bytes);put('\nendstream');}put('\nendobj\n');}
 put('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(const [i,c] of pages.entries()){
  const a=3+i*3,b=a+1,d=a+2,img=new Uint8Array(await(await toBlob(c,'image/jpeg',.94)).arrayBuffer());
  const w=c.width,h=c.height,f=Math.min(547/w,794/h),dx=(595-w*f)/2,dy=818-h*f,cmd=enc('q '+(w*f).toFixed(2)+' 0 0 '+(h*f).toFixed(2)+' '+dx.toFixed(2)+' '+dy.toFixed(2)+' cm /Im0 Do Q');
  obj(a,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+b+' 0 R >> >> /Contents '+d+' 0 R >>');
  obj(b,'<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>',img);
  obj(d,'<< /Length '+cmd.length+' >>',cmd);
 }
 const start=len;put('xref\n0 '+offset.length+'\n0000000000 65535 f \n');for(const n of offset.slice(1))put(String(n).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');return new Blob(out,{type:'application/pdf'});
}
function zip(files){
 const crc=bytes=>{let c=-1;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^-1)>>>0;};
 const out=[],directory=[];let off=0,sy=0;
 for(const [n,b] of files){const name=enc(n),v=crc(b),head=new Uint8Array(30),p=new DataView(head.buffer);p.setUint32(0,0x04034b50,true);p.setUint16(4,20,true);p.setUint32(14,v,true);p.setUint32(18,b.length,true);p.setUint32(22,b.length,true);p.setUint16(26,name.length,true);
 const cd=new Uint8Array(46),q=new DataView(cd.buffer);q.setUint32(0,0x02014b50,true);q.setUint16(4,20,true);q.setUint16(6,20,true);q.setUint32(16,v,true);q.setUint32(20,b.length,true);q.setUint32(24,b.length,true);q.setUint16(28,name.length,true);q.setUint32(42,off,true);
 out.push(head,name,b);directory.push(cd,name);sy+=46+name.length;off+=30+name.length+b.length;}
 const end=new Uint8Array(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,sy,true);d.setUint32(16,off,true);return new Blob([...out,...directory,end],{type:'application/zip'});
}
periodFields();
render();

