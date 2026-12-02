// Use an isolated browser fixture. Never send logins, file writes or test records to PocketBase.
const assert=require('node:assert/strict')
const {readFileSync,existsSync}=require('node:fs')
const {chromium,webkit,devices}=require('playwright')
require('../../avatar/look.js')
const {fromFile,toFile,valid,fresh}=globalThis.mahjongAvatarLook
assert.deepEqual(fromFile('lookv2c070d00_q42x.png'),[12,0,7,0,13,0,0])
assert.equal(fromFile('look0472301_k6.png'),null,'human avatars cannot enter the animal picker')
assert.deepEqual(fromFile('look2472301_k6.png'),[2,0,7,0,3,0,0],'legacy animal hidden fields are normalised')
assert.deepEqual(fresh(),[2,0,0,0,0,0,0])
assert.equal(valid([0,0,0,0,0,0,0]),false)
assert.equal(valid([2,1,0,0,0,0,0]),false)
assert.deepEqual(fromFile('lookv2o000000_q42x.png'),[24,0,0,0,0,0,0])
assert.equal(toFile([12,0,7,0,13,0,0]),'lookv2c070d00.png')
assert.equal(valid([12,0,7,1,13,0,0]),false)
assert.equal(fromFile('lookv2q070d00_bad.png'),null)
assert.deepEqual(fromFile('lookv2p000e00_z.png'),[25,0,0,0,14,0,0])
assert.equal(toFile([25,0,0,0,14,0,0]),'lookv2p000e00.png')

const fakeOwn={id:'test-user',name:'測試會員',email:'tester@example.test',avatar:''}
const fixtureRoom='fixture-room',guest={id:'player-guest',room:fixtureRoom,display_name:'臨時訪客',player_type:'guest',user:''}
const own={id:'player-own',room:fixtureRoom,display_name:fakeOwn.name,player_type:'member',user:fakeOwn.id}
const peer={id:'player-peer',room:fixtureRoom,display_name:'另位會員',player_type:'member',user:'test-peer'}
const unselected={id:'player-unselected',room:fixtureRoom,display_name:'尚未選擇',player_type:'member',user:'test-none'}
const peerAvatar='lookv23070000_sample.png'
const rows=[{id:'member-own',user:fakeOwn.id,nickname:fakeOwn.name,role:'owner'},
 {id:'member-peer',user:peer.user,nickname:peer.display_name,role:'member'},
 {id:'member-none',user:unselected.user,nickname:unselected.display_name,role:'member'}]
const plist=[own,peer,guest,unselected]

async function verifyAnimals(pg,frame,writes,close){
 const options=frame.locator('.picks button')
 const names=['小豬','小馬','公雞','橘貓','柴犬','垂耳兔','水豚','小熊貓','熊貓','企鵝','乳牛','小老虎','小象','無尾熊','小獅子','小羊','小龍','小老鼠','小猴子','馬來貘','食蟻獸','樹懶','鸚鵡','小刺蝟']
 const captures=await frame.locator('.portrait').evaluate(()=>{
  const failures=[],gathered=[]
  for(let role=2;role<26;role++){
   const poses=new Set()
   for(let expr=0;expr<9;expr++){
    const tile=portraitTile(role,expr)
    const d=tile.getContext('2d').getImageData(0,0,256,256).data
    const alpha=d[(120*256+128)*4+3]
    if(alpha<210)failures.push({role,expr,alpha})
    if(role>=13&&expr<6)poses.add(tile.toDataURL())
   }
   if(role>=13&&poses.size!==6)failures.push({role,poses:poses.size})
   gathered.push(portraitTile(role,0).toDataURL())
  }
  return {failures,unique:new Set(gathered).size}
 })
 assert.deepEqual(captures,{failures:[],unique:24})
 const distinct=new Set()
 for(const [i,name] of names.entries()){
  await frame.locator('[data-slot="0"]').click()
  assert.deepEqual((await options.allTextContents()).map(s=>s.trim()),names)
  await frame.getByRole('button',{name,exact:true}).click()
  const portrait=await frame.locator('.portrait').evaluate(canvas=>{
   const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data
   for(const shown of [document.querySelector('.picks [aria-pressed="true"] canvas'),document.querySelector('.seat canvas')]){
    const control=document.createElement('canvas')
    control.width=shown.width;control.height=shown.height
    paint(control,look)
    const shownPixels=rgba(shown)
    if(!rgba(control).every((value,i)=>value===shownPixels[i]))throw Error('Inconsistent avatar thumbnail')
   }
   return canvas.toDataURL()
  })
  assert(!distinct.has(portrait),'rendered animal choices should be distinct')
  distinct.add(portrait)
  await frame.locator('#save').click()
  await close()
  const saved=await pg.locator('#profileAvatarButton img').evaluate(async img=>{
   const blob=await (await fetch(img.src)).blob()
   return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result)
    reader.onerror=reject;reader.readAsDataURL(blob)
   })
  })
  assert.equal(saved,portrait)
  assert.equal(writes.length,0)
  await pg.locator('#profileAvatarButton').click()
  await options.first().waitFor()
  assert.match(await pg.locator('.account-avatar-dialog iframe').getAttribute('src'),new RegExp('look='+(i+2)+'-0-0-0-0-0-0'))
 }
 assert.equal(distinct.size,names.length)
}

async function run(browser,preview){
 const origin=preview?'http://v202-avatars.vercel.app':'http://mahjong-avatar.test'
 const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'})
 try{
  const pg=await context.newPage(),errors=[],writes=[],blockedUnexpected=[]
  let stored='', rejectNext=!preview
  pg.on('pageerror',e=>errors.push(e.message))
  await context.route('**/*',async route=>{
   const request=route.request(), u=new URL(request.url()),pathname=u.pathname,method=request.method()
   if(u.origin===origin){
    const file=pathname==='/'?'index.html':pathname.slice(1)
    if(!/^(index\.html|(?:avatar|icons)\/[\w.-]+)$/.test(file))return route.abort()
    const suffix=file.split('.').pop()
    return route.fulfill({status:200,contentType:{html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css',webp:'image/webp',png:'image/png'}[suffix],body:readFileSync(file)})
   }
   if(u.origin!=='https://api.mahjongbattle.app')return route.abort()
   const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'GET, POST, PATCH, OPTIONS'}
   const json=(body,status=200)=>route.fulfill({status,headers:cors,json:body})
   if(method==='OPTIONS')return json({})
   if(pathname.endsWith('/auth-with-password')||pathname.endsWith('/auth-refresh'))
     return json({token:'fixture-token',record:{...fakeOwn,avatar:stored}})
   if(pathname==='/api/collections/users/records/'+fakeOwn.id&&method==='PATCH'){
    const body=request.postDataBuffer()
    writes.push({body,headers:request.headers()})
    if(rejectNext){rejectNext=false;return json({message:'模擬連線中斷'},503)}
    stored=/filename="(lookv2[a-z0-9]{7})\.png"/.exec(body.toString('latin1'))?.[1]+'_sample.png'
    return json({...fakeOwn,avatar:stored})
   }
   if(pathname==='/api/mahjong/rooms/'+fixtureRoom+'/avatars')return json({items:[{id:peer.user,avatar:peerAvatar}]})
   if(pathname.startsWith('/api/files/users/'))return route.fulfill({status:200,headers:cors,contentType:'image/webp',body:readFileSync('avatar/pony-cry.webp')})
   if(method!=='GET'){blockedUnexpected.push([method,pathname]);return json({},403)}
   const coll=/^\/api\/collections\/([^/]+)\/records/.exec(pathname)?.[1]
   const items=coll==='rooms'?[{id:fixtureRoom,name:'測試房（不連正式資料）',owner:fakeOwn.id}]:
     coll==='room_members'?rows:coll==='room_players'?plist:[]
   return json({items,page:1,totalPages:1})
  })
  await pg.goto(origin)
  assert.equal(await pg.locator('#profileAvatarButton').getAttribute('hidden'),'')
  assert.equal(await pg.locator('.account-avatar-dialog').count(),0)
  await pg.locator('#authEmail').fill(fakeOwn.email)
  await pg.locator('#authPassword').fill('offline-fixture-password')
  await pg.locator('#authSubmitBtn').tap()
  const dlg=pg.locator('.account-avatar-dialog[open]')
  await dlg.waitFor()
  assert.equal(await pg.locator('#home > .hero').count(),0)
  assert.equal(await pg.locator('#home > .card').first().locator('h2').textContent(),'個人戰績')
  assert.equal(await pg.locator('link[rel="apple-touch-icon"]').getAttribute('href'),'/icons/mahjong-animals-180.png')
  assert.equal(await writes.length,0,'first login should not auto assign')
  await dlg.getByText('稍後再選').tap()
  await dlg.waitFor({state:'detached'})
  assert.equal(writes.length,0)
  await pg.locator('#profileAvatarButton').tap()
  const frame=pg.frameLocator('.account-avatar-dialog iframe')
  const options=frame.locator('.picks button')
  const select=label=>frame.getByRole('button',{name:label,exact:true}).tap()
  await options.first().waitFor()
  assert.equal(await options.count(),24)
  assert.equal(await frame.getByRole('button',{name:/^(男生|女生|髮型|膚色|髮色)$/}).count(),0)
  await select('小馬')
  await frame.locator('[data-slot="2"]').tap()
  assert.equal(await options.count(),9)
  await select('嚎啕大哭')
  const exactCry=key=>frame.locator('.portrait').evaluate(async (canvas,key)=>{
   const art=new Image();art.src='./'+key+'-cry.webp';await art.decode()
   const ref=document.createElement('canvas');ref.width=ref.height=360
   const ctx=ref.getContext('2d');ctx.drawImage(art,0,0,360,360)
   const actual=canvas.getContext('2d').getImageData(0,0,360,360).data
   return ctx.getImageData(0,0,360,360).data.every((v,i)=>v===actual[i])
  },key)
  assert(await exactCry('pony'),'must preserve the approved pony cry artwork')
  assert(await frame.locator('body').evaluate(el=>el.scrollWidth<=innerWidth))
  if(preview){
   await frame.locator('[data-slot="4"]').tap()
   assert.equal(await options.count(),15)
   await select('月光竹林')
   assert.equal(await exactCry('pony'),false)
   assert.equal(await frame.locator('.portrait').evaluate(()=>look[4]),14)
   const bamboo=await frame.locator('.portrait').evaluate(canvas=>canvas.toDataURL())
   await select('麻將樂園')
   assert.notEqual(await frame.locator('.portrait').evaluate(canvas=>canvas.toDataURL()),bamboo)
   await select('薰衣草')
   await frame.locator('[data-slot="2"]').tap()
   await select('微笑')
  }
  const save=frame.locator('#save')
  if(preview){
   assert.equal(await save.textContent(),'試用這個頭像')
   await save.tap()
   await dlg.waitFor({state:'detached'})
   assert.equal(writes.length,0)
   assert.match(await pg.locator('#profileAvatarButton img').getAttribute('src'),/^blob:/)
   await pg.locator('#profileAvatarButton').tap()
   assert.match(await pg.locator('iframe').getAttribute('src'),/look=3-0-0-0-0-0-0/)
   await verifyAnimals(pg,frame,writes,()=>dlg.waitFor({state:'detached'}))
   await pg.locator('.account-avatar-dialog [type=button]').first().tap()
   assert.deepEqual(errors,[])
   return
  }
  await save.tap()
  await frame.locator('#msg').filter({hasText:'模擬連線中斷'}).waitFor()
  assert.equal(await save.isEnabled(),true)
  await save.tap()
  await dlg.waitFor({state:'detached'})
  assert.equal(writes.length,2)
  assert.equal(writes[1].headers.authorization,'Bearer fixture-token')
  assert.match(writes[1].headers['content-type'],/^multipart\/form-data; boundary=/)
  assert.match(writes[1].body.toString('latin1'),/name="avatar"; filename="lookv23070000\.png"/)
  assert(writes[1].body.includes(Buffer.from([137,80,78,71,13,10,26,10])),'PWA uploads real PNG bytes')
  await pg.locator('#profileAvatarButton img').waitFor()
  const another=await context.newPage()
  // Simulate another tab returning from an auth refresh on the same test backend.
  await another.goto(origin)
  await another.locator('#profileAvatarButton img').waitFor()
  assert.equal(await another.locator('.account-avatar-dialog').count(),0)
  await another.close()
  await pg.locator('#profileAvatarButton').tap()
  assert.match(await pg.locator('iframe').getAttribute('src'),/look=3-0-7-0-0-0-0/)
  await pg.locator('.account-avatar-dialog [type=button]').first().tap()
  await dlg.waitFor({state:'detached'})
  await pg.evaluate(async ({id,peer})=>{
   currentRoomId=id
   v152LastRankingRows=[{name:peer.display_name,sessions:1,net:300}]
   v152RenderRanking()
   if(document.querySelector('#roomRanking .avatar-player-circle img'))throw Error('portrait shown before membership data')
   await syncCurrentRoomMembers()
  },{id:fixtureRoom,peer})
  assert.equal(await pg.locator('#roomRanking .avatar-player-text').textContent(),peer.display_name)
  assert.match(await pg.locator('#roomRanking .avatar-player-image').getAttribute('src'),/test-peer/)
  const picker=await pg.evaluate(({plist})=>{
   P=plist.map(p=>p.display_name)
   randomSeats()
   const drawn=document.querySelectorAll('#seatResult .seat-line .avatar-player-circle').length
   startManualSeats()
   for(const [i,p] of P.entries())changeManualSeat(i,p)
   const selected=[...document.querySelectorAll('#seatResult .manual-seat-select')].map(el=>el.value)
   const avatars=document.querySelectorAll('#seatResult .manual-seat-avatar-summary .avatar-player-circle').length
   const portraits=document.querySelectorAll('#seatResult .manual-seat-avatar-summary img').length
   return {drawn,selected,avatars,portraits}
  },{plist})
  assert.deepEqual(picker,{drawn:4,selected:plist.map(p=>p.display_name),avatars:4,portraits:2})
  assert.equal(await pg.locator('#roomMembers .room-member-avatar img').count(),2)
  assert.equal(await pg.locator('#roomMembers .room-member-row').filter({hasText:guest.display_name}).locator('img').count(),0)
  const board=await pg.evaluate(({plist,fixtureRoom})=>{
   P=plist.map(p=>p.display_name);seats=[...P];recorderPlayer=P[0];dealer=P[1]
   balances=Object.fromEntries(P.map((p,i)=>[p,i===0?300:-100]));selectedStake='100/20';currentRule=stakeRules[selectedStake]
   const source=()=>Object.fromEntries(plist.map(p=>[p.id,p]))
   const scorer=gameSeatCardsHtml(P,true)
   v32ViewingSessionId='fixture-session';liveViewerMode=true
   mahjongAvatars.rememberLiveSeats({id:v32ViewingSessionId,room:fixtureRoom,players:plist.map(p=>p.id)},source(),plist)
   return [scorer,v32ViewerStatsHtml(false),v32ViewerStatsHtml(true)]
  },{plist,fixtureRoom})
  for(const html of board){
   assert.equal((html.match(/avatar-player-image/g)||[]).length,2)
   assert.equal((html.match(/avatar-player-circle/g)||[]).length,4)
   assert.match(html,/\/api\/files\/users\/test-user\/lookv23070000_sample\.png/)
   assert.match(html,/\/api\/files\/users\/test-peer\/lookv23070000_sample\.png/)
   assert.match(html,/臨時訪客/)
   assert.match(html,/尚未選擇/)
   assert.match(html,/300/)
  }
  for(const [i,markup] of board.entries()){
   await pg.setViewportSize(i===2?{width:844,height:390}:{width:390,height:844})
   const fit=await pg.evaluate(async ({i,markup})=>{
    const game=document.querySelector('#game')
    for(const el of document.querySelectorAll('section'))el.classList.toggle('hidden',el!==game)
    game.classList.toggle('live-viewer-mode',i!==0)
    game.classList.toggle('projection-mode',i===2)
    const target=document.querySelector(i===0?'#seatPicker':'#playerStats')
    target.innerHTML=markup
    await new Promise(requestAnimationFrame)
    const names=[...target.querySelectorAll('.avatar-player-name')]
    const boxes=names.map(label=>{
     const circle=label.querySelector('.avatar-player-circle'),text=label.querySelector('.avatar-player-text')
     const a=circle.getBoundingClientRect(),b=text.getBoundingClientRect(),card=label.closest('.player-card,.viewer-player-card').getBoundingClientRect()
     return {width:a.width,height:a.height,text:b.width,gap:b.left-a.right,spill:b.right-card.right}
    })
    const bad=target.querySelector('.avatar-player-circle img')
    const circle=bad.parentElement
    bad.dispatchEvent(new Event('error'))
    return {boxes,fallback:!circle.querySelector('img')&&!!circle.querySelector('.avatar-player-initial').textContent}
   },{i,markup})
   assert.equal(fit.boxes.length,4)
   assert.ok(fit.boxes.every(b=>b.width>=12&&b.height>=12&&b.text>4&&b.gap>=0&&b.spill<=1),JSON.stringify({i,...fit}))
   assert.equal(fit.fallback,true)
  }
  // A directory collision or an unavailable portrait read cannot attach a different user's portrait.
  const ambiguous=await pg.evaluate(({rows,plist,fixtureRoom,peerAvatar})=>{
   const duplicate={...plist[2],display_name:plist[1].display_name}
   mahjongAvatars.rememberRoom(fixtureRoom,pbAuth.record.id,rows,[...plist,duplicate],[{id:plist[1].user,avatar:peerAvatar}])
   const wrongUser=mahjongAvatars.seat(plist[1].display_name,false)
   mahjongAvatars.rememberRoom(fixtureRoom,pbAuth.record.id,rows,plist,[])
   return [wrongUser,mahjongAvatars.seat(plist[1].display_name,false)]
  },{rows,plist,fixtureRoom,peerAvatar})
  assert.deepEqual(ambiguous,['',''])
  assert.deepEqual(blockedUnexpected,[])
  assert.deepEqual(errors,[])
 }finally{await context.close()}
}

async function main(){
 const engines=[[chromium,process.env.MAHJONG_CHROMIUM_EXECUTABLE]]
 if(existsSync(webkit.executablePath()))engines.push([webkit,undefined])
 for(const [engine,executablePath] of engines){
  const browser=await engine.launch(executablePath?{executablePath,args:['--no-sandbox']}:{})
  try{
   await run(browser,false);await run(browser,true)
   console.log(engine.name()+': all 24 animals and thumbnails, preview saves, login/skip, retry, refresh, room/score/viewer and guest isolation pass')
  }finally{await browser.close()}
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})
