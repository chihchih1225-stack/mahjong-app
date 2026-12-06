const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium,webkit,devices}=require('playwright')
const url='http://localhost:4115/'
const html=fs.readFileSync('index.html','utf8')

async function test(browser,options){
  const page=await browser.newPage({...options,serviceWorkers:'block',timezoneId:'Asia/Taipei'})
  try{
    const errors=[],writes=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/*',route=>{
      if(route.request().method()!=='GET')writes.push(route.request().method())
      const u=new URL(route.request().url())
      if(route.request().url()===url)return route.fulfill({body:html,contentType:'text/html; charset=utf-8'})
      if(u.origin===new URL(url).origin&&['/avatar/account.js','/avatar/look.js','/avatar/account.css'].includes(u.pathname))
        return route.fulfill({body:fs.readFileSync('.'+u.pathname),contentType:u.pathname.endsWith('.js')?'application/javascript':'text/css'})
      return route.abort()
    })
    await page.goto(url)
    await page.evaluate(()=>{
      const [a,b,c,d]=['測試牌手','阿南','阿西','阿北']
      const room={id:'test',name:'測試房間'}
      const hand=(result,winner,discarder,patterns=[])=>({round:'東1',result,winner,discarder,patterns})
      const detailed=i=>({id:'d'+i,roomId:room.id,players:[a,b,c,d],place:'東館',stake:'100/20',createdAt:'2026-11-15T10:00:00Z',
        nets:{[a]:i===0?400:i===1?200:-100,[b]:0,[c]:0,[d]:0},
        hands:[hand('胡牌',a,b,['混一色']),hand('自摸',a,''),hand('胡牌',b,a),hand('自摸',c,''),...Array.from({length:6},()=>hand('流局','',''))]})
      const old={id:'old',roomId:room.id,players:[a,b,c,d],place:'西館',stake:'200/40',createdAt:'2026-11-16T10:00:00Z',nets:{[a]:200,[b]:-200,[c]:0,[d]:0},hands:[]}
      appData={profile:{name:a,goals:[]},rooms:[room],sessions:[detailed(0),detailed(1),detailed(2),old]}
      currentRoomId=room.id
      loadRoomPlayersList=async()=>[]
    })
    const before=await page.evaluate(()=>JSON.stringify(appData.sessions))
    const show=async(place,name='測試牌手')=>page.evaluate(async ({place,name})=>{
      v1852SelectedPlace=place||'__all__'
      await openRoomMemberStats('',name)
    },{place,name})
    await show('')
    assert.equal(await page.locator('.member-stats-title .avatar-player-text').textContent(),'測試牌手')
    assert.equal((await page.locator('.member-stats-title').textContent()).trim(),'測測試牌手')
    const level=page.locator('.v117-level-card')
    assert.match(await level.textContent(),/舊 Lv\.3 → 新 Lv\.3/)
    await level.getByRole('button',{name:'等級說明'}).click()
    assert.equal(await level.locator('.v117-rule-body').isVisible(),true)
    assert.match(await level.locator('.v117-rule-body').textContent(),/每 100 XP.*練習局不算/s)
    const card=page.locator('.v155-power-card')
    const chip=axis=>card.locator('[data-radar-axis="'+axis+'"]')
    const detail=card.locator('.v155-power-detail')
    assert.equal(await card.count(),1)
    assert.equal(await card.locator('.v155-radar-chip').count(),6)
    assert.match(await card.textContent(),/4 將有結算.*3 將・30 把有明細/s)
    assert.equal(await card.locator('.shape').count(),1)
    assert.equal(await card.locator('.v155-archetype b').textContent(),'勝將型牌手')
    const info=[
      ['attack','80','胡牌（含自摸） 6 把／30 把（20.0%）'],
      ['defense','63','放槍 3 把／30 把（10.0%）'],
      ['selfdraw','82','自摸 3 把／30 把（10.0%）'],
      ['profit','46','4 將合計 +$700，平均每將 +$175'],
      ['victory','100','贏 3 將／4 將（75.0%）'],
      ['pattern','83','登記牌型 3 次／30 把，合計 3 加權點']
    ]
    for(const [axis,n,value] of info){
      assert.equal(await chip(axis).locator('b').textContent(),n,axis)
      await chip(axis).click()
      assert.equal(await chip(axis).getAttribute('aria-pressed'),'true')
      assert.equal(await card.locator('.v155-radar-chip[aria-pressed="true"]').count(),1)
      assert.equal(await detail.locator('.v155-detail-value').textContent(),value)
    }
    const measured=await card.evaluate(el=>{
      const wrap=el.querySelector('.v155-radar-wrap').getBoundingClientRect()
      return Array.from(el.querySelectorAll('.v155-radar-chip')).map(b=>{
        const rect=b.getBoundingClientRect()
        return {label:b.textContent,w:rect.width,h:rect.height,left:rect.left-wrap.left,right:wrap.right-rect.right}
      })
    })
    for(const m of measured)assert.ok(m.h>=44&&m.w>=44&&m.left>=-1&&m.right>=-1,JSON.stringify(m))
    if(process.env.RADAR_SCREENSHOT)await card.screenshot({path:process.env.RADAR_SCREENSHOT})
    await show('西館')
    assert.match(await card.textContent(),/1 將有結算.*沒有逐把明細/s)
    assert.equal(await card.locator('.shape').count(),0)
    assert.equal(await card.locator('.dot').count(),2)
    for(const axis of ['attack','defense','selfdraw','pattern'])assert.equal(await chip(axis).locator('b').textContent(),'—')
    await chip('defense').focus()
    await page.keyboard.press('Enter')
    assert.match(await detail.textContent(),/防守未評分.*沒有逐把明細/s)
    await chip('profit').click()
    assert.match(await detail.textContent(),/1 將合計 \+\$200/)
    await show('東館','阿北')
    await chip('pattern').click()
    assert.match(await detail.textContent(),/牌型 0 分/)
    assert.match(await detail.textContent(),/登記牌型 0 次／30 把/)
    await show('東館','無紀錄牌手')
    assert.equal(await card.locator('button').count(),0)
    assert.match(await card.textContent(),/沒有可用的牌局紀錄/)
    assert.equal(await page.evaluate(()=>JSON.stringify(appData.sessions)),before)
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
;(async()=>{
  const c=await chromium.launch(process.env.RADAR_CHROMIUM?{executablePath:process.env.RADAR_CHROMIUM,args:['--no-sandbox']}:{})
  try{
    await test(c,{...devices['iPhone 13']})
    await test(c,{...devices['iPhone SE'],viewport:{width:320,height:568},screen:{width:320,height:568}})
    await test(c,{viewport:{width:1280,height:900}})
  }finally{await c.close()}
  if(fs.existsSync(webkit.executablePath())){
    const w=await webkit.launch()
    try{await test(w,devices['iPhone 13'])}finally{await w.close()}
  }
  console.log('Power radar passed — original score values, mixed and missing data, room filters, keyboard and phone touch targets, no writes.')
})().catch(err=>{console.error(err);process.exit(1)})
