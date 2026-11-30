const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium,devices}=require('playwright')
const url='http://localhost:4240/'
const html=fs.readFileSync(process.env.AVATAR_TEST_HTML||'index.html')
;(async()=>{
  const b=await chromium.launch(process.env.AVATAR_TEST_BROWSER?{executablePath:process.env.AVATAR_TEST_BROWSER,args:['--no-sandbox']}:{})
  try{
    const p=await b.newPage({...devices['iPhone 13'],serviceWorkers:'block'}),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',r=>{
      const u=new URL(r.request().url()),name=u.pathname.slice(1)
      if(r.request().url()===url)return r.fulfill({body:html,contentType:'text/html; charset=utf-8'})
      if(u.origin===new URL(url).origin&&/^studio-[a-z-]+\.webp$/.test(name)&&fs.existsSync(name)){
        return r.fulfill({body:fs.readFileSync(name),contentType:'image/webp'})
      }
      return r.abort()
    })
    await p.goto(url)
    await p.locator('#save:enabled').waitFor()
    const measurements=await p.evaluate(()=>{
      const cases=[]
      for(const role of [0,1])for(let hair=0;hair<9;hair++)for(const expression of [0,2,7]){
        const tile=portraitTile(role,hair,expression,0,0)
        const src=tile.getContext('2d').getImageData(0,0,256,256).data
        const target=document.createElement('canvas')
        target.width=target.height=256
        const c=target.getContext('2d')
        c.setTransform(2.56,0,0,2.56,0,0)
        c.fillStyle='#eee3f7';c.fillRect(0,0,100,100)
        paintHoodie(c,tile,role)
        const dst=c.getImageData(0,0,256,256).data
        let count=0,covered=0
        for(let y=151;y<198;y++)for(let x=53;x<204;x++){
          const i=(y*256+x)*4
          if(src[i+3]<254)continue
          count++
          if(Math.max(Math.abs(src[i]-dst[i]),Math.abs(src[i+1]-dst[i+1]),Math.abs(src[i+2]-dst[i+2]))>5)covered++
        }
        cases.push({role,hair,expression,count,covered})
      }
      return cases
    })
    assert.equal(measurements.length,54)
    assert.ok(measurements.every(m=>m.count>200),JSON.stringify(measurements.filter(m=>m.count<=200)))
    assert.deepEqual(measurements.filter(m=>m.covered),[],'The hoodie must not paint over hair or neck pixels on the matte')
    assert.equal(await p.locator('.picks button').count(),13)
    await p.getByRole('button',{name:'乳牛',exact:true}).click()
    await p.getByRole('button',{name:'表情',exact:true}).click()
    await p.getByRole('button',{name:'嚎啕大哭',exact:true}).click()
    assert.equal(await p.getByRole('button',{name:'嚎啕大哭',exact:true}).getAttribute('aria-pressed'),'true')
    assert.deepEqual(errors,[])
    console.log('Avatar: 54 gender, hair and expression cases preserve foreground strands; cow and crying options still render')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
