const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium,devices}=require('playwright')
const url='http://localhost:4193/'
const html=readFileSync(process.env.GOAL_HTML||'index.html','utf8')
async function verify(browser,options){
  const page=await browser.newPage({...options,serviceWorkers:'block'})
  try{
    const writes=[],errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',r=>{
      if(r.request().method()!=='GET')writes.push(r.request().method())
      return r.request().url()===url?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort()
    })
    await page.goto(url)
    await page.evaluate(()=>{
      appData={profile:{name:'測試玩家',goals:[{id:'goal1',name:'6000!',amount:6000},{id:'goal2',name:'這個非常非常非常長的目標名稱也不能擠掉右邊兩顆按鈕 ABCDEFGHIJABCDEFGHIJ',amount:10000}]},rooms:[],sessions:[]}
      show('home')
      renderMyGoal(90)
      window.goalClickTrace=[]
      uiPrompt=async (title,value)=>{goalClickTrace.push(['edit',title,value]);return null}
      uiConfirm=async (message,title)=>{goalClickTrace.push(['delete',message,title]);return false}
    })
    const goals=page.locator('#myGoalContent .goal-item')
    assert.equal(await goals.count(),2)
    for(const card of await goals.all()){
      const measurement=await card.locator('.goal-actions').evaluate(a=>{
        const card=a.closest('.goal-item').getBoundingClientRect()
        return {card:[card.left,card.right],b:[...a.querySelectorAll('button')].map(x=>{
          const r=x.getBoundingClientRect(),c=getComputedStyle(x)
          return {width:r.width,height:r.height,top:r.top,left:r.left,right:r.right,marginTop:c.marginTop}
        })}
      })
      const [edit,del]=measurement.b
      assert.ok(edit.height>=44&&edit.width>=44,JSON.stringify(measurement))
      assert.equal(edit.height,del.height,JSON.stringify(measurement))
      assert.equal(edit.width,del.width,JSON.stringify(measurement))
      assert.equal(edit.top,del.top,JSON.stringify(measurement))
      assert.ok(edit.right<del.left&&del.right<=measurement.card[1],JSON.stringify(measurement))
      assert.equal(del.marginTop,'0px',JSON.stringify(measurement))
    }
    await goals.first().getByRole('button',{name:'修改',exact:true}).click()
    await goals.first().getByRole('button',{name:'刪除',exact:true}).click()
    assert.deepEqual(await page.evaluate(()=>goalClickTrace),[['edit','修改目標名稱','6000!'],['delete','刪除後無法復原。','刪除目標「6000!」？']])
    assert.equal(await goals.count(),2)
    assert.match(await goals.first().textContent(),/2%.*\+\$90.*\+\$6,000/s)
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
    if(process.env.GOAL_SCREENSHOT&&options?.viewport?.width===390)await goals.first().screenshot({path:process.env.GOAL_SCREENSHOT})
  }finally{await page.close()}
}
;(async()=>{
 const b=await chromium.launch(process.env.GOAL_CHROMIUM?{executablePath:process.env.GOAL_CHROMIUM,args:['--no-sandbox']}:{})
 try{
  await verify(b,{...devices['iPhone 13']})
  await verify(b,{...devices['iPhone SE'],viewport:{width:320,height:568},screen:{width:320,height:568}})
  await verify(b,{viewport:{width:1280,height:900}})
 }finally{await b.close()}
 console.log('Goal controls align at 320/390/1280; both handlers preserved, no writes.')
})().catch(e=>{console.error(e);process.exitCode=1})
