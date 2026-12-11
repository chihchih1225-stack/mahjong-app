const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const html=fs.readFileSync(process.argv[2]||'index.html','utf8')
const elements={profileNameDisplay:{},myCareerStats:{},roomList:{}}
const nodes=id=>elements[id]
const yyyyMm=new Date().toISOString().slice(0,7)
const makeSession=(id,roomId,net,hands=[])=>({
  id,roomId,createdAt:yyyyMm+'-01T12:00:00Z',
  players:['測試玩家','測試對手'],nets:{測試玩家:net,測試對手:-net},hands
})
const main={id:'main',name:'主要房間'}
const duplicate={id:'duplicate',name:'誤建房間'}
const other={id:'other',name:'另一個有效房間'}
const history=[
  makeSession('correct','main',1800,[{result:'自摸',winner:'測試玩家'}]),
  makeSession('earlier','main',4430),
  makeSession('duplicate-copy','duplicate',1800,[{result:'自摸',winner:'測試玩家'}]),
  makeSession('other-existing','other',-700)
]
const realDate=Date
class TestDate extends realDate {
  constructor(...args){ super(...(args.length?args:[yyyyMm+'-15T12:00:00Z'])) }
}
let goalNet
let remoteRooms
let syncError
const appData={profile:{name:'測試玩家'},rooms:[main,duplicate],sessions:history.slice(0,3)}
const ctx=vm.createContext({
  Date:TestDate,appData,pbAuth:{token:'synthetic'},renderResumeGameCard:()=>{},
  ensureAppData:()=>{},persistAppData:()=>{},accountDisplayName:()=>'',renderAccountHeader:()=>{},
  renderMyGoal:net=>{goalNet=net},document:{getElementById:nodes},
  pbAllRecords:async()=>{if(syncError)throw syncError;return remoteRooms},
  console:{error:()=>{}},v139CanonicalLegacyRoomPlayerId:()=>''
})
const bind=name=>{
  const start=html.search(new RegExp('^(?:async )?function '+name+'\\(', 'm'))
  assert.ok(start>=0,name)
  const oneLine=html.indexOf('\n',start)
  const end=html.slice(start,oneLine).trimEnd().endsWith('}')
    ? oneLine : html.indexOf('\n}',start)+2
  assert.ok(end>start,name)
  return html.slice(start,end)
}
vm.runInContext(['canonicalPlayerName','sessionNets','money','aggregateSessions',
  'syncRoomsFromPocketBase','roomSessions','renderHomeDashboard'].map(bind).join('\n'),ctx)
const run=source=>vm.runInContext(source,ctx)
const stats=()=>Object.fromEntries([...elements.myCareerStats.innerHTML.matchAll(/class="k">([^<]+)<\/div><div class="v">([^<]+)</g)].map(m=>[m[1],m[2]]))
;(async()=>{
  run('renderHomeDashboard()')
  assert.equal(stats()['累積輸贏'],'+$8,030','both rooms still visible before successful sync')
  syncError=new Error('network unavailable')
  await run('syncRoomsFromPocketBase()')
  run('renderHomeDashboard()')
  assert.equal(goalNet,8030,'failed refresh must keep the previous room list')

  syncError=null
  remoteRooms=[main]
  const before=JSON.stringify(appData.sessions)
  await run('syncRoomsFromPocketBase()')
  assert.equal(stats()['累積輸贏'],'+$6,230','removed room is not part of the homepage total')
  assert.equal(stats()['本月輸贏'],'+$6,230')
  assert.equal(stats()['累積將數'],'2 將')
  assert.equal(stats()['胡牌 / 自摸'],'1 / 1')
  assert.equal(goalNet,6230)
  assert.match(elements.roomList.innerHTML,/主要房間.*我的戰績 \+\$6,230/)
  assert.doesNotMatch(elements.roomList.innerHTML,/誤建房間/)
  assert.equal(JSON.stringify(appData.sessions),before,'history and correct room data are not mutated')

  appData.sessions.push(history[3])
  remoteRooms=[main,other]
  await run('syncRoomsFromPocketBase()')
  assert.equal(goalNet,5530,'all available rooms count, including negative balances')
  assert.equal(stats()['累積將數'],'3 將')
  assert.equal(stats()['最慘單將'],'-$700')
  remoteRooms=[]
  await run('syncRoomsFromPocketBase()')
  assert.equal(goalNet,0,'an empty room list excludes all stale sessions')
  assert.equal(stats()['累積將數'],'0 將')
  assert.equal(appData.sessions.length,4)
  console.log('PASS homepage career stats follow the synced room list without modifying history')
})().catch(error=>{console.error(error);process.exitCode=1})
