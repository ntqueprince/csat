'use strict';
const norm=s=>String(s??'').trim().replace(/\s+/g,' ');
const head=s=>norm(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const blank='(Blank)';
// Match normalized headers by compact keys. These are not encryption.
function columnKey(value){
 let a=2166136261,b=5381;
 for(let i=0;i<value.length;i++){
  const n=value.charCodeAt(i);
  a=Math.imul(a^n,16777619);
  b=Math.imul(b,33)^n;
 }
 return (a>>>0).toString(36)+'.'+(b>>>0).toString(36);
}
const aliases={
 "ticket": [
  "1386n7k.fj79nw",
  "1f5meje.fj79vk",
  "1d7lsxs.6ek6gy",
  "s1sa91.sz2zcx",
  "1734vks.1rswe0o"
 ],
 "agent": [
  "y0mnt1.1bpvel7",
  "m65q5i.2t48fw",
  "u5rotk.1p48r1y"
 ],
 "ecode": [
  "1ny4d9x.2qdotp",
  "1m9vs14.6m9k7e",
  "7wibzv.1bq3jrl",
  "52z438.1jwkd6y",
  "1jrlmbf.4h909d"
 ],
 "tl": [
  "mwjppa.t10jlm",
  "j7xbrx.3hml9",
  "15w6ery.9s032c",
  "11d1e5.1yc8o6b"
 ],
 "tcode": [
  "8pvxr0.t1a86o",
  "sn9l8.9rry32",
  "17o1xrc.yj4be8"
 ],
 "manager": [
  "14xpa87.c0gssx",
  "ge93gs.hlsara"
 ],
 "process": [
  "17jcdbu.tuhxzi",
  "1krxedd.1q1m46h"
 ],
 "sub": [
  "i3d0bu.v9csyy",
  "13br4j5.7we2vh"
 ],
 "feedback": [
  "2rlro2.yo239w",
  "f4kef6.11ydi18"
 ],
 "response": [
  "nyk9pa.1l9pb3y",
  "1ac40a1.19x4opv",
  "osnk66.zcdi3q"
 ],
 "date": [
  "1my39eh.yirr4h",
  "1aadfuu.ynqbvc",
  "10t7phb.lecpsv"
 ],
 "stamp": [
  "1busqg6.1wm8x7s",
  "zsybl7.1ndrzt3",
  "1d1vptb.163jenn"
 ],
 "call": [
  "1hbe1fp.1q6ok8j",
  "moezms.vxl0sm"
 ],
 "month": [
  "1nicidh.2vxy0l",
  "1ezu2wv.1uqqkzf"
 ],
 "lead": [
  "1ci0nz6.npwhvo"
 ]
};
const dims=['agent','tl','manager','process','sub','feedback'];
const dates=['date','stamp','call'], fields=[...dims,...dates,'ecode','tcode','response','ticket','lead','month'];
const fmt=(y,m,d)=>String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
function iso(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return y>=1900&&y<=9999&&t.getUTCFullYear()===y&&t.getUTCMonth()+1===m&&t.getUTCDate()===d?fmt(y,m,d):'';}
const india=t=>new Date(t+19800000).toISOString().slice(0,10);
const monthNames=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function date(v,is1904=false){
 if(v instanceof Date)return Number.isFinite(+v)?v.toISOString().slice(0,10):'';
 if(typeof v==='number'||/^\d{4,6}(\.\d+)?$/.test(norm(v))){const n=Number(v);if(n<1||n>2958465)return '';const d=XLSX.SSF.parse_date_code(n,{date1904:is1904});return d?iso(d.y,d.m,d.d):'';}
 const s=norm(v);let a=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?=$|[T\s])/);
 if(a){const calendar=iso(+a[1],+a[2],+a[3]);if(!calendar)return '';if(/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)){const t=Date.parse(s);return Number.isFinite(t)?india(t):'';}return calendar;}
 a=s.match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?=$|[T\s])/);
 if(a)return iso(+a[4],+a[3],+a[1]);
 a=s.match(/^(\d{1,2})([ ./-])([a-z]{3})\2(\d{4}|\d{2})(?=$|[T\s])/i);
 if(!a)return '';
 const year=+a[4]+(a[4].length===2?(+a[4]<30?2000:1900):0);
 return iso(year,monthNames.indexOf(a[3].toLowerCase())+1,+a[1]);
}
const post=(type,data={},id)=>self.postMessage({type,id,...data});
let book, rows=[], meta, index={};
function cell(ws,r,c){if(c<0)return '';const x=ws['!data']?.[r]?.[c]??(Array.isArray(ws)?ws[r]?.[c]:ws[XLSX.utils.encode_cell({r,c})]);return x?.v??'';}
let calling=false;
const callingHeaders={...aliases,response:['n8mp7u.4i07is',...aliases.response],ecode:['1yx83vk.2qilw0',...aliases.ecode],manager:['1foyvi7.jtsheb',...aliases.manager],stamp:['7oyf86.1xmfnqc',...aliases.stamp]};
// Recognize only the complete, fixed-width ticket export when the header was omitted.
function ticketLayout(ws,b){
 if(b.e.c-b.s.c!==35)return null;
 const positions={lead:0,feedback:1,ticket:4,stamp:7,response:11,ecode:21,agent:22,tcode:23,tl:24,manager:26,process:27,sub:28,date:30,month:32,call:34};
 let ratings=0,identified=0;
 for(let r=b.s.r;r<=Math.min(b.e.r,b.s.r+29);r++){
  const get=k=>cell(ws,r,b.s.c+positions[k]);
  const value=norm(get('response'));
  if(!value)continue;
  if(!/^(good|bad)$/i.test(value)||!date(get('date'))||!date(get('stamp')))return null;
  if(!/^\d+$/.test(norm(get('lead')))||!/^([a-z]+[-_]?)?\d+$/i.test(norm(get('ticket'))))return null;
  ratings++;
  if(norm(get('agent'))&&norm(get('tl'))&&/^[a-z]+\d+$/i.test(norm(get('ecode')))&&/^[a-z]+\d+$/i.test(norm(get('tcode'))))identified++;
 }
 if(!ratings||!identified)return null;
 return Object.fromEntries(Object.entries(positions).map(([k,n])=>[k,b.s.c+n]));
}
function loadSheet(name,id){
 const ws=book.Sheets[name];if(!ws?.['!ref'])throw Error('This worksheet is empty.');
 const b=XLSX.utils.decode_range(ws['!ref']);let hdr=-1,col={},inferred=false;
 for(let r=b.s.r;r<=Math.min(b.e.r,b.s.r+499);r++){
  const found={};for(let c=b.s.c;c<=b.e.c;c++){const k=columnKey(head(cell(ws,r,c)));if(!calling&&k==="vgm9gg.cd2ne6")found.ticket=c;for(const [f,list] of Object.entries(calling?callingHeaders:aliases)){if(found[f]===undefined&&list.includes(k))found[f]=c;}}
  if(calling){
   if(found.agent===undefined||found.tl===undefined)continue;
   for(let c=b.s.c;c<=b.e.c;c++){
    const h=columnKey(head(cell(ws,r,c)));
    if(h==='1yx83vk.2qilw0')found.ecode=c;
    if(h==='n8mp7u.4i07is')found.response=c;
   }
  }
  if(!calling&&found.tl!==undefined&&found.agent!==undefined&&found.response===undefined&&
    Array.from({length:b.e.c-b.s.c+1},(_,i)=>columnKey(head(cell(ws,r,b.s.c+i)))).includes(callingHeaders.response[0])){
   throw Error('Calling data detected. Select Calling CSAT and paste or upload again.');
  }
  if(found.response!==undefined&&dates.some(k=>found[k]!==undefined)){hdr=r;col=found;break;}
  if(!calling&&r===b.s.r&&found.response===undefined){
   const layout=ticketLayout(ws,b);
   if(layout){hdr=r-1;col=layout;inferred=true;break;}
  }
 }
 if(hdr<0&&calling)throw Error('Choose the raw sheet with agent, team leader, rating and date columns.');
 if(hdr<0&&!inferred)throw Error('Select the raw Ticket sheet and include the header row with Good/Bad ratings and a date. For call feedback, choose Calling CSAT.');
 if(!dates.some(k=>col[k]!==undefined))throw Error('No reporting date column found. Include a reporting date or timestamp.');
 rows=[];index={};let valid=0,blankResponse=0,unknown=0,empty=0;
 const opts=Object.fromEntries(dims.map(k=>[k,new Map()]));
 const sets=Object.fromEntries(dates.map(k=>[k,new Set()]));
 const badDates=Object.fromEntries(dates.map(k=>[k,0]));
 const agentTL=new Map(),processTL=new Map(), is1904=!!book.Workbook?.WBProps?.date1904;
 for(let r=hdr+1;r<=b.e.r;r++){
  if((r-hdr)%20000===0)post('progress',{label:'Reading rows',percent:Math.min(98,55+Math.round((r-hdr)/(b.e.r-hdr)*43))},id);
  const get=k=>cell(ws,r,col[k]??-1);
  const values={};let has=false;
  for(const k of fields){const v=get(k);values[k]=v;if(v!==null&&v!==undefined&&String(v).trim())has=true;}
  if(!has){for(let c=b.s.c;c<=b.e.c;c++){if(norm(cell(ws,r,c))){has=true;break;}}if(!has){empty++;continue;}}
  const rec={};
  for(const k of dims){
   const label=norm(values[k]), code=k==='agent'?norm(values.ecode):k==='tl'?norm(values.tcode):'';
   const key=code?'id:'+code.toLowerCase():'name:'+label.toLowerCase();
   const m=opts[k];if(!m.has(key)||(!m.get(key).named&&label))m.set(key,{key,label:label||blank,code,named:!!label});rec[k]=key;
  }
  if(calling){
   if(!processTL.has(rec.process))processTL.set(rec.process,new Set());
   processTL.get(rec.process).add(rec.tl);
  }
  if(!agentTL.has(rec.agent))agentTL.set(rec.agent,new Set());agentTL.get(rec.agent).add(rec.tl);
  for(const k of dates){if(col[k]===undefined){rec[k]='';continue;}let d=date(values[k],is1904);rec[k]=d;if(d)sets[k].add(d);else badDates[k]++;}
  const response=norm(values.response).toLowerCase();rec.r=response==='good'?1:response==='bad'?2:response?3:0;
  if(rec.r===2)rec.badId=norm(col.ticket!==undefined?values.ticket:calling?values.lead:undefined);
  if(rec.r===1||rec.r===2)valid++;else if(rec.r===0)blankResponse++;else unknown++;
  rows.push(rec);
 }
 index=opts;
 const lists=Object.fromEntries(dims.map(k=>[k,[...opts[k].values()].map(v=>({key:v.key,label:v.label,code:v.code})).sort((a,b)=>a.label.localeCompare(b.label)||a.code.localeCompare(b.code))]));
 const dayLists=Object.fromEntries(dates.filter(k=>col[k]!==undefined).map(k=>[k,[...sets[k]].sort()]));
 const dateDefault=dates.find(k=>dayLists[k]?.length)??Object.keys(dayLists)[0];
 meta={processTL:Object.fromEntries([...processTL].map(([k,v])=>[k,[...v]])),idType:col.ticket!==undefined?'Ticket':calling&&col.lead!==undefined?'Lead':'',count:rows.length,valid,blankResponse,unknown,empty, badDates,options:lists,dates:dayLists,dateDefault,agentTL:Object.fromEntries([...agentTL].map(([k,v])=>[k,[...v]])),missing:dims.filter(k=>col[k]===undefined),sheets:book.SheetNames, sheet:name};
 return meta;
}
function total(label){return {label,g:0,b:0,x:0,u:0};}
function add(a,r){if(r===1)a.g++;else if(r===2)a.b++;else if(r===0)a.x++;else a.u++;}
function finish(a){a.n=a.g+a.b;a.p=a.n?a.g/a.n:null;return a;}
function report(q){
 const sel=Object.fromEntries(dims.map(k=>[k,new Set(q.filters?.[k]||[])]));
 const active=dims.filter(k=>sel[k].size);
 const some=new Set(q.days||[]), months=new Set(q.months||[]);
 const badTeams=new Map();let missingIds=0;
 const m=new Map(),g=total('Grand Total');let skipped=0, matched=0,invalid=0,first='',last='';const expanded=q.breakdown&&q.group==='tl';
 for(const r of rows){
  let ok=true;for(const k of active){if(!sel[k].has(r[k])){ok=false;break;}}if(!ok)continue;
  const d=r[q.dateCol];
  if(!d){invalid++;if(q.temporal){skipped++;continue;}}
  if(q.temporal&&((q.from&&d<q.from)||(q.to&&d>q.to)||(some.size&&!some.has(d))||(months.size&&!months.has(d.slice(0,7)))))continue;
  matched++;if(d){if(!first||d<first)first=d;if(!last||d>last)last=d;}add(g,r.r);
  if(r.r===2){
   if(!r.badId)missingIds++;
   else{
    if(!badTeams.has(r.tl))badTeams.set(r.tl,new Map());
    const agents=badTeams.get(r.tl);
    if(!agents.has(r.agent))agents.set(r.agent,new Set());
    agents.get(r.agent).add(r.badId);
   }
  }
  const k=q.group;let key,label;
  if(k==='overall'){key='all';label='Overall Summary';}
  else if(k==='date'){key=d;label=d||'(Invalid date)';}
  else if(k==='month'){key=d.slice(0,7);label=key||'(Invalid date)';}
  else{key=r[k];const o=index[k]?.get(key);label=o?o.label+(o.code?' · '+o.code:''):blank;}
  let group=m.get(key);if(!group){group=total(label);group.key=key;if(expanded)group.a=new Map();m.set(key,group);}add(group,r.r);
  if(expanded){let a=group.a.get(r.agent);if(!a){const o=index.agent.get(r.agent);a=total(o.label+(o.code?' · '+o.code:''));group.a.set(r.agent,a);}add(a,r.r);}
 }
 const list=[...m.values()].map(o=>{if(o.a){o.children=[...o.a.values()].map(finish);delete o.a;}return finish(o);});
 const badIds=[];
 for(const [tl,agents] of badTeams){
  const team=index.tl.get(tl);
  const lines=['TL: '+(team.named?team.label:team.code||blank)];
  for(const [key,ids] of agents){
   const a=index.agent.get(key);
   lines.push(a.label+(a.code?' - '+a.code:'')+' ('+ids.size+')', [...ids].join(', '));
  }
  badIds.push(lines.join('\n'));
 }
 return {badIds:badIds.join('\n\n'),missingIds,rows:list,grand:finish(g),matched,invalid,skipped,first,last};
}
function xlsx(reports){
 const b=XLSX.utils.book_new();
 for(const [i,r] of reports.entries()){
 const lines=[[r.title],[r.range],[r.groupLabel,'Bad','Good','Grand Total','%AGE',r.neededHeader]];
 for(const row of [...r.rows,r.grand])lines.push([row.label,row.b,row.g,row.n,row.p===null?'N/A':row.p,row.balance]);
 if(r.hideTarget)for(const line of lines.slice(2))line.pop();
 const ws=XLSX.utils.aoa_to_sheet(lines);
 for(let j=4;j<=lines.length;j++)if(ws['E'+j]?.t==='n')ws['E'+j].z='0.00%';
 ws['!cols']=[{wch:Math.min(65,Math.max(23,r.rows.reduce((w,x)=>Math.max(w,x.label.length+3),0)))},{wch:10},{wch:10},{wch:16},{wch:12}];
 if(!r.hideTarget)ws['!cols'].push({wch:22});
 ws['!merges']=[{s:{r:0,c:0},e:{r:0,c:r.hideTarget?4:5}},{s:{r:1,c:0},e:{r:1,c:r.hideTarget?4:5}}];
 XLSX.utils.book_append_sheet(b,ws,'Report '+(i+1));
 }
 return XLSX.write(b,{type:'array',bookType:'xlsx',compression:true});
}
self.onmessage=({data:q})=>{const {type,id}=q;try{
 if(type==='open'){
  post('progress',{percent:35,label:'Parsing workbook'},id);
  // Let date() interpret CSV date strings before SheetJS can read them as month-first.
  calling=!!q.calling;
  const opts={type:'array',dense:true,raw:true,cellDates:false,cellText:false,cellHTML:false,cellFormula:false,bookVBA:false};
  if(q.tabPaste)opts.FS='\t';
  const rawRank=n=>/^(rawdata|raw)$/.test(head(n))||columnKey(head(n))==="1yr0iee.eh3gl2"?0:head(n).includes('raw')?1:2;
  const names=calling&&new Uint8Array(q.buffer)[0]===80?XLSX.read(q.buffer,{...opts,bookSheets:true}).SheetNames:null;
  const raw=names?.slice().sort((a,b)=>rawRank(a)-rawRank(b)).find(n=>rawRank(n)<2);
  book=XLSX.read(q.buffer,raw?{...opts,sheets:[raw]}:opts);
  if(raw)book.SheetNames=[raw];
  if(!book.SheetNames.length)throw Error('No worksheets found.');
  let name=book.SheetNames[0], result,last;
  for(const n of book.SheetNames){try{result=loadSheet(n,id);name=n;break;}catch(e){last=e;}}
  if(!result&&raw){
   book=XLSX.read(q.buffer,opts);
   for(const n of book.SheetNames){try{result=loadSheet(n,id);name=n;break;}catch(e){last=e;}}
  }
  if(!result){rows=[];post('sheetError',{message:last?.message,sheets:book.SheetNames,sheet:name},id);}
  else post('loaded',{meta:result},id);
 }else if(type==='sheet'){try{post('loaded',{meta:loadSheet(q.name,id)},id);}catch(e){rows=[];post('sheetError',{message:e.message,sheets:book.SheetNames,sheet:q.name},id);}}
 else if(type==='report')post('report',{result:report(q.query)},id);
 else if(type==='xlsx'){const buffer=xlsx(q.reports);self.postMessage({type:'xlsx',id,buffer},[buffer]);}
 }catch(e){post('error',{message:e.message||String(e)},id);}};

