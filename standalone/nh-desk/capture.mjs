// No write path. All offsets count bytes, including data evicted from the ring.
export const LIMIT = 65536;
export const PAGE = 256;
export class Capture {
  constructor(capacity=LIMIT) {
    this.bytes=new Uint8Array(capacity);
    this.total=0;
  }
  push(data) {
    const n=this.bytes.length;
    const tail=data.subarray(Math.max(0,data.length-n));
    this.total+=data.length;
    const start=(this.total-tail.length)%n;
    const split=Math.min(n-start,tail.length);
    this.bytes.set(tail.subarray(0,split),start);
    this.bytes.set(tail.subarray(split));
  }
  snapshot() {
    const n=Math.min(this.total,this.bytes.length);
    const base=this.total-n, start=base%this.bytes.length;
    const bytes=new Uint8Array(n);
    const first=this.bytes.subarray(start,start+n);
    bytes.set(first);
    bytes.set(this.bytes.subarray(0,n-first.length),first.length);
    return {bytes,base};
  }
}
export function needle(value,hex) {
  if(!value)return new Uint8Array();
  if(!hex)return new TextEncoder().encode(value);
  if(!/^(?:[a-f0-9]{2}\s*)+$/i.test(value.trim()))throw Error("Use byte pairs such as 0D 0A");
  return Uint8Array.from(value.match(/[a-f0-9]{2}/gi),x=>parseInt(x,16));
}
export function matches(bytes,key) {
  if(!key.length)return [];
  const hits=[];
  outer:for(let i=0;i<=bytes.length-key.length;i++){
    if(bytes[i]!==key[0])continue;
    for(let k=1;k<key.length;k++)if(bytes[i+k]!==key[k])continue outer;
    hits.push(i);
  }
  return hits;
}
export const addr=n=>n.toString(16).toUpperCase().padStart(8,"0");
const hex=Array.from({length:256},(_,i)=>addr(i).slice(-2));

export function setupCapture($) {
  let live=new Capture(), fixed=null, view=live.snapshot(), page=0;
  let hits=[],hit=0,width=0,timer=0,epoch=0;
  function render(){
    const {base,bytes}=view;
    const last=Math.max(0,Math.ceil(bytes.length/PAGE)-1);
    const start=page*PAGE;
    $("source").textContent=fixed?.label||"LIVE RX";
    $("retained").textContent=bytes.length.toLocaleString()+" B retained";
    $("offset").textContent=base.toLocaleString()+" B evicted";
    $("pageCount").textContent=(page+1)+" / "+(last+1);
    $("freeze").textContent=fixed?"Return to live":"Freeze";
    $("freeze").disabled=!fixed&&!live.total;
    $("binary").disabled=!fixed||!bytes.length;
    $("prevPage").disabled=!fixed||!page;
    $("nextPage").disabled=!fixed||page>=last;
    $("prevHit").disabled=$("nextHit").disabled=!hits.length;
    $("pattern").disabled=$("encoding").disabled=!fixed;
    const pos=hits[hit]??-1;
    const rows=document.createDocumentFragment();
    for(let i=start;i<Math.min(bytes.length,start+PAGE);i+=16){
      const line=document.createElement("div");
      const address=document.createElement("span");
      address.textContent=addr(base+i)+"   ";line.append(address);
      let ascii="";
      for(let j=i;j<i+16;j++){
        if(j===i+8)line.append(" ");
        const b=bytes[j];
        const cell=document.createElement(pos>=0&&j>=pos&&j<pos+width?"mark":"span");
        cell.textContent=b===undefined?"  ":hex[b];line.append(cell," ");
        if(b!==undefined)ascii+=b>=32&&b<127?String.fromCharCode(b):"·";
      }
      const text=document.createElement("b");text.textContent="  "+ascii;
      line.append(text);rows.append(line);
    }
    if(!bytes.length)rows.append("Waiting for USB input or a local file…");
    $("dump").replaceChildren(rows);
  }
  function refresh(){
    if(!fixed){view=live.snapshot();page=Math.max(0,Math.ceil(view.bytes.length/PAGE)-1);}
    render();
  }
  function select(snapshot){
    epoch++;
    fixed=snapshot;page=0;hits=[];width=hit=0;
    $("pattern").value="";
    $("found").textContent=fixed?"Search the entire capture":"Freeze to search or export";
    if(fixed)view=fixed;
    refresh();
  }
  function find(delta){
    try{
      if(!delta){
        const key=needle($("pattern").value,$("encoding").value==="hex");
        width=key.length;hits=matches(view.bytes,key);hit=0;
      }else if(hits.length)hit=(hit+delta+hits.length)%hits.length;
      if(hits.length)page=Math.floor(hits[hit]/PAGE);
      $("found").textContent=hits.length?(hit+1)+" / "+hits.length+" · 0x"+addr(view.base+hits[hit]):width?"No matches":"Search the entire capture";
    }catch(e){hits=[];$("found").textContent=e.message;}
    render();
  }
  $("pattern").oninput=$("encoding").onchange=()=>find(0);
  $("pattern").onkeydown=e=>{if(e.key==="Enter")find(e.shiftKey?-1:1);};
  $("prevHit").onclick=()=>find(-1);
  $("nextHit").onclick=()=>find(1);
  $("prevPage").onclick=()=>{page--;render();};
  $("nextPage").onclick=()=>{page++;render();};
  $("freeze").onclick=()=>select(fixed?null:{...live.snapshot(),label:"FROZEN RX"});
  $("loadBin").onchange=async e=>{
    const file=e.target.files[0];e.target.value="";
    if(!file)return;
    const current=++epoch;
    try{
      if(!file.size||file.size>LIMIT)throw Error("Choose a file of 1–65,536 bytes");
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(current===epoch)select({base:0,bytes,label:"LOCAL FILE"});
    }catch(err){if(current===epoch)$("found").textContent=err.message;}
  };
  $("binary").onclick=()=>{
    if(!fixed||!confirm("Save raw bytes locally? Captures may contain sensitive board output."))return;
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([view.bytes],{type:"application/octet-stream"}));
    a.download="NH-"+(fixed.label==="LOCAL FILE"?"file":"rx")+"-"+Date.now()+".bin";
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  function clear(){live=new Capture();select(null);}
  $("discard").onclick=clear;
  clear();
  return {clear,refresh,receive(bytes){
    live.push(bytes);
    if(!fixed&&!$("capture").hidden&&!timer)timer=setTimeout(()=>{timer=0;if(!fixed)refresh();},150);
  }};
}
