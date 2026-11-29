'use strict';
const Planning = (() => {
  function localParts(date,zone) {
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
    return Object.fromEntries(parts.map(p=>[p.type,p.value]));
  }
  function night(day,zone) {
    function noon(offset){
      const target=Date.parse(day+'T12:00:00Z')+offset*86400000;
      let t=target;
      for(let i=0;i<4;i++){
        const p=localParts(new Date(t),zone);
        const difference=target-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
        if(!difference)return new Date(t);
        t+=difference;
      }
      throw Error('Local date unavailable in this time zone.');
    }
    return [noon(0),noon(1)];
  }
  const normal=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').replace(/^(ngc|ic|hip|m)0+(?=[1-9])/,'$1');
  function near(a,b){
    if(a.length<4||Math.abs(a.length-b.length)>1)return false;
    let i=0,j=0,m=0;
    while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++m>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}
    return m+a.length-i+b.length-j<=1;
  }
  function search(items,query){
    const q=normal(query);if(!q)return [];
    return items.map(item=>{
      const names=[item.name,item.id,item.alias].filter(Boolean).map(normal);
      const score=Math.min(...names.map(n=>n===q?0:n.startsWith(q)?1:n.includes(q)?2:near(q,n)?3:9));
      return {item,score};
    }).filter(r=>r.score<9).sort((a,b)=>a.score-b.score || (a.item.mag??99)-(b.item.mag??99)).map(r=>r.item);
  }
  return {localParts,night,search};
})();
if(typeof module!=='undefined')module.exports=Planning;
