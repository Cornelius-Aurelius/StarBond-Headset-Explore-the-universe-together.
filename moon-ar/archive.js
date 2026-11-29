// SBAR2: magic, manifest length (big endian), raw manifest SHA-256,
// UTF-8 JSON manifest, then original attachments in manifest order.
const StarArchive = (() => {
  const magic = 'SBAR2\n', block = 1024 * 1024, maxManifest = 16 * block;
  const encoder = new TextEncoder();
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
  const sha = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const fail = message => { throw Error(message); };
  function stable(value) {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]));
    return value;
  }
  async function describe(record, blobs) {
    const media = [];
    for (const {name,type,blob} of record.media) {
      const hashes = [];
      for (let p=0;p<blob.size;p+=block) hashes.push(hex(await sha(await blob.slice(p,p+block).arrayBuffer())));
      media.push({name,type,size:blob.size,hashes});
      blobs?.push(blob);
    }
    return {...record,media};
  }
  async function pack(records, progress) {
    const blobs = [], entries = [];
    for (const record of records) {
      progress('Preparing observation '+(entries.length+1)+' of '+records.length);
      entries.push(await describe(record,blobs));
    }
    const manifest = encoder.encode(JSON.stringify({format:'starbond.archive',version:2,records:entries}));
    if (manifest.length>maxManifest) fail('Manifest exceeds the 16 MiB metadata limit.');
    const length = new DataView(new ArrayBuffer(4)); length.setUint32(0,manifest.length);
    return new Blob([magic,length,await sha(manifest),manifest,...blobs],{type:'application/octet-stream'});
  }
  async function unpack(file,valid,progress) {
    if (await file.slice(0,6).text()!==magic) fail('Unsupported archive signature.');
    const header = new Uint8Array(await file.slice(6,42).arrayBuffer());
    if (header.length!==36) fail('Archive header is incomplete.');
    const n = new DataView(header.buffer).getUint32(0);
    if(n>maxManifest || 42+n>file.size) fail('Manifest is missing or exceeds the metadata limit.');
    const bytes=await file.slice(42,42+n).arrayBuffer();
    if(hex(await sha(bytes))!==hex(header.slice(4))) fail('Manifest checksum failed.');
    const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(manifest.format!=='starbond.archive'||manifest.version!==2||!Array.isArray(manifest.records)) fail('Unknown manifest version.');
    const records=[], ids=new Set(); let offset=42+n;
    for(const entry of manifest.records){
      progress('Checking observation '+(records.length+1)+' of '+manifest.records.length);
      if(!Array.isArray(entry.media)||entry.media.length>30||ids.has(entry.id)) fail('Invalid or repeated observation ID or media list.');
      ids.add(entry.id);
      const media=[];
      for(const part of entry.media){
        if(!Number.isSafeInteger(part.size)||part.size<0||part.size>file.size-offset||!Array.isArray(part.hashes)||part.hashes.length!==Math.ceil(part.size/block)) fail('Missing or invalid attachment.');
        const blob=file.slice(offset,offset+part.size,part.type); offset+=part.size;
        for(let i=0;i<part.hashes.length;i++){
          if(hex(await sha(await blob.slice(i*block,(i+1)*block).arrayBuffer()))!==part.hashes[i]) fail('Attachment checksum failed for '+part.name);
        }
        media.push({name:part.name,type:part.type,blob});
      }
      const record={...entry,media}; if(!valid(record)) fail('Invalid observation metadata.');
      records.push(record);
    }
    if(offset!==file.size) fail('Unexpected trailing archive data.');
    return records;
  }
  async function merge(records,store,progress){
    const incoming=[],seen=new Set();let bytes=0;
    for(const r of records){
      if(seen.has(r.id)) fail('Repeated observation ID '+r.id);
      seen.add(r.id);
      const existing=await store.get(r.id);
      if(existing){
        if(JSON.stringify(stable(await describe(existing)))!==JSON.stringify(stable(await describe(r)))) fail('Conflicting observation '+r.id+'. Existing records retained.');
      }else{
        incoming.push(r);
        bytes+=encoder.encode(JSON.stringify({...r,media:[]})).length+r.media.reduce((n,m)=>n+m.blob.size,0);
      }
    }
    const estimate=await store.capacity();
    if(estimate && bytes>estimate.quota-estimate.usage) fail('Insufficient storage. Free space and retry the same file.');
    progress('Saving '+incoming.length+' observations together…');
    await store.add(incoming);
    return incoming.length;
  }
  return {pack,unpack,merge,magic};
})();
if(typeof module==='object') module.exports=StarArchive;
