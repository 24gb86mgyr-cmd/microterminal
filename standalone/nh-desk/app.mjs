import {setupCapture} from "./capture.mjs";
import {BoardReport,foldDiagnostics,MODES,modeInfo,commandBytes,Scrollback,SerialSession,flowModel,fundamentalsModel} from "./core.mjs";
const $=id=>document.getElementById(id);
const screen=$("screen");const scroll=new Scrollback();
let frame=0,picking=false,selectedMode=1,history=[],cursor=0,events=[],lastState="",lastFault="",closingTimer=0;
const board=new BoardReport();
let received="",held=null;
const capture=setupCapture($);
function resetView(){
  received="";held=null;scroll.clear();$("filter").value="";
  $("pause").textContent="Pause view";$("pause").setAttribute("aria-pressed","false");redraw();
}
$("pause").onclick=()=>{
  held=held===null?scroll.text():null;
  $("pause").textContent=held===null?"Pause view":"Resume view";
  $("pause").setAttribute("aria-pressed",String(held!==null));redraw();
};
$("filter").oninput=redraw;
function report(){
  const p4=$("target").value==="p4";
  $("reported").textContent=p4?"Last board mode · "+(board.active||"unknown"):"Mode reporting off";
  $("capability").textContent=board.capability(MODES[selectedMode-1]);
}
scroll.onLine=line=>{if($("target").value==="p4")board.observe(line);};
$("fold").onchange=redraw;
const supported=typeof navigator.serial?.requestPort==="function";
function note(text,fault=false){$("notice").textContent=text;$("notice").classList.toggle("fault",fault);}
function event(text){events.push(new Date().toISOString().slice(11,19)+"  "+text);if(events.length>80)events.shift();$("events").textContent=events.join("\n");}
function redraw(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const prev=screen.scrollTop;
const source=held??scroll.text(),query=$("filter").value.toLowerCase();
const lines=query?source.split("\n").filter(line=>line.toLowerCase().includes(query)):null;
const view=lines?lines.join("\n"):source;
$("visible").textContent=(held===null?"":"PAUSED · ")+(lines?lines.length+" lines":scroll.dropped+" evicted");
screen.textContent=$("fold").checked?foldDiagnostics(view):view;
if($("follow").checked)screen.scrollTop=screen.scrollHeight;else screen.scrollTop=prev;});}
const session=new SerialSession({
  onBytes:capture.receive,
  onText:text=>{received=(received+text).slice(-262144);
    scroll.feed(text);
    if($("target").value==="p4")board.observe(scroll.chars.join(""),false);
    report();if(board.details.has(MODES[selectedMode-1]))$("modeDescription").textContent="";if(held===null)redraw();},
  onChange:status=>{if(status.state!==lastState){event("Serial "+status.state);lastState=status.state;if(status.state==="closing"){clearTimeout(closingTimer);closingTimer=setTimeout(()=>note("Driver has not released the port. Do not reconnect yet. If necessary close this tab and reopen.",true),5000);}else{clearTimeout(closingTimer);}if(status.state==="offline"){board.reset();report();history=[];cursor=0;$("command").value="";}if(status.state==="online")note("Port open. Type HELP or choose a command; nothing is sent automatically.");}
    if(status.fault&&status.fault!==lastFault){lastFault=status.fault;note(status.fault,true);event(status.fault);}
    if(!status.fault)lastFault="";
    renderState();}
});
function renderState(){
  const {state,writeTask,rx,tx,lastRx}=session;const online=state==="online";const offline=state==="offline";
  $("link").classList.toggle("online",online);$("link").textContent="● "+(picking?"SELECT PORT":state.toUpperCase());
  $("connect").disabled=!supported||!offline||picking;$("disconnect").disabled=(!online&&state!=="close-failed");
  $("target").disabled=!offline||picking;$("baud").disabled=!offline||picking;$("eol").disabled=!!writeTask||state==="closing";
  $("command").disabled=!online||!!writeTask;$("send").disabled=!online||!!writeTask||!$("command").value.trim();
  $("stageMode").disabled=!online||!!writeTask;$("stageHelp").disabled=!online||!!writeTask;
  document.querySelectorAll("[data-stage]").forEach(el=>el.disabled=!online||!!writeTask);
  $("traffic").textContent="RX "+rx.toLocaleString()+" B / TX "+tx.toLocaleString()+" B";
  $("lastRx").textContent=lastRx?"Last RX "+new Date(lastRx).toLocaleTimeString():"No response yet";
  $("labState").textContent=state.toUpperCase();$("labRx").textContent=rx.toLocaleString();$("labTx").textContent=tx.toLocaleString();$("labLast").textContent=lastRx?new Date(lastRx).toLocaleTimeString():"—";
}
function show(page){if(page==="capture")capture.refresh();document.querySelectorAll(".page").forEach(el=>el.hidden=el.id!==page);document.querySelectorAll(".tab").forEach(b=>{b.classList.toggle("active",b.dataset.page===page);b.setAttribute("aria-current",b.dataset.page===page?"page":"false");});}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>show(b.dataset.page)));
$("connect").addEventListener("click",async()=>{
  if(picking||session.state!=="offline")return;
  picking=true;renderState();
  try{
    // Never select getPorts()[0] or silently reopen on reconnect.
    const port=await navigator.serial.requestPort();
    resetView();capture.clear();history=[];cursor=0;$("command").value="";
    note("Opening selected port…");await session.connect(port,Number($("baud").value));
  }catch(e){note(e.name==="NotFoundError"?"No port selected.":"Unable to open USB: "+String(e.message||e),e.name!=="NotFoundError");}
  finally{picking=false;renderState();}
});
$("disconnect").addEventListener("click",async()=>{
  note("Closing serial session…");
  const deadline=setTimeout(()=>note("Driver has not released the port. Do not reconnect yet. If necessary close this tab and reopen.",true),5000);
  try{await session.disconnect();if(session.state==="offline"&&!session.fault)note("Disconnected. Reconnect requires selecting the port again.");}finally{clearTimeout(deadline);}
});
if(supported) navigator.serial.addEventListener("disconnect",e=>{
  if(session.port&&(e.target===session.port||e.port===session.port)){
    session.markFault("USB disconnected. Pending delivery, if any, is uncertain. No replay.");
    void session.disconnect();
  }
});
else note("Web Serial is unavailable. Open the desk directly in desktop Chrome or Edge.",true);
$("clear").onclick=()=>{resetView();event("Terminal cleared. Raw capture is separate.");};
$("clearEvents").onclick=()=>{events=[];$("events").textContent="No session events.";};
$("save").onclick=()=>{
  if(!received)return note("No serial output to export.");
  if(!confirm("Save a local serial log? Review it for confidential device output before sharing."))return;
  const data=new Blob([received],{type:"text/plain;charset=utf-8"}),u=URL.createObjectURL(data);
  const a=document.createElement("a");a.href=u;a.download="NH-serial-"+new Date().toISOString().replace(/[:.]/g,"-")+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
};
$("command").addEventListener("input",renderState);
$("command").addEventListener("keydown",e=>{
  if(e.key==="ArrowUp"&&history.length){e.preventDefault();cursor=Math.max(0,cursor-1);$("command").value=history[cursor];renderState();}
  if(e.key==="ArrowDown"&&history.length){e.preventDefault();cursor=Math.min(history.length,cursor+1);$("command").value=history[cursor]||"";renderState();}
});
$("commandForm").onsubmit=async e=>{
  e.preventDefault();if(session.state!=="online"||session.writeTask)return;
  const line=$("command").value,ending=$("eol").value;
  try{commandBytes(line,ending);}catch(err){note(err.message,true);return;}
  $("command").value="";renderState();
  try{await session.send(line,ending);if(!/\b(?:password|secret|token|key|psk)\b/i.test(line)){history.push(line);if(history.length>40)history.shift();}cursor=history.length;note("USB write completed; device execution not yet confirmed.");}
  catch(err){note(err.message,true);}
  finally{renderState();if(session.state==="online")$("command").focus();}
};
function stage(line){if(session.state!=="online"||session.writeTask)return;show("terminal");$("command").value=line;renderState();$("command").focus();}
function btn(text,command,detail){const b=document.createElement("button");b.textContent=text;b.dataset.stage=command;if(detail){const d=document.createElement("span");d.className="small";d.textContent=detail;b.append(d);}b.onclick=()=>stage(command);return b;}
function renderModes(){
  const q=$("search").value.toLowerCase().trim(),grid=$("modes");grid.replaceChildren();
  MODES.forEach((name,index)=>{
    const n=index+1;if(q&&![(n+""),name.toLowerCase(),modeInfo(n).toLowerCase()].some(s=>s.includes(q)))return;
    const b=document.createElement("button");b.type="button";b.className=n===selectedMode?"selected":"";b.setAttribute("aria-pressed",n===selectedMode?"true":"false");
    const num=document.createElement("span");num.className="modeNum";num.textContent=String(n).padStart(2,"0");
    b.append(num,document.createTextNode(name));b.onclick=()=>{selectedMode=n;renderModes();};grid.append(b);
  });
  report();$("modeTitle").textContent="Selected · "+String(selectedMode).padStart(2,"0")+" · "+MODES[selectedMode-1];
  $("modeDescription").textContent=board.details.has(MODES[selectedMode-1])?"":"R01.6.7 reference · "+modeInfo(selectedMode);
}
$("search").addEventListener("input",renderModes);
$("stageMode").onclick=()=>stage("m "+selectedMode);
$("stageHelp").onclick=()=>stage("help "+selectedMode);
const p4Commands=[["HELP","HELP","Firmware help"],["PING","PING","Local P4 responsiveness"],["INFO","info","Hardware and memory"],["VERSION","version","Firmware identity"],["MODES","ls -Al","Mode list and implementation status"],["STATUS","status","Current-mode status"],["DIAG","diag","Wi-Fi diagnostics"]];
const advCommands=[["HELP","HELP","Firmware help"],["PING","PING","Responsiveness"],["VERSION","VERSION","Firmware identity"],["SYSTEM","SYSTEM","Chip details"],["MEMORY","MEMORY","Heap and stack"],["POWER","POWER","Battery reading"],["C5 INFO","C5 INFO","Direct C5 state"],["NFC INFO","NFC INFO","Reader information"],["BLE STATUS","BLE STATUS","BLE state"],["LORA STATUS","LORA STATUS","Radio state"],["GPS STATUS","GPS STATUS","GNSS state"]];
function catalog(){report();
  const target=$("target").value,p4=target==="p4";$("p4catalog").hidden=!p4;$("otherCatalog").hidden=p4;$("modeCount").textContent=p4?"26 MODES":"DEVICE HELP";
  const entries=p4?p4Commands:target==="adv"?advCommands:[["HELP","HELP","Ask firmware; command not guaranteed"]];
  $("quick").replaceChildren(...entries.map(([label,cmd])=>btn(label,cmd)));
  $("probes").replaceChildren(...entries.map(([label,cmd,detail])=>btn(label,cmd,detail)));
  renderModes();renderState();
}
$("target").onchange=catalog;
$("codecInput").oninput=()=>{const bytes=new TextEncoder().encode($("codecInput").value);$("codecOut").textContent=bytes.length?Array.from(bytes,v=>v.toString(16).padStart(2,"0").toUpperCase()).join(" ")+"\n"+bytes.length+" byte(s)":"—";};
function table(headers,rows){const t=document.createElement("table");t.className="data-table";const head=t.createTHead().insertRow();for(const h of headers){const th=document.createElement("th");th.textContent=h;head.append(th);}const body=t.createTBody();for(const row of rows){const tr=body.insertRow();for(const value of row){tr.insertCell().textContent=String(value);}}return t;}
async function importJSON(input,output,status,render){
  output.replaceChildren();const file=input.files?.[0];if(!file)return;
  try{if(file.size>1024*1024)throw Error("Maximum snapshot size is 1 MiB.");const data=JSON.parse(await file.text());render(data,output,status);}
  catch(e){status.textContent="Import rejected: "+e.message;}
}
$("flowFile").onchange=()=>importJSON($("flowFile"),$("flowResult"),$("flowStatus"),(data,out,status)=>{
  const model=flowModel(data);status.textContent="Imported snapshot · data as of "+model.asOf+" · no live refresh";
  const p=document.createElement("p");p.className="reading";p.textContent=(model.score===null?"—":model.score)+" / "+model.label+" · "+model.coverage+"% coverage";
  out.append(p,table(["Chokepoint","Change","Weight","Evidence"],model.entries.map(r=>[r.label,r.delta===null?"—":r.delta.toFixed(1)+"%",Math.round(r.weight*100)+"%",r.reason])));
  const disclaimer=document.createElement("p");disclaimer.textContent="Experimental weighted transit-count heuristic, not validated against price outcomes. Missing or incomplete days are excluded. No trading recommendation.";out.append(disclaimer);
});
$("fundFile").onchange=()=>importJSON($("fundFile"),$("fundResult"),$("fundStatus"),(data,out,status)=>{
  const model=fundamentalsModel(data);status.textContent="Imported "+model.symbol+" · fetched "+model.updatedAt+" · no live refresh";
  for(const g of model.groups){const title=document.createElement("h3");title.textContent=g.title;title.className="data-title";out.append(title,table(["Metric","Source value","Source format"],g.metrics.map(m=>[m.label,m.value,m.format||"—"])));}
  const disclaimer=document.createElement("p");disclaimer.textContent="Raw source values; units and financial reporting periods require source verification before comparison.";out.append(disclaimer);
});
catalog();renderState();
