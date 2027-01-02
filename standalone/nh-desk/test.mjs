import test from "node:test";
import assert from "node:assert/strict";
import {MODES,commandBytes,Scrollback,SerialSession,flowModel,fundamentalsModel,CHOKEPOINTS} from "./core.mjs";
const wait=(ms=5)=>new Promise(r=>setTimeout(r,ms));
function fake({fail=false,delay=0}={}){
  let control,closed=0,opens=0;
  const writes=[];
  return {writes,get opens(){return opens},get closes(){return closed},
    async open(o){assert.equal(o.baudRate,115200);opens++;this.readable=new ReadableStream({start(c){control=c}});this.writable=new WritableStream({async write(value){writes.push([...value]);if(delay)await wait(delay);if(fail)throw Error("simulated write fault");}});},
    async close(){assert.equal(this.readable.locked,false);assert.equal(this.writable.locked,false);closed++;},
    rx(x){control.enqueue(new TextEncoder().encode(x));},end(){control.close();}
  };
}
test("26 modes match P4 source",()=>{assert.equal(MODES.length,26);assert.equal(MODES[25],"WEXP")});
test("single line, explicit endings and strict length, no silent truncation",()=>{
  assert.equal(new TextDecoder().decode(commandBytes("HELP","CRLF")),"HELP\r\n");
  for(const bad of ["", "HELP\nPING", "a".repeat(241),"\x1b[2J","é","connect my-secret","HP SET 10.0.0.1 label key"])assert.throws(()=>commandBytes(bad));
});
test("partial prompts, split controls, CRLF, and Unicode",()=>{
  const t=new Scrollback();t.feed("HE");t.feed("LP\r\nHIZ> ");assert.equal(t.text(),"HELP\nHIZ> ");
  t.feed("\x1b[2");t.feed("J\x1b[Hnew 🐦");assert.equal(t.text(),"new 🐦");
  t.feed("\x1b]0;invisible\x07");assert.equal(t.text(),"new 🐦");
});
test("bounded scrollback and oversized unterminated line",()=>{
  const t=new Scrollback(3,8);t.feed("x".repeat(50000));assert.equal(t.text(),"xxxxxxxx [line limit]");t.feed("\n1\n2\n3\n4\n");assert.deepEqual(t.lines,["2","3","4"]);assert.equal(t.dropped,2);
});
test("one real logical write, no auto-send at open; RX count from port",async()=>{
  let output="";const p=fake(),s=new SerialSession({onText:t=>output+=t});await s.connect(p,115200);assert.equal(p.writes.length,0);
  await s.send("HELP","LF");p.rx("HELP response\r\n");await wait();assert.equal(p.writes.length,1);assert.equal(new TextDecoder().decode(Uint8Array.from(p.writes[0])),"HELP\n");assert.equal(s.tx,5);assert.equal(s.rx,15);assert.equal(output,"HELP response\r\n");await s.disconnect();assert.equal(s.state,"offline");assert.equal(p.closes,1);
});
test("concurrent writes are rejected; no queued send",async()=>{
  const p=fake({delay:30}),s=new SerialSession();await s.connect(p,115200);const first=s.send("HELP","LF");await assert.rejects(s.send("PING","LF"),/pending/);await first;assert.equal(p.writes.length,1);await s.disconnect();
});
test("write fault closes and is not replayed",async()=>{
  const p=fake({fail:true}),s=new SerialSession();await s.connect(p,115200);await assert.rejects(s.send("HELP","LF"),/uncertain/);await wait(30);assert.equal(s.state,"offline");assert.equal(p.writes.length,1);assert.equal(p.closes,1);assert.equal(s.tx,0);
});
test("deadline revokes connection, never retries",async()=>{
  const p=fake({delay:40}),s=new SerialSession({writeTimeout:5});await s.connect(p,115200);await assert.rejects(s.send("HELP","LF"),/deadline/);await wait(70);assert.equal(s.state,"offline");assert.equal(p.writes.length,1);assert.equal(s.tx,0);
});
test("unplug ends session and reconnect is explicit",async()=>{
  const p=fake(),s=new SerialSession();await s.connect(p,115200);p.end();await wait(30);assert.equal(s.state,"offline");assert.equal(p.opens,1);assert.match(s.fault,/read ended/);await assert.rejects(s.send("HELP","LF"),/live/);
});
test("PortWatch: missing data is not balanced; partial windows excluded",()=>{
  const d={as_of:"2026-12-29",rows:[]};assert.equal(flowModel(d).score,null);
  d.rows=[{name:"Strait of Hormuz",days7:6,days28:28,avg7:1,avg28:20}];assert.equal(flowModel(d).score,null);
  d.rows[0].days7=7;const m=flowModel(d);assert.equal(m.coverage,22);assert.equal(m.label,"Partial heuristic");assert.ok(m.score>0);
  d.rows.push({...d.rows[0]});assert.equal(flowModel(d).score,null);
});
test("PortWatch: complete windows, direction and zero baseline",()=>{
  const d={as_of:"2026-12-29",rows:CHOKEPOINTS.map(([name])=>({name,days7:7,days28:28,avg7:90,avg28:100}))};
  assert.equal(flowModel(d).coverage,100);assert.equal(flowModel(d).score,100);
  d.rows.forEach(r=>r.avg28=0);assert.equal(flowModel(d).score,null);
});
test("fundamentals: exact identity and finite metrics",()=>{
  const d={symbol:"BRK.B",resolved:"BRK.B",updated_at:"2026-12-29T12:00:00Z",groups:[{title:"Valuation",metrics:[{label:"P/E",value:20,format:"ratio"},{label:"Unknown",value:null}]}]};
  assert.equal(fundamentalsModel(d).groups[0].metrics.length,1);assert.throws(()=>fundamentalsModel({...d,resolved:"BRKB"}),/identity/);
});
import {BoardReport,foldDiagnostics} from "./core.mjs";
test("live directory validates number and label",()=>{
 const b=new BoardReport();
 b.observe("* 14. WIFI  Wi-Fi | status");b.observe("  5. I2C  Pending");b.observe("* 5. USB  Ready");
 assert.equal(b.active,"WIFI");assert.match(b.capability("I2C"),/Pending/);assert.match(b.capability("USB"),/Unknown/);
 b.observe("Mode number > ");assert.equal(b.active,null);
 b.reset();assert.equal(b.details.size,0);
});
test("fragmented board response and prompt",()=>{
 const b=new BoardReport(),s=new Scrollback();s.onLine=l=>b.observe(l);
 s.feed("WI");s.feed("FI selected | station\r\n");assert.equal(b.active,"WIFI");
 b.observe("HIZ> ",false);assert.equal(b.active,"HIZ");
 b.observe("m 5");assert.equal(b.active,"HIZ");
});
test("only adjacent matching BLE diagnostics fold",()=>{
 const t="[BLE] RESET 19\n[BLE] RESET 19\nOK\nOK\n";
 assert.equal(foldDiagnostics(t),"[BLE] RESET 19\n[×2 total · 1 hidden]\nOK\nOK\n");
});

test("timestamped BLE reset bursts fold across blank lines",()=>{
 const burst=[1,2,3].map(n=>"[BLE] RESET 19\nBLUETOOTH> E ("+n+") NimBLE: HCI wait for ack returned 19").join("\n\n");
 assert.match(foldDiagnostics(burst+"\nWIFI> "),/×3 total · 2 hidden\]\nWIFI> $/);
});

import {Capture,needle,matches,addr} from "./capture.mjs";
test("byte ring wraps, snapshots stay independent and offsets survive",()=>{
 const c=new Capture(4);
 c.push(Uint8Array.of(0,255,13));const first=c.snapshot();
 c.push(Uint8Array.of(128,10,0));
 assert.deepEqual(c.snapshot(),{bytes:Uint8Array.of(13,128,10,0),base:2});
 assert.deepEqual([...first.bytes],[0,255,13]);
 c.push(Uint8Array.of(7,8,9,10,11,12,13));
 assert.deepEqual(c.snapshot(),{bytes:Uint8Array.of(10,11,12,13),base:9});
 assert.equal(addr(0x100000000),"100000000");
});
test("UTF-8 search, overlapping matches and malformed hex",()=>{
 assert.deepEqual([...needle("é",false)],[195,169]);
 assert.deepEqual(matches(Uint8Array.of(255,255,255),needle("ff FF",true)),[0,1]);
 assert.throws(()=>needle("0D A",true));assert.throws(()=>needle("zz",true));
 assert.deepEqual(matches(Uint8Array.of(65),needle("",false)),[]);
});
test("one capture can span USB chunks and page boundaries",()=>{
 const c=new Capture();c.push(new Uint8Array(255));c.push(Uint8Array.of(13));c.push(Uint8Array.of(10));
 assert.deepEqual(matches(c.snapshot().bytes,needle("0D0A",true)),[255]);
});
