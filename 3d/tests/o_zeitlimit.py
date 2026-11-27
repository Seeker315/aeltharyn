import asyncio
from playwright.async_api import async_playwright
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=await b.new_page(viewport={'width':1366,'height':768}); log=[]
    pg.on('console',lambda c: log.append(c.type+' '+c.text[:90]))
    async def slow(route): await asyncio.sleep(10); await route.continue_()
    await pg.route('**/tablett.gltf.json', slow)
    await pg.goto('http://localhost:8090/index.html')
    for t in (6,9,14):
      await pg.wait_for_timeout((t-(0 if t==6 else (6 if t==9 else 9)))*1000)
      print(t,'s:', await pg.evaluate("document.querySelector('#tdisc').dataset.renderer"), await pg.evaluate("document.querySelectorAll('#tdisc .tlayer').length"))
    print([l for l in log if 'three' in l or 'Zeitlimit' in l or 'abgebrochen' in l])
    await b.close()
asyncio.run(m())
