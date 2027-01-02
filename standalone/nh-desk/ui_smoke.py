"""Browser UI test with a fake serial port. Not a physical hardware test."""
import os, threading
from serve import ThreadingHTTPServer, Handler
from pathlib import Path
from playwright.sync_api import sync_playwright

from playwright.sync_api import expect
root=Path(__file__).resolve().parent
server=ThreadingHTTPServer(("127.0.0.1",0), Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("NH_CHROMIUM") or None,args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":1440,"height":1000})
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.add_init_script("""(() => {
          let rx;
          window.inject=t=>rx.enqueue(new TextEncoder().encode(t));window.testWrites=[]; window.portOpens=0;
          const port={async open(){window.portOpens++;this.readable=new ReadableStream({start(c){rx=c;}});this.writable=new WritableStream({write(b){window.testWrites.push(new TextDecoder().decode(b));rx.enqueue(new TextEncoder().encode("BOARD TEST RESPONSE\\r\\nHIZ> "));}});},async close(){}};
          const serial=new EventTarget();serial.requestPort=async()=>port;
          Object.defineProperty(navigator,"serial",{value:serial});
        })()""")
        page.set_default_timeout(3500)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.locator("#modes button").first.wait_for()
        assert page.locator("#modes button").count()==26
        assert "unknown" in page.locator("#reported").inner_text()
        assert page.locator("#send").is_disabled()
        assert page.locator("#screen").inner_text()==""
        page.screenshot(path=str(root/"desk-offline.png"),full_page=True)
        page.get_by_role("button",name="Connect USB").click()
        expect(page.locator("#link")).to_contain_text("ONLINE", timeout=3000)
        assert page.evaluate("window.testWrites.length")==0
        page.locator("#quick").get_by_role("button",name="HELP",exact=True).click()
        assert page.evaluate("window.testWrites.length")==0
        assert page.locator("#command").input_value()=="HELP"
        page.get_by_role("button",name="Send ↵").click()
        expect(page.locator("#screen")).to_contain_text("BOARD TEST RESPONSE", timeout=3000)
        assert page.evaluate("window.testWrites")==["HELP\n"]
        assert "HIZ" in page.locator("#reported").inner_text()
        page.locator("#modes button").nth(4).click()
        assert "I2C" in page.locator("#modeTitle").inner_text()
        assert "HIZ" in page.locator("#reported").inner_text()
        incoming="\r\n  5. I2C  Pending\r\n* 14. WIFI  Wi-Fi | status\r\n"+"[BLE] RESET 19\r\n"*4
        page.evaluate("t=>window.inject(t)", incoming)
        expect(page.locator("#reported")).to_contain_text("WIFI", timeout=3000)
        assert "Pending" in page.locator("#capability").inner_text()
        page.locator("#fold").check()
        expect(page.locator("#screen")).to_contain_text("×4", timeout=3000)
        page.once("dialog",lambda dialog:dialog.accept())
        with page.expect_download() as dl:
            page.locator("#save").click()
        assert dl.value.path().read_bytes().endswith(incoming.encode())
        assert page.evaluate("window.testWrites")==["HELP\n"]
        page.locator("#pause").click()
        page.evaluate("window.inject('RECEIVING WHILE PAUSED')")
        expect(page.locator("#screen")).not_to_contain_text("RECEIVING")
        page.locator("#pause").click()
        expect(page.locator("#screen")).to_contain_text("RECEIVING")
        page.locator("#filter").fill("while paused")
        expect(page.locator("#screen")).not_to_contain_text("BOARD TEST")
        page.locator("#filter").fill("")
        page.get_by_role("button",name="CAPTURE",exact=True).click()
        page.locator("#discard").click()
        page.evaluate("window.inject('A' + String.fromCharCode(0) + 'B')")
        expect(page.locator("#retained")).to_contain_text("3 B")
        page.locator("#freeze").click()
        page.evaluate("window.inject('later')")
        page.locator("#encoding").select_option("hex")
        page.locator("#pattern").fill("00 42")
        expect(page.locator("#found")).to_contain_text("0x00000001")
        page.once("dialog",lambda d:d.accept())
        with page.expect_download() as saved:
            page.locator("#binary").click()
        assert saved.value.path().read_bytes()==bytes([65,0,66])
        page.locator("#freeze").click()
        expect(page.locator("#retained")).to_contain_text("8 B")
        demo=(b"DEMO | Offline capture | USB serial\r\nHELP\r\nHIZ> PING\r\nPONG LOCAL P4\r\nHIZ> ls -Al\r\nMODE DIRECTORY (* current)\r\n* 1. HIZ  Home console\r\n  12. USB  USB Serial | status, ping\r\n  13. BLUETOOTH  BLE | init, status, scan, stop\r\n  14. WIFI  Wi-Fi | setup, c, scan, nets, status\r\n"+bytes([255,0]))
        page.locator("#loadBin").set_input_files({"name":"demo.bin","mimeType":"application/octet-stream","buffer":demo})
        expect(page.locator("#source")).to_contain_text("LOCAL FILE")
        page.locator("#pattern").fill("FF 00")
        expect(page.locator("#found")).to_contain_text("1 / 1")
        page.locator("#encoding").select_option("text")
        page.locator("#pattern").fill("PONG")
        expect(page.locator("#found")).to_contain_text("1 / 1")
        page.screenshot(path=str(root/"capture.png"),full_page=True)
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),"Capture overflow"
        page.set_viewport_size({"width":1440,"height":1000})
        page.get_by_role("button",name="WEXP / SERIAL").click()
        page.locator("#command").press("ArrowUp")
        assert page.locator("#command").input_value()=="HELP"
        page.get_by_role("button",name="LAB",exact=True).click()
        assert page.locator("#labRx").inner_text()!="0"
        assert page.locator("#labTx").inner_text()=="5"
        page.locator("#codecInput").fill("HELP")
        assert "48 45 4C 50" in page.locator("#codecOut").inner_text()
        page.get_by_role("button",name="FLOWS",exact=True).click()
        page.locator("#flowFile").set_input_files({"name":"test.json","mimeType":"application/json","buffer":b'{"as_of":"2026-12-29","rows":[]}'})
        expect(page.locator("#flowResult")).to_contain_text("Unavailable", timeout=3000)
        page.get_by_role("button",name="FUNDAMENTALS",exact=True).click()
        page.locator("#fundFile").set_input_files({"name":"test.json","mimeType":"application/json","buffer":b'{"symbol":"AAPL","resolved":"AAPL","updated_at":"2026-12-29T00:00:00Z","groups":[{"title":"Valuation","metrics":[{"label":"P/E","value":20,"format":"ratio"}]}]}'})
        expect(page.locator("#fundResult")).to_contain_text("P/E", timeout=3000)
        page.get_by_role("button",name="WEXP / SERIAL").click()
        page.get_by_role("button",name="Disconnect",exact=True).click()
        expect(page.locator("#link")).to_contain_text("OFFLINE", timeout=3000)
        assert "unknown" in page.locator("#reported").inner_text()
        assert page.locator("#send").is_disabled()
        assert page.evaluate("window.testWrites.length")==1
        assert not errors,errors
        page.set_viewport_size({"width":390,"height":844})
        page.screenshot(path=str(root/"desk-mobile.png"),full_page=True)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),"Horizontal overflow"
        browser.close()
    print("PASS pause/filter, exact binary export, frozen RX, file search, narrow capture and Chromium UI smoke — 26 modes, explicit USB selection, single staged HELP, diagnostic counters, both imports, disconnect, narrow layout. Fake serial only.")
finally:
    server.shutdown();server.server_close()
