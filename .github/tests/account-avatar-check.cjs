// Use an isolated browser fixture. Never send logins, file writes or test records to PocketBase.
const assert=require('node:assert/strict')
const {readFileSync,existsSync}=require('node:fs')
const {chromium,webkit,devices}=require('playwright')
require('../../avatar/look.js')
const {fromFile,toFile,valid}=globalThis.mahjongAvatarLook
assert.deepEqual(fromFile('lookv2c070d00_q42x.png'),[12,0,7,0,13,0,0])
assert.deepEqual(fromFile('look0472301_k6.png'),[0,4,7,0,3,0,1])
assert.equal(toFile([12,0,7,0,13,0,0]),'lookv2c070d00.png')
assert.equal(valid([12,0,7,1,13,0,0]),false)
assert.equal(fromFile('lookv2f070d00_bad.png'),null)

const fakeOwn={id:'test-user',name:'測試會員',email:'tester@example.test',avatar:''}
const fixtureRoom='fixture-room',guest={id:'player-guest',room:fixtureRoom,display_name:'臨時訪客',player_type:'guest',user:''}
const own={id:'player-own',room:fixtureRoom,display_name:fakeOwn.name,player_type:'member',user:fakeOwn.id}
const peer={id:'player-peer',room:fixtureRoom,display_name:'另位會員',player_type:'member',user:'test-peer'}
const unselected={id:'player-unselected',room:fixtureRoom,display_name:'尚未選擇',player_type:'member',user:'test-none'}
const peerAvatar='lookv23070000_sample.png'
const rows=[{id:'member-own',user:fakeOwn.id,nickname:fakeOwn.name,role:'owner'},
 {id:'member-peer',user:peer.user,nickname:peer.display_name,role:'member',expand:{user:{id:peer.user,avatar:peerAvatar}}},
 {id:'member-none',user:unselected.user,nickname:unselected.display_name,role:'member'}]
const plist=[own,peer,guest,unselected]

async function verifyHairOptions(pg,frame,writes,close){
  const options=frame.locator('.picks button')
  // Verify the lower front-lock pixels for each atlas expression, even on a
  // different skin / hair colour. Before the fix there are no pixels here.
  const missing=await frame.locator('.portrait').evaluate(()=>{
   const failures=[]
   for(const hair of [4,5,8])for(let expr=0;expr<9;expr++)for(const [skin,color] of [[0,0],[8,6]]){
    const tile=portraitTile(0,hair,expr,skin,color)
    const pixels=tile.getContext('2d').getImageData(0,200,256,9).data
    for(const [left,right] of [[40,104],[166,230]]){
     let solid=0
     for(let y=0;y<9;y++)for(let x=left;x<right;x++){
      if(pixels[(y*256+x)*4+3]>140)solid++
     }
     if(solid<22)failures.push({hair,expr,skin,color,left,solid})
    }
   }
   return failures
  })
  assert.deepEqual(missing,[])
  const expressionCheck=await frame.locator('.portrait').evaluate(()=>{
   const failures=[]
   for(const hair of [0,1,2,3,5,6,7,8])for(const [skin,color] of [[0,0],[7,1]]){
    const base=portraitTile(0,hair,7,skin,color)
    const cry=cryingGirl(base,hair,skin,color)
    const data=canvas=>canvas.getContext('2d').getImageData(0,0,256,256).data
    const a=data(base),b=data(cry)
    let eyeChanges=0,mouthChanges=0
    for(let i=0;i<a.length;i+=4){
     if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3])continue
     const y=i/1024
     if(y<70||y>168||a[i+3]!==b[i+3]){failures.push({hair,skin,y});break}
     if(y<115)eyeChanges++
     if(y>=119)mouthChanges++
    }
    if(eyeChanges<400||mouthChanges<300)failures.push({hair,skin,eyeChanges,mouthChanges})
   }
   // Verify both sides of the join using the unbacked compositor. A
   // background colour would hide an actual hole in the neck or collar.
   for(let role=0;role<2;role++)for(let hair=0;hair<9;hair++)for(let expr=0;expr<9;expr++)for(const skin of [0,6]){
    const tile=portraitTile(role,hair,expr,skin,0)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=256
    const c=canvas.getContext('2d');c.scale(2.56,2.56);paintHoodie(c,tile,role,hair)
    const seam=collarRows[role][hair]
    const skinAbove=c.getImageData(123,seam-6,10,3).data
    const fabricBelow=c.getImageData(123,seam+6,10,4).data
    const solid=buffer=>buffer.every((v,i)=>i%4!==3||v>245)
    const counts=(buffer,isMatch)=>{
     let count=0
     for(let i=0;i<buffer.length;i+=4)if(isMatch(buffer[i],buffer[i+1],buffer[i+2]))count++
     return count
    }
    if(!solid(skinAbove)||!solid(fabricBelow))failures.push({role,hair,expr,skin,neckGap:true})
    if(counts(skinAbove,(r,g,b)=>r>g+7&&r>b+10)<24)failures.push({role,hair,expr,skin,skinMissing:true})
    if(counts(fabricBelow,(r,g,b)=>g>r+7&&b>r+7)<36)failures.push({role,hair,expr,skin,fabricMissing:true})
   }
   return failures
  })
  assert.deepEqual(expressionCheck,[])
  const visualProbes=await frame.locator('.portrait').evaluate(()=>{
   const silhouette=(role,hair)=>{
    const tile=portraitTile(role,hair,0,0,0)
    return tile.getContext('2d').getImageData(0,0,256,126).data
   }
   const separation=[0,1].map(role=>{
    const old= silhouette(role,role===0?0:3), replacement=silhouette(role,7)
    let changed=0
    for(let i=3;i<old.length;i+=4)if((old[i]>128)!==(replacement[i]>128))changed++
    return changed
   })
   return {separation}
  })
  assert(visualProbes.separation.every(count=>count>1300),'replacement hairstyles need distinct silhouettes')
  const distinct=new Set()
  for(let role=0;role<2;role++)for(let hair=0;hair<9;hair++){
   await frame.locator('[data-slot="0"]').click()
   await options.nth(role).click()
   await frame.locator('[data-slot="2"]').click()
   await options.first().click()
   await frame.locator('[data-slot="1"]').click()
   assert.equal(await options.count(),9)
   if(hair===7){
    assert.equal((await options.nth(7).textContent()).trim(),role===0?'精靈短髮':'武士髮髻')
    assert.equal(await frame.getByRole('button',{name:role===0?'法式鮑伯':'後梳油頭',exact:true}).count(),0)
   }
   await options.nth(hair).click()
   if(role===0){
    await frame.locator('[data-slot="2"]').click()
    await frame.getByRole('button',{name:'嚎啕大哭',exact:true}).click()
   }
   const portrait=await frame.locator('.portrait').evaluate(canvas=>{
    const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data
    const identical=(a,b)=>a.every((v,i)=>v===b[i])
    const selected=document.querySelector('.picks [aria-pressed="true"] canvas')
    const seat=document.querySelector('.seat canvas')
    for(const shown of [selected,seat]){
     const control=document.createElement('canvas')
     control.width=shown.width;control.height=shown.height
     paint(control,look)
     if(!identical(rgba(control),rgba(shown)))throw new Error('Inconsistent avatar thumbnail')
    }
    return canvas.toDataURL()
   })
   assert(!distinct.has(portrait),'hair options should be distinct')
   distinct.add(portrait)
   await frame.locator('#save').click()
   await close()
   const saved=await pg.locator('#profileAvatarButton img').evaluate(async img=>{
    const blob=await (await fetch(img.src)).blob()
    return await new Promise((resolve,reject)=>{
     const reader=new FileReader();reader.onload=()=>resolve(reader.result)
     reader.onerror=reject;reader.readAsDataURL(blob)
    })
   })
   assert.equal(saved,portrait,'the main account display must use the editor output unchanged')
   assert.equal(writes.length,0)
   await pg.locator('#profileAvatarButton').click()
   await options.first().waitFor()
   assert.match(await pg.locator('.account-avatar-dialog iframe').getAttribute('src'),new RegExp('look='+role+'-'+hair+'-'+(role===0?7:0)+'-0-0-0-0'))
  }
  assert.equal(distinct.size,18)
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
    if(!/^(index\.html|avatar\/[\w.-]+)$/.test(file))return route.abort()
    const suffix=file.split('.').pop()
    return route.fulfill({status:200,contentType:{html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css',webp:'image/webp'}[suffix],body:readFileSync(file)})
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
   if(pathname.startsWith('/api/files/users/'))return route.fulfill({status:200,headers:cors,contentType:'image/webp',body:readFileSync('avatar/boy-cry.webp')})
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
  assert.equal(await writes.length,0,'first login should not auto assign')
  await dlg.getByText('稍後再選').tap()
  await dlg.waitFor({state:'detached'})
  assert.equal(writes.length,0)
  await pg.locator('#profileAvatarButton').tap()
  const frame=pg.frameLocator('.account-avatar-dialog iframe')
  const options=frame.locator('.picks button')
  const select=label=>frame.getByRole('button',{name:label,exact:true}).tap()
  await options.first().waitFor()
  assert.equal(await options.count(),13)
  await select('男生')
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
  assert(await exactCry('boy'),'must preserve the approved original cry art for the default boy look')
  assert(await frame.locator('body').evaluate(el=>el.scrollWidth<=innerWidth))
  if(preview){
   await frame.locator('[data-slot="0"]').tap()
   await select('女生')
   await frame.locator('[data-slot="1"]').tap()
   assert.equal(await options.count(),9)
   await select('長直髮')
   assert(await exactCry('girl'))
   await frame.locator('[data-slot="0"]').tap()
   await select('小馬')
   assert(await exactCry('pony'))
   assert.equal(await frame.locator('[data-slot="1"]').isVisible(),false)
   await frame.locator('[data-slot="4"]').tap()
   assert.equal(await options.count(),14)
   await select('麻將樂園')
   assert.equal(await exactCry('pony'),false)
   await select('薰衣草')
   await frame.locator('[data-slot="0"]').tap()
   await select('男生')
   await frame.locator('[data-slot="1"]').tap()
   await select('俐落平頭')
  }
  const save=frame.locator('#save')
  if(preview){
   assert.equal(await save.textContent(),'試用這個頭像')
   await save.tap()
   await dlg.waitFor({state:'detached'})
   assert.equal(writes.length,0)
   assert.match(await pg.locator('#profileAvatarButton img').getAttribute('src'),/^blob:/)
   await pg.locator('#profileAvatarButton').tap()
   assert.match(await pg.locator('iframe').getAttribute('src'),/look=1-0-7-0-0-0-0/)
   await verifyHairOptions(pg,frame,writes,()=>dlg.waitFor({state:'detached'}))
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
  assert.match(writes[1].body.toString('latin1'),/name="avatar"; filename="lookv21070000\.png"/)
  assert(writes[1].body.includes(Buffer.from([137,80,78,71,13,10,26,10])),'PWA uploads real PNG bytes')
  await pg.locator('#profileAvatarButton img').waitFor()
  const another=await context.newPage()
  // Simulate another tab returning from an auth refresh on the same test backend.
  await another.goto(origin)
  await another.locator('#profileAvatarButton img').waitFor()
  assert.equal(await another.locator('.account-avatar-dialog').count(),0)
  await another.close()
  await pg.locator('#profileAvatarButton').tap()
  assert.match(await pg.locator('iframe').getAttribute('src'),/look=1-0-7-0-0-0-0/)
  await pg.locator('.account-avatar-dialog [type=button]').first().tap()
  await dlg.waitFor({state:'detached'})
  await pg.evaluate(async id=>{currentRoomId=id;await syncCurrentRoomMembers()},fixtureRoom)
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
   assert.equal((html.match(/seat-avatar-image/g)||[]).length,2)
   assert.match(html,/臨時訪客/)
   assert.match(html,/尚未選擇/)
   assert.match(html,/300/)
  }
  // A directory collision or a denied expansion cannot attach a different user's portrait.
  const ambiguous=await pg.evaluate(({rows,plist,fixtureRoom})=>{
   const duplicate={...plist[2],display_name:plist[1].display_name}
   mahjongAvatars.rememberRoom(fixtureRoom,pbAuth.record.id,rows,[...plist,duplicate])
   const wrongUser=mahjongAvatars.seat(plist[1].display_name,false)
   mahjongAvatars.rememberRoom(fixtureRoom,pbAuth.record.id,rows.map(row=>({...row,expand:undefined})),plist)
   return [wrongUser,mahjongAvatars.seat(plist[1].display_name,false)]
  },{rows,plist,fixtureRoom})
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
   console.log(engine.name()+': all 18 hair options and thumbnails, preview saves, login/skip, retry, refresh, room/score/viewer and guest isolation pass')
  }finally{await browser.close()}
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})
