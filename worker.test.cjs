'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{performance}=require('node:perf_hooks');
const js=fs.readFileSync(__dirname+'/xlsx.full.min.js','utf8'), worker=fs.readFileSync(__dirname+'/worker.js','utf8');
let out=[];const ctx=vm.createContext({console,self:{postMessage:m=>out.push(m)}});vm.runInContext(js+'\n'+worker,ctx);
const XLSX=ctx.XLSX;
function send(type,o={}){
 out=[];ctx.incoming={type,id:1,...o};vm.runInContext('self.onmessage({data:incoming})',ctx);
 const t=out.at(-1);assert.ok(t,'missing worker message');return t;
}
function sendBytes(type,buf,calling=false){ctx.callMode=calling;out=[];ctx.raw=buf.length<120000?Array.from(buf):buf;
 vm.runInContext("self.onmessage({data:{type: '"+type+"',id:1,calling:callMode,buffer:Uint8Array.from(raw).buffer}})",ctx);
 const t=out.at(-1);assert.ok(t,'missing worker message');return t;}
function bytes(str){return Buffer.from(str);}
const base={group:'agent',dateCol:'date',filters:{},temporal:false};
function report(q={}){const result=send('report',{query:{...base,...q}});assert.equal(result.type,'report',JSON.stringify(result));return result.result;}
const hdr=['Lead ID','Process','Date','Response','Agent Code','Agent Name','TL Code','TL Name','Manager Name','Subprocess','Feedback','Call Date','Response Date Time'];
const list=[
 ['TEST-001','Process A','02-02-2032',' Good ','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Category A','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Process A','2032-02-02','GOOD','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Category A','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Process A','2032-02-02','GOOD','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Category A','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Process A','03/02/2032','bad','DEMO-A01','Demo Agent 01','DEMO-T02','Demo Team B','Demo Manager 01','Category A','SMS','02/02/2032','2032-02-02T21:00:00Z'],
 ['TEST-002','Process A','03/02/2032','good','DEMO-A02','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Correction','Email','02/02/2032','2032-02-02T21:00:00Z'],
 ['TEST-003','Process B','2032-03-02','bad','DEMO-A03','Demo Agent 02','DEMO-T02','Demo Team B','Demo Manager 02','Category A','SMS','','2032-03-02T09:00:00Z'],
 ['TEST-004','Process A','2032-02-15','neutral','DEMO-A04','Demo Agent 03','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-005','Process A','2032-02-16','','','','','','','','','',''],
 ['TEST-006','Process A','31/02/2032','bad','DEMO-A04','Demo Agent 03','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-007','Process A',48251.5,'good','DEMO-A05','Demo Agent 04','DEMO-T01','Demo Team A','Demo Manager 01','','','',''],
 ['TEST-008','Process B','2032-03-05','good','DEMO-A06','Demo Agent <script>TEST</script>','DEMO-T02','Demo Team B','Demo Manager 01','','','',''],
 ['TEST-009','Process B','2032-03-20','good','DEMO-A07','Demo Agent 07','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-010','Process B','2032-03-21','bad','DEMO-A07','Demo Agent 07','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 [],
];
const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Readme'],['Synthetic example']]),'Readme');
 XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Standalone test workbook'],hdr,...list]),'Feedback');
 XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([hdr,list[5]]),'Bad Only');
const xbuf=XLSX.write(book,{type:'buffer',bookType:'xlsx'});
function t(name,fn){fn();console.log('PASS '+name);}
t('XLSX and detection of usable sheet with shifted columns',()=>{const r=sendBytes('open',xbuf);assert.equal(r.type,'loaded');assert.equal(r.meta.sheet,'Feedback');assert.equal(r.meta.count,13);assert.equal(r.meta.valid,11);assert.equal(r.meta.blankResponse,1);assert.equal(r.meta.unknown,1);assert.equal(r.meta.badDates.date,1);assert.equal(r.meta.dates.stamp[0],'2032-02-02');});
t('records, not unique IDs; weighted totals; same names distinct',()=>{const r=report();assert.equal(r.grand.g,7);assert.equal(r.grand.b,4);assert.equal(r.grand.p,7/11);assert.equal(r.rows.filter(a=>a.label.startsWith('Demo Agent 01')).length,2);assert.equal(r.rows.find(a=>a.key==='id:demo-a01').p,.75);});
t('TL, independent agent and overlap across TL transfer',()=>{assert.equal(report({group:'tl',breakdown:true}).rows.find(x=>x.key==='id:demo-t01').children.length,3);assert.equal(report({filters:{tl:['id:demo-t01']}}).grand.g,5);assert.equal(report({filters:{agent:['id:demo-a01']}}).grand.n,4);assert.equal(report({filters:{agent:['id:demo-a01'],tl:['id:demo-t02']}}).grand.b,1);});
t('date, exact date, period and invalid dates',()=>{const r=report({group:'date',temporal:true,from:'2032-02-02',to:'2032-02-03'});assert.equal(r.rows.length,2);assert.equal(r.grand.g,4);assert.equal(r.grand.b,1);assert.equal(r.first,'2032-02-02');assert.equal(r.last,'2032-02-03');assert.equal(r.skipped,1);assert.equal(report({temporal:true,days:['2032-02-02','2032-03-02']}).grand.n,4);});
t('month, multiple months, historical cutoff and combined dimensions',()=>{const r=report({group:'month',temporal:true,months:['2032-02','2032-03'],filters:{process:['name:process a']}});assert.equal(r.rows.length,1);assert.equal(r.grand.g,5);assert.equal(r.grand.b,1);assert.equal(report({group:'manager',temporal:true,from:'2032-02-01',to:'2032-02-02',filters:{process:['name:process a'],feedback:['name:sms'],sub:['name:category a']}}).grand.n,3);});
t('N/A for unknown-only and no results without silently falling back',()=>{const r=report({temporal:true,from:'2032-02-15',to:'2032-02-16'});assert.equal(r.grand.p,null);assert.equal(r.grand.u,1);assert.equal(r.grand.x,1);assert.equal(report({temporal:true,from:'2030-01-01',to:'2030-01-01'}).matched,0);});
t('reporting date override and readable malicious-looking text',()=>{const r=report({dateCol:'call',temporal:true,from:'2032-02-01',to:'2032-02-01'});assert.equal(r.grand.n,3);assert.ok(report().rows.some(o=>o.label.includes('<script>')));});
t('Excel export numeric counts and percentages in a two-report workbook',()=>{const r=report();const e=send('xlsx',{reports:[{...r,title:'Test',range:'All',groupLabel:'Agent Name'},{...r,title:'Second',range:'All',groupLabel:'Agent Name'}]});assert.equal(e.type,'xlsx');ctx.xlsOut=e.buffer;const b=vm.runInContext('XLSX.read(new Uint8Array(xlsOut),{type:"array",cellNF:true})',ctx);assert.equal(b.SheetNames.length,2);const s=b.Sheets[b.SheetNames[0]],i=r.rows.length+4;assert.equal(s['D'+i].v,11);assert.equal(s['E'+i].v,7/11);assert.equal(s['E'+i].z,'0.00%');});
t('switch worksheet, only bad, legacy XLS and CSV support',()=>{assert.equal(send('sheet',{name:'Bad Only'}).type,'loaded');assert.equal(report().grand.p,0);const b=XLSX.write(book,{type:'buffer',bookType:'biff8'});assert.equal(sendBytes('open',b).type,'loaded');assert.equal(report().grand.n,11);const z=sendBytes('open',bytes('Date,Response\n2032-02-02,good'));assert.equal(z.type,'loaded');assert.equal(report().grand.p,1);});
t('missing and corrupted inputs rejected without false reports',()=>{assert.equal(sendBytes('open',bytes('x,y\n1,2')).type,'sheetError');assert.notEqual(sendBytes('open',Buffer.from([80,75,3,4,1,0,1])).type,'loaded');});
t('day-first CSV and spreadsheet date text filter by the same calendar days',()=>{
 const lines=[['Date','Response'],['01/12/2026','Good'],['02-12-2026','Good'],['03.12.2026','Bad'],['04-Dec-26','Good'],['5 Dec 2026','Good'],['2026-12-10T20:00:00Z','Bad'],['31.11.2026','Good']];
 const dateBook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(dateBook,XLSX.utils.aoa_to_sheet(lines),'Dates');
 for(const bookType of ['csv','xlsx']){
  const data=XLSX.write(dateBook,{type:'buffer',bookType});
  const loaded=sendBytes('open',data);
  assert.equal(loaded.type,'loaded');
  assert.deepEqual(Array.from(loaded.meta.dates.date),['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-11']);
  assert.equal(report().grand.n,7);
  const r=report({group:'date',temporal:true,from:'2026-12-01',to:'2026-12-05'});
  assert.equal(r.grand.n,5);assert.equal(r.skipped,1);
 }
});
t('default to response timestamp when Date has no readable values',()=>{
 const loaded=sendBytes('open',bytes('Date,Response Date Time,Response\n,01/12/2026 14:35:00,Good\nN/A,02/12/2026 10:00:00,Bad'));
 assert.equal(loaded.type,'loaded');assert.equal(loaded.meta.dateDefault,'stamp');
 assert.equal(report({dateCol:loaded.meta.dateDefault,temporal:true,days:['2026-12-01']}).grand.g,1);
});
if(process.argv.includes('--fixtures')){
 const p=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'csat-test-'));fs.writeFileSync(p+'/feedback.xlsx',xbuf);
 fs.writeFileSync(p+'/mixed.csv',[hdr.join(','),...list.filter(x=>x.length).map(x=>x.join(','))].join('\n'));
 console.log('Fictional fixtures: '+p);
}
function synthetic(n){const heads='Date,Response,Agent Name,Agent Code,TL Name,TL Code,Manager Name,Process,Subprocess,Feedback,Lead ID\n';const a=new Array(n);
 for(let i=0;i<n;i++)a[i]='2032-02-'+String(i%28+1).padStart(2,'0')+','+(i%10===0?'Bad':'Good')+',Demo Agent '+(i%1000)+',DEMO-A'+(i%1000)+',Demo Team '+(i%30)+',DEMO-T'+(i%30)+',Demo Manager '+(i%10)+','+(i%2?'Process A':'Process B')+',Processing,SMS,TEST-'+(i%1250);
 return Buffer.from(heads+a.join('\n'));}
if(process.argv.includes('--bench')){
 for(const n of [10000,50000,100000,500000]){
  const b=synthetic(n);let a=performance.now();const f=sendBytes('open',b);const parse=(performance.now()-a).toFixed(0);
  assert.equal(f.type,'loaded');assert.equal(f.meta.count,n);
  a=performance.now();const r=report({group:'tl',filters:{process:['name:process a']},temporal:true,from:'2032-02-01',to:'2032-02-28'});const aggregate=(performance.now()-a).toFixed(0);
  assert.equal(r.grand.n,n/2);assert.equal(r.grand.g,n/2);assert.equal(report().grand.b,n/10);
  console.log('BENCH CSV '+n+' rows; '+(b.length/1048576).toFixed(1)+' MiB; parse '+parse+' ms; filter & aggregate '+aggregate+' ms; RSS '+Math.round(process.memoryUsage().rss/1048576)+' MiB');
 }
}
if(process.argv.includes('--wide')){
 const heads=[...hdr,...Array.from({length:23},(_,i)=>'Extra '+i)];const rows=[heads];
 for(let i=0;i<9033;i++)rows.push([...list[i%9],...Array.from({length:23},(_,j)=>'value-'+j+'-'+(i%479))]);
 const b=XLSX.utils.book_new();XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet(rows),'Feedback');const raw=XLSX.write(b,{type:'buffer',bookType:'xlsx',compression:true});
 const a=performance.now();const f=sendBytes('open',raw);const parse=(performance.now()-a).toFixed(0);assert.equal(f.type,'loaded');assert.equal(f.meta.count,9033);console.log('BENCH XLSX 9,033 rows × 36 cols; '+(raw.length/1048576).toFixed(1)+' MiB; parse '+parse+' ms');
}


t('Bad IDs by TL and agent, filtered dates, duplicates, blanks and no Ticket-to-Lead fallback',()=>{
 const csv=['TL,Agent,Agent Code,Date,Response,Ticket ID,Lead ID','Team X,A,P1,2032-01-01,Bad,001,L1','Team X,A,P1,2032-01-01,Bad,001,L2','Team X,A,P2,2032-01-01,Bad,002,L3','Team X,A,P1,2032-01-01,Good,003,L4','Other,B,P3,2032-01-01,Bad,004,L5','Team X,A,P1,2032-02-01,Bad,005,L6','Team X,A,P1,2032-01-01,Bad,,L7'];
 assert.equal(sendBytes('open',bytes(csv.join('\n'))).meta.idType,'Ticket');
 const r=report({filters:{tl:['name:team x']},temporal:true,to:'2032-01-31'});
 assert.equal(r.grand.b,4);assert.equal(r.missingIds,1);
 assert.equal(r.badIds,'TL: Team X\nA - P1 (1)\n001\nA - P2 (1)\n002');
 assert.equal(sendBytes('open',bytes('Date,Response,Lead ID\n2032-01-01,Bad,L9')).meta.idType,'');
 assert.equal(report().badIds,'');
 assert.equal(report().grand.b,1);
});

t('Calling CSAT selects Raw Data and uses Emp ID, TL and Date for workbook and paste',()=>{
 const data=[['Lead ID','Response','Agent Code','Emp ID','Agent Name','TL Name','Date'],
 ['001','BAD','BDemo1','Demo1','Agent A','Team A','18-Dec-26'],
 ['002','GOOD','BDemo1','Demo1','Agent A','Team A','18-Dec-26'],
 ['003','GOOD','BDemo1','Demo1','Agent A','Team A','18-Nov-26'],
 ['004','BAD','BDemo2','Demo2','Agent B','Team B','18-Dec-26']];
 const wb=XLSX.utils.book_new();
 for(const n of ['Summary','Daily','Raw Data','Pivot'])XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(n==='Raw Data'?data:data.slice(0,2)),n);
 for(const buf of [XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),bytes(data.map(r=>r.join('\t')).join('\r\n'))]){
  const z=sendBytes('open',buf,true);
  assert.equal(z.type,'loaded',z.message);assert.equal(z.meta.count,4);
  assert.equal(z.meta.options.agent[0].code,'Demo1');
  const r=report({filters:{tl:['name:team a']},temporal:true,from:'2026-12-01'});
  assert.equal(r.grand.n,2);assert.equal(r.grand.p,0.5);assert.ok(r.badIds.endsWith('001'));
 }
});

t('Calling multi-TL and multi-process selection with search and date filtering',()=>{
 const csv=['Agent Name,TL Name,Response,Process,Date','A,T1,GOOD,Process B,18-Dec-26','B,T2,BAD,Process C,18-Dec-26','C,T3,BAD,Process B,18-Dec-26','A,T1,BAD,Process A,18-Dec-26','B,T2,GOOD,Process B,18-Nov-26'];
 const {meta}=sendBytes('open',bytes(csv.join('\n')),true);
 const elements={};
 function mk(){return {children:[],append(...c){this.children.push(...c);this.textContent=c.at(-1)},replaceChildren(){this.children=[]}}}
 const $=id=>elements[id]??=mk();
 const state={filters:{process:new Set()},picker:new Map([['process',()=>{}]])};
 let teams;
 const app=fs.readFileSync(__dirname+'/app.js','utf8');
 vm.runInNewContext(app.slice(app.indexOf('function matchingTeams('),app.indexOf('let importing=false'))+'setupCallFilters();',{meta,state,mk,$,document:{createTextNode:v=>v},calling:true,choosingTL:true,startReport:t=>teams=[...t]});
 assert.ok($('callApply').disabled);
 const toggle=(i,on)=>{const box=$('processList').children[i].children[0];box.checked=on;box.onchange();};
 toggle(0,true);
 assert.deepEqual($('teamList').children.map(l=>l.textContent),['T1']);
 assert.equal($('callApply').disabled,false);
 const first=$('teamList').children[0].children[0];first.checked=true;first.onchange();
 toggle(2,true);
 assert.equal($('teamList').children.length,2);
 toggle(0,false);
 assert.equal($('teamList').children[0].textContent,'T2');
 $('callApply').onclick();
 assert.equal(teams.length,0);
 toggle(1,true);toggle(2,false);
 $('callApply').onclick();
 assert.equal($('group').value,'agent');
 const all=report({group:$('group').value,filters:{tl:[...teams],process:[...state.filters.process]},temporal:true,from:'2026-12-01'});
 assert.deepEqual(Array.from(all.rows,x=>x.label),['A','C']);assert.equal(all.rows.length,2);assert.equal(all.grand.n,2);assert.equal(all.grand.b,1);
 toggle(1,false);
 assert.equal($('teamList').children.length,3);
 for(const id of ['teamList','processList']){
  for(const item of $(id).children.slice(id==='teamList'?0:1,id==='teamList'?2:3)){
   const box=item.children[0];box.checked=true;box.onchange();
  }
 }
 $('teamQuery').value='T2';$('teamQuery').oninput();
 assert.ok($('teamList').children[0].hidden);
 assert.equal($('callApply').disabled,false);
 $('callApply').onclick();
 const r=report({filters:{tl:teams,process:[...state.filters.process]},temporal:true,from:'2026-12-01'});
 assert.equal(r.grand.g,1);assert.equal(r.grand.b,1);
});

t('Calling target controls default off, switch on, Ticket unaffected',()=>{
 const el={};const $=id=>el[id]??={closest(){return this}};
 const s=fs.readFileSync(__dirname+'/app.js','utf8');
 const ctx={$,calling:true,sort:{key:"p"},render:()=>{}};
 vm.runInNewContext(s.slice(s.indexOf('function syncCallingTarget()'),s.indexOf('function chooseMode('))+'syncCallingTarget()',ctx);
 assert.equal($('editTarget').hidden,true);assert.equal($('target').hidden,true);
 $('callTargetEnabled').checked=true;$('callTargetEnabled').onchange();
 assert.equal($('editTarget').hidden,false);
 ctx.calling=false;$('callTargetEnabled').checked=false;ctx.syncCallingTarget();
 assert.equal($('editTarget').hidden,false);assert.equal($('callTargetSwitch').hidden,true);
});

t('Calling reset keeps the same data, returns to selection and queues the next image',()=>{
 const app=fs.readFileSync(__dirname+'/app.js','utf8');
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 const el={},$=id=>el[id]??={};
 const keys=['tl','process'],filters={tl:new Set(['a']),process:new Set(['b'])};
 const w={},meta={dateDefault:'date'},noop=()=>{};
 let shown=false,copied=false;
 const ctx={$,calling:true,meta,w,loading:false,keys,state:{filters,picker:new Map(keys.map(k=>[k,noop])),days:new Set(),months:new Set()},expanded:new Set(),document:{querySelectorAll:()=>[]},syncCallingTarget:noop,periodFields:noop,moreOptions:noop,clearTimeout:noop,reportTimer:0,choosingTL:false,cancelImageCopy:noop,render:noop,showTLChoice:()=>shown=true,copyStatus:noop,copyVersion:1,setTimeout:fn=>fn(),reports:()=>[],copyReportImage:()=>copied=true};
 vm.runInNewContext(part('function reset(hard','function wipe()')+part('function schedule()','function sorted(')+part("$('callReset').onclick","for(const type of ['dragover'")+part('function queueImageCopy(', "$('autoCopy').onchange"),ctx);
 $('callReset').onclick();
 assert.ok(shown);assert.equal(ctx.w,w);assert.equal(ctx.meta,meta);
 assert.equal(filters.tl.size+filters.process.size,0);
 ctx.result={matched:2};ctx.queueImageCopy();assert.ok(copied);
});

t('Calling target column follows toggle in image, text and Excel',()=>{
 const app=fs.readFileSync(__dirname+'/app.js','utf8');
 const drawn=[],noop=()=>{};
 const canvas={scale:noop,fillRect:noop,strokeRect:noop,fillText:x=>drawn.push(x),measureText:s=>({width:s.length*6})};
 const env={document:{createElement:()=>({getContext:()=>canvas})},number:String,percent:()=>'80%',balanceColors:()=>({}),cls:()=>''};
 vm.runInNewContext(app.slice(app.indexOf('function textExport('),app.indexOf("$('copyBad').onclick"))+app.slice(app.indexOf('function wraps('),app.indexOf('const toBlob=')),env);
 const row={label:'Agent A',g:4,b:1,n:5,p:.8,balance:'6 Good needed'};
 for(const hideTarget of [true,false]){
  const r={title:'Calling',range:'MTD',groupLabel:'Agent',neededHeader:'90+%',filterTags:[],rows:[row],grand:row,hideTarget};
  drawn.length=0;
  env.makeCanvas([{r,chunk:[{row,n:1}],piece:0,count:1}],'side',true);
  for(const value of [drawn.join(' '),env.textExport([r]),env.textExport([r],true)]){
   assert.equal(value.includes('90+%'),!hideTarget);assert.equal(value.includes('6 Good needed'),!hideTarget);
   assert.ok(value.includes('80%'));
  }
  const e=send('xlsx',{reports:[r]});
  const sheet=XLSX.read(e.buffer,{type:'array'}).Sheets['Report 1'];
  assert.equal(!!sheet.F3,!hideTarget);assert.equal(sheet.E4.v,.8);
 }
});

t('Ticket shortcuts keep primary slots and skip ambiguous matches',()=>{
 const app=fs.readFileSync(__dirname+'/app.js','utf8'),env={};
 vm.runInNewContext(app.slice(app.indexOf('function ticketTeams('),app.indexOf('function shortcutLabel(')),env);
 const a={label:'  SUxxAN Example'},b={label:'TaXun Test'};
 const slots=env.ticketTeams([b,{label:'Other'},a]);
 assert.deepEqual(Array.from(slots),[null,a,null,null,b]);
 assert.equal(env.ticketTeams([a,{label:'Suyyan Demo'}])[1],null);
 assert.ok(env.ticketTeams([]).every(v=>!v));
});

t('Preferred ID takes priority over generic Ticket and Lead IDs',()=>{
 const originalKey=vm.runInContext('columnKey',ctx);
 ctx.preferredKey='vgm9gg.cd2ne6';
 vm.runInContext("{const original=columnKey;columnKey=v=>v==='samplekey'?preferredKey:original(v)}",ctx);
 try{
 const rows=['Lead ID,Ticket,Sample Key,Response,Agent Name,TL Name,Date,Response','L1,X1,TEST001,Bad,A,T,01-Nov-26,NO','L2,X2,TEST002,Good,A,T,01-Nov-26,NO','L3,X3,,Bad,A,T,01-Nov-26,NO'];
 for(const separator of [',','\t']){
  assert.equal(sendBytes('open',bytes(rows.join('\n').replaceAll(',',separator))).meta.idType,'Ticket');
  const r=report();
  assert.equal(r.badIds,'TL: T\nA (1)\nTEST001');
  assert.equal(r.missingIds,1);
 }
 }finally{ctx.columnKey=originalKey;}
});

t('Headerless ticket layout retains first row and rejects shifted or unrelated data',()=>{
 const row=Array(36).fill('');
 Object.assign(row,{0:'12345',4:'DEMO001',7:'2026-11-01 10:00:00',11:'Bad',21:'E001',22:'Example',23:'T001',24:'Team A',30:'01-Nov-26',35:'NO'});
 const open=rows=>sendBytes('open',bytes(rows.map(x=>x.join('\t')).join('\n')));
 assert.equal(open([row,row]).meta.count,2);
 assert.equal(report().grand.b,2);assert.ok(report().badIds.endsWith('DEMO001'));
 assert.equal(open([row.slice(1)]).type,'sheetError');
 row[7]='invalid';assert.equal(open([row]).type,'sheetError');
 assert.equal(sendBytes('open',bytes('Note\n'.repeat(60)+'Date,Response\n01-Nov-26,Good')).meta.count,1);
});

t('Clear data releases uploaded data, hidden lists, search fields and selection handlers',()=>{
 const app=fs.readFileSync(__dirname+'/app.js','utf8');
 const elements={},noop=()=>{},search={value:'old'},panel={open:true};
 const $=id=>elements[id]??={value:'old',defaultValue:'Default',textContent:'old',oninput:noop,onclick:noop,
  replaceChildren(){this.textContent=''},append:noop,reset(){$('pasteData').value=''}};
 let terminated=false,canceled=false;
 const ctx={$,w:{terminate(){terminated=true}},clearTimeout:noop,reportTimer:2,cancelImageCopy:()=>canceled=true,
  expanded:new Set(['old']),document:{querySelectorAll:q=>q.includes('search')?[search]:[panel]},
  meta:{},query:{},result:{},pin:{},saveLabel:'old',fileName:'old',moreOptions:noop,showPaste:noop,
  setSheets:noop,reset:noop,fileInfo:noop,render:noop,message:noop};
 vm.runInNewContext(app.slice(app.indexOf('function wipe()'),app.indexOf('async function openFile'))+'wipe()',ctx);
 assert.ok(terminated&&canceled);
 for(const key of ['w','meta','query','result','pin'])assert.equal(ctx[key],null);
 for(const id of ['teamList','processList','ticketList','tlCards','tbody','printOnly','compareView','teamCount','processCount'])assert.equal($(id).textContent,'');
 for(const id of ['callApply','bothTLs','allTLs'])assert.equal($(id).onclick,null);
 for(const id of ['teamQuery','processQuery','pasteData','file'])assert.equal($(id).value,'');
 assert.equal(ctx.saveLabel,'');assert.equal(ctx.fileName,'');assert.equal(search.value,'');
 assert.equal(panel.open,false);assert.equal($('title').value,'Default');
});
