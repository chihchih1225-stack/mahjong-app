const assert=require('node:assert/strict')
const vm=require('node:vm')
const html=require('node:fs').readFileSync('index.html','utf8')
const ctx=vm.createContext({console,assert,playerNameHtml:String,canonicalPlayerName:n=>n,escapeHtml:String,money:n=>String(n),
  roomSessions:()=>ctx.history,aggregateSessions:()=>ctx.rows,v187ShuffleSeats:a=>[...a]})
const names=['v117LevelInfo','v117BuildXpMap','v117SessionXp','v117AllTimeXpMap','v118MapWithout','v118XpRowsForIds','sessionNets','roomHonors','nextTickerHonor','eveningHonorsHtml','getRoundName','v187HandBalanceSnapshot','badgeHtml']
const declarations=names.map(name=>{
  const start=html.indexOf('function '+name+'(')
  assert.ok(start>=0,name)
  return html.slice(start,html.indexOf('\n}',start)+2)
})
vm.runInContext([
  html.match(/const growthTitles=.+/)[0],
  html.match(/const v117XpPatterns=.+/)[0],
  html.match(/let tickerHonorHistory=.+/)[0],
  ...declarations
].join('\n'),ctx)
ctx.currentRoomId='room'
ctx.P=['A','B','C','D']
ctx.rows=[{name:'A',sessions:2,selfdraws:2},{name:'Z',sessions:2,selfdraws:2}]
const last={result:'自摸',winner:'A',dealer:'B',repeats:2,round:'北4',balancesAfter:{A:60,B:20,C:-40,D:-40},changes:{A:180,B:-60,C:-60,D:-60}}
ctx.history=[{id:'one',players:ctx.P,hands:[...Array.from({length:15},(_,roundIndex)=>({roundIndex,result:'流局'})),last]}]
const run=code=>vm.runInContext(code,ctx)
assert.deepEqual(Array.from(run('[0,40,90,99,100,180,200].map(n=>v117LevelInfo(n).toNext)')),[100,60,10,1,100,20,100])
assert.equal(run("v117BuildXpMap([...history,{players:P,hands:[]},{mode:'final',players:P,nets:{A:-10,B:10}}]).A.sessions"),2)
const detailed={id:'xp-1',roomId:'room',players:ctx.P,nets:{A:50,B:50,C:-70,D:-30},xpRecorderName:'A',hands:[
  {result:'自摸',winner:'A',patterns:['MIGI','混一色']},
  {result:'自摸',winner:'A',patterns:['小三元']},
  {result:'胡牌',winner:'A',discarder:'B'},
  {result:'胡牌',winner:'A',discarder:'B'},
  {result:'胡牌',winner:'B',discarder:'C'}
]}
const final={id:'xp-2',roomId:'room',players:ctx.P,nets:{A:0,B:0,C:0,D:0},mode:'final',hands:[]}
ctx.appData={sessions:[detailed,final,{...detailed},{...detailed,id:'practice',mode:'practice'},{...detailed,id:'active',status:'active'}]}
assert.equal(run('v117AllTimeXpMap().A.xp'),130)
assert.equal(run('v117AllTimeXpMap().A.level'),2)
assert.equal(run('v117AllTimeXpMap().A.sessions'),2)
assert.equal(run("v117SessionXp(appData.sessions[0]).get('A').result.cap"),-26)
assert.equal(run("v117SessionXp(appData.sessions[0]).get('B').result.defense"),0)
assert.equal(run("v117SessionXp(appData.sessions[0]).get('C').result.defense"),6)
assert.equal(run("v117SessionXp(appData.sessions[0]).get('B').result.first"),8)
assert.equal(run("v117SessionXp(appData.sessions[1]).get('A').result.defense"),0)
assert.equal(run("v117SessionXp({...appData.sessions[0],xpHandsComplete:false}).get('A').result.defense"),0)
assert.equal(run("v117SessionXp({...appData.sessions[0],nets:{A:50}}).get('A').result.first"),0)
assert.equal(run("v118XpRowsForIds(['xp-1'],['A'])[0].gain"),90)
assert.equal(run("Object.values(v118XpRowsForIds(['xp-1','xp-2'],['A'])[0].lines).reduce((a,b)=>a+b,0)"),130)
assert.match(run('nextTickerHonor()'),/A 並列「自摸王」/)
assert.equal(run('nextTickerHonor()'),'')
assert.match(run('badgeHtml(rows,history)'),/A・Z/)
ctx.P=['Q']
assert.equal(run('nextTickerHonor()'),'')
const awards=run('eveningHonorsHtml(history)')
for(const title of ['海底翻身','莊家釘子戶','一胡定江山','牌桌定海神針'])assert.ok(awards.includes(title))
assert.equal(run("eveningHonorsHtml([{mode:'final',hands:[]}])"),'')
console.log('PASS growth thresholds, historical participation, tied and off-table honors, rotation and four evening awards')
