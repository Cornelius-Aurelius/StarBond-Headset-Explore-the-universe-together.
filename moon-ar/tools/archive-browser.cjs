const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const {mkdtemp,stat,rm,truncate,copyFile,open} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');

function wave(index) {
  const file=Buffer.alloc(12000044);
  file.write('RIFF');file.writeUInt32LE(file.length-8,4);file.write('WAVEfmt ',8);
  file.writeUInt32LE(16,16);file.writeUInt16LE(1,20);file.writeUInt16LE(1,22);
  file.writeUInt32LE(48000,24);file.writeUInt32LE(96000,28);file.writeUInt16LE(2,32);
  file.writeUInt16LE(16,34);file.write('data',36);file.writeUInt32LE(file.length-44,40);
  file.writeInt16LE(index,44);return file;
}
async function inventory(page){
  return page.evaluate(async()=>{
    const result=[];
    for(const id of await dbRequest(savedStore().getAllKeys())){
      const r=await getRecord(id), media=[];
      for(const m of r.media){
        const hash=await crypto.subtle.digest('SHA-256',await m.blob.arrayBuffer());
        media.push({name:m.name,type:m.type,checksum:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')});
      }
      result.push({...r,media});
    }
    return result;
  });
}
(async()=>{
 const dir=await mkdtemp(join(tmpdir(),'starbond-test-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 async function profile(){
   const p=await browser.newPage({viewport:{width:390,height:844}});
   await p.goto('http://127.0.0.1:8765');await p.waitForFunction(()=>typeof database!=='undefined' && !!database);return p;
 }
 async function family(p){await p.click('#skyMenu summary');await p.click('#timeline');}
 async function load(p,path,message){
   await p.setInputFiles('#archiveFile',path);await p.locator('#archiveNote').filter({hasText:message}).waitFor({timeout:120000});
 }
 try{
   const p=await profile();
   await p.locator('#skyView aside details').evaluate(el=>el.open=true);
   await p.fill('#lat','51.5');await p.fill('#lon','-0.1');
   for(let i=0;i<9;i++){
     if(i===0) await p.click('#record');
     else {await family(p);await p.getByRole('button',{name:'Add my observation'}).first().click();}
     await p.fill('[name=observer]','Generation '+i);await p.fill('[name=memory]','Vega family memory '+i);
     await p.setInputFiles('[name=media]',{name:'recording.wav',mimeType:'audio/wav',buffer:wave(i)});
     await p.getByRole('button',{name:'Save observation'}).click();
     await p.locator('#capture').waitFor({state:'hidden'});
   }
   await family(p);const expected=await inventory(p);
   assert.equal(expected.length,9);assert.equal(expected.filter(r=>r.parentObservationId).length,8);
   const file=join(dir,'family.sbar');const waiting=p.waitForEvent('download',{timeout:120000});
   await p.click('#export');await (await waiting).saveAs(file);
   const {size}=await stat(file);assert.ok(size>100*1024*1024);
   const extracted=join(dir,'media');const manifest=JSON.parse(execFileSync('python3',['tools/read_archive.py',file,'--media-dir',extracted]));
   const fs=require('node:fs');
   manifest.records.forEach((r,i)=>assert.equal(createHash('sha256').update(fs.readFileSync(join(extracted,(i+1)+'-1.media'))).digest('hex'),expected.find(e=>e.id===r.id).media[0].checksum));
   const q=await profile();await family(q);
   const bad=join(dir,'bad.sbar');await copyFile(file,bad);await truncate(bad,size-1);
   await load(q,bad,/Missing or invalid/);assert.deepEqual(await inventory(q),[]);
   await copyFile(file,bad);const f=await open(bad,'r+');await f.write(Buffer.from([123]),0,1,size-1);await f.close();
   await load(q,bad,/checksum failed/);assert.deepEqual(await inventory(q),[]);
   await q.evaluate(()=>Object.defineProperty(navigator.storage,'estimate',{configurable:true,value:async()=>({quota:10,usage:10})}));
   await load(q,file,/Insufficient storage/);assert.deepEqual(await inventory(q),[]);
   await q.evaluate(()=>{
     delete navigator.storage.estimate;
     const add=IDBObjectStore.prototype.add;let count=0;
     IDBObjectStore.prototype.add=function(...args){
       const request=add.apply(this,args);if(++count===3){this.transaction.abort();IDBObjectStore.prototype.add=add;}return request;
     };
   });
   await load(q,file,/abort|inactive|finished/i);assert.deepEqual(await inventory(q),[]);
   await load(q,file,'Restored 9 records');assert.deepEqual(await inventory(q),expected);
   await load(q,file,'Restored 0 records');assert.deepEqual(await inventory(q),expected);
   const legacy={...expected[0],id:'deadbeef-0000-4000-8000-000000000001',media:[{name:'old.wav',type:'audio/wav',base64:'AQID'}]};
   const old=(record)=>{const payload=JSON.stringify({format:'starbond.archive',version:1,records:[record]});return {name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({payload,checksum:{algorithm:'SHA-256',hex:createHash('sha256').update(payload).digest('hex')}}))};};
   await load(q,old(legacy),'Restored 1 records');
   await load(q,old({...legacy,memory:'Conflicting story'}),/Conflicting observation/);
   assert.equal((await inventory(q)).find(r=>r.id===legacy.id).memory,legacy.memory);
   console.log('PASS archive bytes',size,'9 observations, 8 links, 9 individual WAV checksums. Verified Python extraction, clean restore, retry, truncation, corruption, aborted write, simulated quota and legacy conflict.');
 }finally{await browser.close();await rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
