'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{performance}=require('node:perf_hooks');
const js=fs.readFileSync(__dirname+'/xlsx.full.min.js','utf8'), worker=fs.readFileSync(__dirname+'/worker.js','utf8');
let out=[];const ctx=vm.createContext({console,self:{postMessage:m=>out.push(m)}});vm.runInContext(js+'\n'+worker,ctx);
const XLSX=ctx.XLSX;
function send(type,o={}){
 out=[];ctx.incoming={type,id:1,...o};vm.runInContext('self.onmessage({data:incoming})',ctx);
 const t=out.at(-1);assert.ok(t,'missing worker message');return t;
}
function sendBytes(type,buf){out=[];ctx.raw=buf.length<120000?Array.from(buf):buf;
 vm.runInContext("self.onmessage({data:{type: '"+type+"',id:1,buffer:Uint8Array.from(raw).buffer}})",ctx);
 const t=out.at(-1);assert.ok(t,'missing worker message');return t;}
function bytes(str){return Buffer.from(str);}
const base={group:'agent',dateCol:'date',filters:{},temporal:false};
function report(q={}){const result=send('report',{query:{...base,...q}});assert.equal(result.type,'report',JSON.stringify(result));return result.result;}
const hdr=['Lead ID','Process','Date','responsetype','Ecode','Agent Name','TL Code','TL Name','Manager Name','Subprocess','feedbacktype','Call Date','response_timestamp'];
const list=[
 ['TEST-001','Ticket','02-02-2032',' Good ','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Refund','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Ticket','2032-02-02','GOOD','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Refund','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Ticket','2032-02-02','GOOD','DEMO-A01','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Refund','SMS','01/02/2032','2032-02-01T21:00:00Z'],
 ['TEST-001','Ticket','03/02/2032','bad','DEMO-A01','Demo Agent 01','DEMO-T02','Demo Team B','Demo Manager 01','Refund','SMS','02/02/2032','2032-02-02T21:00:00Z'],
 ['TEST-002','Ticket','03/02/2032','good','DEMO-A02','Demo Agent 01','DEMO-T01','Demo Team A','Demo Manager 01','Correction','Email','02/02/2032','2032-02-02T21:00:00Z'],
 ['TEST-003','Calls','2032-03-02','bad','DEMO-A03','Demo Agent 02','DEMO-T02','Demo Team B','Demo Manager 02','Refund','SMS','','2032-03-02T09:00:00Z'],
 ['TEST-004','Ticket','2032-02-15','neutral','DEMO-A04','Demo Agent 03','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-005','Ticket','2032-02-16','','','','','','','','','',''],
 ['TEST-006','Ticket','31/02/2032','bad','DEMO-A04','Demo Agent 03','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-007','Ticket',48251.5,'good','DEMO-A05','Demo Agent 04','DEMO-T01','Demo Team A','Demo Manager 01','','','',''],
 ['TEST-008','Calls','2032-03-05','good','DEMO-A06','Demo Agent <script>TEST</script>','DEMO-T02','Demo Team B','Demo Manager 01','','','',''],
 ['TEST-009','Calls','2032-03-20','good','DEMO-A07','Demo Agent 07','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
 ['TEST-010','Calls','2032-03-21','bad','DEMO-A07','Demo Agent 07','DEMO-T02','Demo Team B','Demo Manager 02','','','',''],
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
t('month, multiple months, historical cutoff and combined dimensions',()=>{const r=report({group:'month',temporal:true,months:['2032-02','2032-03'],filters:{process:['name:ticket']}});assert.equal(r.rows.length,1);assert.equal(r.grand.g,5);assert.equal(r.grand.b,1);assert.equal(report({group:'manager',temporal:true,from:'2032-02-01',to:'2032-02-02',filters:{process:['name:ticket'],feedback:['name:sms'],sub:['name:refund']}}).grand.n,3);});
t('N/A for unknown-only and no results without silently falling back',()=>{const r=report({temporal:true,from:'2032-02-15',to:'2032-02-16'});assert.equal(r.grand.p,null);assert.equal(r.grand.u,1);assert.equal(r.grand.x,1);assert.equal(report({temporal:true,from:'2030-01-01',to:'2030-01-01'}).matched,0);});
t('reporting date override and readable malicious-looking text',()=>{const r=report({dateCol:'call',temporal:true,from:'2032-02-01',to:'2032-02-01'});assert.equal(r.grand.n,3);assert.ok(report().rows.some(o=>o.label.includes('<script>')));});
t('Excel export numeric counts and percentages in a two-report workbook',()=>{const r=report();const e=send('xlsx',{reports:[{...r,title:'Test',range:'All',groupLabel:'Agent Name'},{...r,title:'Second',range:'All',groupLabel:'Agent Name'}]});assert.equal(e.type,'xlsx');ctx.xlsOut=e.buffer;const b=vm.runInContext('XLSX.read(new Uint8Array(xlsOut),{type:"array",cellNF:true})',ctx);assert.equal(b.SheetNames.length,2);const s=b.Sheets[b.SheetNames[0]],i=r.rows.length+4;assert.equal(s['D'+i].v,11);assert.equal(s['E'+i].v,7/11);assert.equal(s['E'+i].z,'0.00%');});
t('switch worksheet, only bad, legacy XLS and CSV support',()=>{assert.equal(send('sheet',{name:'Bad Only'}).type,'loaded');assert.equal(report().grand.p,0);const b=XLSX.write(book,{type:'buffer',bookType:'biff8'});assert.equal(sendBytes('open',b).type,'loaded');assert.equal(report().grand.n,11);const z=sendBytes('open',bytes('Date,responsetype\n2032-02-02,good'));assert.equal(z.type,'loaded');assert.equal(report().grand.p,1);});
t('missing and corrupted inputs rejected without false reports',()=>{assert.equal(sendBytes('open',bytes('x,y\n1,2')).type,'sheetError');assert.notEqual(sendBytes('open',Buffer.from([80,75,3,4,1,0,1])).type,'loaded');});
t('day-first CSV and spreadsheet date text filter by the same calendar days',()=>{
 const lines=[['Date','responsetype'],['01/12/2026','Good'],['02-12-2026','Good'],['03.12.2026','Bad'],['04-Dec-26','Good'],['5 Dec 2026','Good'],['2026-12-10T20:00:00Z','Bad'],['31.11.2026','Good']];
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
 const loaded=sendBytes('open',bytes('Date,response_timestamp,responsetype\n,01/12/2026 14:35:00,Good\nN/A,02/12/2026 10:00:00,Bad'));
 assert.equal(loaded.type,'loaded');assert.equal(loaded.meta.dateDefault,'stamp');
 assert.equal(report({dateCol:loaded.meta.dateDefault,temporal:true,days:['2026-12-01']}).grand.g,1);
});
if(process.argv.includes('--fixtures')){
 const p=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'csat-test-'));fs.writeFileSync(p+'/feedback.xlsx',xbuf);
 fs.writeFileSync(p+'/mixed.csv',[hdr.join(','),...list.filter(x=>x.length).map(x=>x.join(','))].join('\n'));
 console.log('Fictional fixtures: '+p);
}
function synthetic(n){const heads='Date,responsetype,Agent Name,Ecode,TL Name,TL Code,Manager Name,Process,Subprocess,feedbacktype,Lead ID\n';const a=new Array(n);
 for(let i=0;i<n;i++)a[i]='2032-02-'+String(i%28+1).padStart(2,'0')+','+(i%10===0?'Bad':'Good')+',Demo Agent '+(i%1000)+',DEMO-A'+(i%1000)+',Demo Team '+(i%30)+',DEMO-T'+(i%30)+',Demo Manager '+(i%10)+','+(i%2?'Ticket':'Calls')+',Processing,SMS,TEST-'+(i%1250);
 return Buffer.from(heads+a.join('\n'));}
if(process.argv.includes('--bench')){
 for(const n of [10000,50000,100000,500000]){
  const b=synthetic(n);let a=performance.now();const f=sendBytes('open',b);const parse=(performance.now()-a).toFixed(0);
  assert.equal(f.type,'loaded');assert.equal(f.meta.count,n);
  a=performance.now();const r=report({group:'tl',filters:{process:['name:ticket']},temporal:true,from:'2032-02-01',to:'2032-02-28'});const aggregate=(performance.now()-a).toFixed(0);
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

