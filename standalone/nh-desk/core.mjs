// Night Heron local desk — transport is a real serial port, not a shell emulator.
export const MODES = ["HIZ","1WIRE","UART","HDUART","I2C","SPI","2WIRE","3WIRE","DIO","LED","INFRARED","USB","BLUETOOTH","WIFI","JTAG","I2S","CAN","ETHERNET","SUBGHZ","RFID","RF24","FM","CELL","LORA","EXPANDER","WEXP"];
export const modeInfo = n => ({1:"Home console",12:"USB serial/JTAG",13:"BLE: init, status, scan, stop",14:"Wi-Fi: setup on panel, scan, nets, status, diag, stop",26:"Station and system status"})[n] || "Pending in inspected P4 source; ask the board for help.";
export function commandBytes(line,eol="LF") {
  if(typeof line!=="string" || !line.trim() || !/^[\x20-\x7e]+$/.test(line)) throw Error("Use a single nonempty printable ASCII command.");
  // Conservative common limit; don't truncate or split commands.
  if(line.length>240) throw Error("Command exceeds the desk's 240-byte limit.");
  if(/^(?:c|connect|conncect)\s+\S/i.test(line.trim()) || /^HP\s+SET\s/i.test(line.trim())) throw Error("Configure credentials on the device; do not send them through this desk.");
  const suffix={LF:"\n",CR:"\r",CRLF:"\r\n"}[eol];
  if(!suffix) throw Error("Invalid line ending.");
  return new TextEncoder().encode(line+suffix);
}

// Bounded text terminal: preserve the partial prompt, CR/LF and backspace;
// strip unsupported control strings. Only textContent is used by the view.
export class Scrollback {
  constructor(maxLines=800,maxLine=2048) { this.maxLines=maxLines; this.maxLine=maxLine; this.clear(); }
  clear(){this.lines=[];this.chars=[];this.cursor=0;this.escape="";this.csi="";this.discard=false;this.dropped=0;}
  appendLine(text){this.lines.push(String(text).slice(0,this.maxLine+16));if(this.lines.length>this.maxLines){this.lines.shift();this.dropped++;}}
  flush(){if(!this.discard)this.onLine?.(this.chars.join(""));this.appendLine(this.chars.join("")+(this.discard?" [line limit]":""));this.chars=[];this.cursor=0;this.discard=false;}
  feed(text){
    for(const c of text){
      if(this.escape==="osc" || this.escape==="string"){
        if(c==="\x07" && this.escape==="osc") this.escape="";
        else if(c==="\x1b") this.escape="stringEsc";
        continue;
      }
      if(this.escape==="stringEsc"){this.escape=c==="\\"?"":"string";continue;}
      if(this.escape==="esc"){
        this.escape=c==="["?"csi":c==="]"?"osc":["P","X","^","_"].includes(c)?"string":"";
        this.csi="";continue;
      }
      if(this.escape==="csi"){
        if(/[\x40-\x7e]/.test(c)){
          const arg=this.csi;
          this.escape="";this.csi="";
          if(c==="J"&&arg==="2"){this.clear();}
          else if(c==="K"){this.chars=this.chars.slice(0,this.cursor);}
          continue;
        }
        if(this.csi.length<32) this.csi+=c;else this.csi="invalid";continue;
      }
      if(c==="\x1b"){this.escape="esc";continue;}
      if(c==="\n"){this.flush();continue;}
      if(c==="\r"){this.cursor=0;continue;}
      if(c==="\b"){this.cursor=Math.max(0,this.cursor-1);continue;}
      if(c==="\t"){this.feed("    ");continue;}
      if(c<" "||c==="\x7f"||c==="\u009b") continue;
      if(this.cursor>=this.maxLine){this.discard=true;continue;}
      // Store by Unicode code point, not mismatched UTF-16 index.
      this.chars[this.cursor]=c;this.cursor++;
    }
  }
  text(){return this.lines.concat(this.chars.join("")+(this.discard?" [line limit]":"")).join("\n");}
}

export class SerialSession {
  constructor({onBytes=()=>{},onChange=()=>{},onText=()=>{},writeTimeout=3000}={}){
    this.onBytes=onBytes;this.onChange=onChange;this.onText=onText;this.writeTimeout=writeTimeout;
    this.state="offline";this.port=null;this.reader=null;this.writer=null;this.readTask=null;this.writeTask=null;this.cleanup=null;this.rx=0;this.tx=0;this.lastRx=null;this.fault="";
  }
  changed(){this.onChange(this);}
  async connect(port,baud){
    if(this.state!=="offline"||this.port) throw Error("Close the previous session first.");
    if(![9600,19200,38400,57600,115200,230400,460800,921600].includes(baud)) throw Error("Unsupported baud selection.");
    this.state="opening";this.fault="";this.changed();
    try{await port.open({baudRate:baud,dataBits:8,stopBits:1,parity:"none",flowControl:"none"});}
    catch(e){this.state="offline";this.fault=String(e.message||e);this.changed();throw e;}
    this.port=port;this.rx=0;this.tx=0;this.lastRx=null;this.state="online";this.changed();
    this.readTask=this.readLoop(port);
  }
  async readLoop(port){
    const decoder=new TextDecoder();
    try{
      this.reader=port.readable.getReader();
      while(this.state==="online"){
        const {value,done}=await this.reader.read();
        if(done){if(this.state==="online")this.markFault("Serial read ended.");break;}
        if(value?.length && this.state==="online"){this.rx+=value.length;this.lastRx=Date.now();this.onBytes(value);this.onText(decoder.decode(value,{stream:true}));this.changed();}
      }
    }catch(e){if(this.state==="online")this.markFault("Read fault: "+String(e.message||e));}
    finally{
      try{this.reader?.releaseLock();}catch{}
      this.reader=null;
      if(this.state==="online")this.markFault("Read stopped.");
      if(this.state==="fault") void this.disconnect();
    }
  }
  markFault(message){this.fault=message;this.state="fault";this.changed();}
  async send(line,eol){
    const data=commandBytes(line,eol);
    if(this.state!=="online"||!this.port?.writable)throw Error("Select a live serial port first.");
    if(this.writeTask)throw Error("Previous write still pending.");
    // Capture writer before async work so there cannot be overlapping sends.
    this.writer=this.port.writable.getWriter();
    const writer=this.writer;
    let timer;
    const write=Promise.resolve().then(()=>writer.write(data));
    this.writeTask=write;
    this.changed();
    try{
      await Promise.race([write,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Write deadline exceeded")),this.writeTimeout);})]);
      if(this.state!=="online")throw Error("Disconnected during write");
      this.tx+=data.length;
    }catch(e){
      this.markFault("Delivery uncertain: "+String(e.message||e)+". No automatic retry.");
      void this.disconnect();
      throw Error(this.fault);
    }finally{
      clearTimeout(timer);
      // Do not release a lock while a pending write could still be in flight.
      if(this.state==="online"){writer.releaseLock();this.writer=null;this.writeTask=null;this.changed();}
    }
  }
  async disconnect(){
    if(this.cleanup)return this.cleanup;
    if(!this.port){return;}
    this.state="closing";this.changed();
    this.cleanup=Promise.resolve().then(async()=>{
      const reader=this.reader,writer=this.writer,port=this.port;
      if(writer){
        this.fault ||= "Disconnected during write. Delivery uncertain; no retry.";
        try{await writer.abort("Session closed");}catch{}
        try{await this.writeTask;}catch{}
        try{writer.releaseLock();}catch{}
        this.writer=null;this.writeTask=null;
      }
      try{await reader?.cancel();}catch{}
      try{await this.readTask;}catch{}
      try{await port.close();}
      catch(e){this.fault ||= "Close failed: "+String(e.message||e);this.state="close-failed";this.changed();return;}
      this.port=null;this.readTask=null;this.state="offline";this.changed();
    }).finally(()=>{this.cleanup=null;});
    return this.cleanup;
  }
}

export const CHOKEPOINTS = [["Strait of Hormuz",["hormuz"],.22],["Bab el-Mandeb",["bab","mandeb"],.18],["Suez Canal",["suez"],.18],["Malacca Strait",["malacca"],.18],["Panama Canal",["panama"],.12],["Cape of Good Hope",["good hope"],.12]];
// Original weights retained. Require complete non-overlapping windows and a
// positive baseline; missing/duplicate rows never become a neutral signal.
export function flowModel(data){
  if(!Array.isArray(data?.rows)||data.rows.length>500||!/^\d{4}-\d{2}-\d{2}$/.test(data.as_of||""))throw Error("Expected dated PortWatch flow snapshot.");
  if(!Number.isFinite(Date.parse(data.as_of+"T00:00:00Z"))||new Date(data.as_of+"T00:00:00Z").toISOString().slice(0,10)!==data.as_of)throw Error("Invalid date.");
  const entries=CHOKEPOINTS.map(([label,tokens,weight])=>{
    const matches=data.rows.filter(r=>r&&tokens.every(t=>String(r.name||"").toLowerCase().includes(t)));
    const r=matches.length===1?matches[0]:null;
    const valid=r&&r.days7===7&&r.days28===28&&Number.isFinite(r.avg7)&&r.avg7>=0&&Number.isFinite(r.avg28)&&r.avg28>0;
    return {label,weight,delta:valid?100*(r.avg7-r.avg28)/r.avg28:null,reason:valid?"complete":matches.length>1?"ambiguous source":"missing/incomplete window"};
  });
  const used=entries.filter(r=>Number.isFinite(r.delta));const coverage=used.reduce((a,r)=>a+r.weight,0);
  const score=used.length?Math.max(-100,Math.min(100,Math.round(used.reduce((a,r)=>a-r.weight*r.delta,0)*10*coverage))):null;
  return {asOf:data.as_of,entries,coverage:Math.round(coverage*100),score,label:score===null?"Unavailable":coverage<.999?"Partial heuristic":score>=15?"Supply tightening":score<=-15?"Supply loosening":"Near neutral"};
}
export function fundamentalsModel(data){
  if(!/^[A-Z0-9.^=\-]{1,16}$/.test(data?.symbol||"")||data.symbol!==data.resolved||!Array.isArray(data.groups)||data.groups.length>10||!Number.isFinite(Date.parse(data.updated_at)))throw Error("Expected dated company metrics snapshot with exact ticker identity.");
  const groups=data.groups.filter(g=>typeof g?.title==="string"&&Array.isArray(g.metrics)).map(g=>({title:g.title.slice(0,80),metrics:g.metrics.slice(0,50).filter(m=>typeof m?.label==="string"&&Number.isFinite(m.value)).map(m=>({label:m.label.slice(0,80),value:m.value,format:String(m.format||"").slice(0,20)}))})).filter(g=>g.metrics.length);
  if(!groups.length)throw Error("No numeric metrics in snapshot.");
  return {symbol:data.symbol,updatedAt:data.updated_at,groups};
}

// Observations belong to one USB session. Only inbound P4 output updates them.
export class BoardReport {
  constructor(){this.reset();}
  reset(){this.active=null;this.details=new Map();}
  observe(line,complete=true){
    if(/^Mode number >/.test(line)){this.active=null;return;}
    const prompt=/^([A-Z0-9]+)> /.exec(line);
    if(prompt&&MODES.includes(prompt[1]))this.active=prompt[1];
    if(!complete)return;
    const row=/^(\* |  )(\d+)\. ([A-Z0-9]+)  (.+)$/.exec(line);
    if(row&&MODES[Number(row[2])-1]===row[3]){
      if(row[1]==="* ")this.active=row[3];
      this.details.set(row[3],row[4]);
    }
    const sel=/^([A-Z0-9]+) selected \| (.+)$/.exec(line);
    if(sel&&MODES.includes(sel[1])){
      this.active=sel[1];this.details.set(sel[1],sel[2]);
    }
  }
  capability(name){
    const info=this.details.get(name);
    if(!info)return "Unknown · stage MODES for board details";
    return info==="Pending"?"Pending on board":"Board lists · "+info;
  }
}
export function foldDiagnostics(text){
  const out=[];
  let group=[],pending=[],last="",count=0;
  function flush(){
    if(count>1)out.push(...group,"[×"+count+" total · "+(count-1)+" hidden]");
    else for(let i=0;i<count;i++)out.push(...group);
    out.push(...pending);
    pending=[];group=[];last="";count=0;
  }
  const lines=text.split("\n");
  const ack=/^(?:BLUETOOTH> )?E \(\d+\) NimBLE: HCI wait for ack returned \d+$/;
  for(let i=0;i<lines.length;i++){
    const line=lines[i];
    if(!line&&count){pending.push(line);continue;}
    const reset=/^\[BLE\] RESET \d+$/.test(line);
    if(!reset&&!ack.test(line)){flush();out.push(line);continue;}
    const next=[line];
    if(reset&&ack.test(lines[i+1]||""))next.push(lines[++i]);
    const key=next.join("\n").replace(/E \(\d+\) NimBLE:/,"E NimBLE:");
    if(last!==key){flush();group=next;last=key;}

    count++;pending=[];
  }
  flush();
  return out.join("\n");
}
