(()=>{
'use strict';
// Browser-side room API adapter; token is NEVER placed in a URL.
// The calling application must provide its existing authenticated PB token.
function createPracticeRoomClient({roomId,memberToken,fetchImpl=fetch}={}){
 if(typeof roomId!=='string'||!/^[A-Za-z0-9_]{1,64}$/.test(roomId))throw Error('invalid_room_id');
 if(typeof memberToken!=='string'||!memberToken||memberToken.length>4096)throw Error('member_token_required');
 if(typeof fetchImpl!=='function')throw Error('fetch_required');
 const prefix=`/practice-api/rooms/${encodeURIComponent(roomId)}`;
 const endpoints=new Set(['join','ready','match/ready','snapshot','action','sync','bots','leave','heartbeat','abort/propose','abort/vote','abort/reset','settlement/propose','settlement/vote','settlement/apply','draw/propose','draw/vote','draw/apply']);
 return Object.freeze({
  roomId,
  async request(endpoint,payload={}){
   if(!endpoints.has(endpoint))throw Error('unknown_practice_endpoint');
   if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('invalid_payload');
   // Credentials and room identity always come from the trusted integration layer.
   const {memberToken:_ignored,roomId:_ignoredRoom,...rest}=payload;
   const response=await fetchImpl(`${prefix}/${endpoint}`,{
    method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({...rest,roomId,memberToken})
   });
   let result;try{result=await response.json();}catch{throw Error('invalid_server_response');}
   if(!response.ok){const error=new Error(result?.message||result?.error||'practice_request_failed');error.status=response.status;error.code=result?.error;throw error;}
   return result;
  }
 });
}

// Same-origin preview bridge. The host PWA must set credentials in this tab;
// never accept credentials from URL, postMessage, or a room-name input.
const ROOM_SESSION_KEY='mahjong-practice-room-context-v1';
function storePracticeRoomContext(storage,{roomId,memberToken}){
 const client=createPracticeRoomClient({roomId,memberToken,fetchImpl:async()=>{throw Error('not_used')}});
 storage.setItem(ROOM_SESSION_KEY,JSON.stringify({roomId:client.roomId,memberToken}));
 return client.roomId;
}
function loadPracticeRoomContext(storage,{fetchImpl=fetch}={}){
 let raw;try{raw=JSON.parse(storage.getItem(ROOM_SESSION_KEY)||'null');}catch{throw Error('invalid_room_context');}
 if(!raw||typeof raw!=='object')throw Error('room_context_required');
 return createPracticeRoomClient({roomId:raw.roomId,memberToken:raw.memberToken,fetchImpl});
}
function clearPracticeRoomContext(storage){storage.removeItem(ROOM_SESSION_KEY);}

// Distinguish a revoked/expired member from temporary network failures.
function isMembershipDenied(error){
 return error?.status===401||error?.status===403||['not_room_member','member_verification_failed','member_token_required','member_identity_mismatch'].includes(error?.code);
}
function stopRevokedMobileSession({error,storage,seatKey,contextKey}){
 if(!isMembershipDenied(error))return false;
 storage.removeItem(seatKey);
 storage.removeItem(contextKey);
 return true;
}
// Landscape practice table UI. Credentials remain in this tab's sessionStorage.
const $=id=>document.getElementById(id);
let noticeTimer;
const notice=(s,error=false)=>{
 const el=$('notice');el.textContent=s;el.className='status'+(error?' error':'');
 clearTimeout(noticeTimer);
 if(s&&document.body.classList.contains('playing'))noticeTimer=setTimeout(()=>{el.textContent='';},3200);
};
let key='mahjong-practice-poc-seat-v1';
let roomContext=null;
let practiceRoomClient=null;
const PLAY_ROOM='i2bsu1nrsyxbmmn';
const PLAY_HANDOFF='mahjong-practice-pilot-handoff-v1';
function getRoomSession(){
 let raw;
 try{raw=sessionStorage.getItem(ROOM_SESSION_KEY);}catch{}
 if(raw!==null&&raw!==undefined){
  const data=JSON.parse(raw);
  if(data?.roomId!==PLAY_ROOM)throw Error('請從「場主的主場！」進入練習桌。');
  return data;
 }
 const handoff=JSON.parse(localStorage.getItem(PLAY_HANDOFF)||'null');
 const auth=JSON.parse(localStorage.getItem('shuiYuZhengFengPocketBaseAuthV1')||'null');
 const age=Date.now()-handoff?.at;
 if(handoff?.roomId!==PLAY_ROOM||!handoff.userId||handoff.userId!==auth?.record?.id||
    !Number.isFinite(age)||age<0||age>300000||typeof auth.token!=='string'||!auth.token)
  throw Error('請返回「場主的主場！」，再點一次「進入練習桌」。');
 return {roomId:PLAY_ROOM,memberToken:auth.token,roomName:'場主的主場！'};
}
async function fetchPractice(path,options){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try {
  const response=await fetch(path,{...options,signal:controller.signal});
  const data=await response.text();
  return new Response(data,{status:response.status,headers:{'content-type':response.headers.get('content-type')||''}});
 }catch(e){
  if(controller.signal.aborted)throw Error('連線逾時，請再試一次。');
  throw Error('連不上練習桌，請再試一次。');
 }finally{clearTimeout(timer);}
}
async function loadRoomContext(){
 const data=getRoomSession();
 practiceRoomClient=createPracticeRoomClient({roomId:data.roomId,memberToken:data.memberToken,fetchImpl:fetchPractice});
 roomContext={roomId:practiceRoomClient.roomId,mode:'room-bound'};
 try{sessionStorage.setItem(ROOM_SESSION_KEY,JSON.stringify(data));}catch{}
 try{localStorage.removeItem(PLAY_HANDOFF);}catch{}
 $('roomHint').textContent=typeof data.roomName==='string'&&data.roomName?data.roomName.slice(0,64):'場主的主場！';
 $('lobbyRoomName').textContent=$('roomHint').textContent;
 $('tableModeHint').textContent='房間會員專用，不用邀請碼。';
 $('practiceTableBack')?.classList.remove('hidden');
}
let identity=null,view=null,busy=false,active=true,revoked=false,pollEpoch=0;
async function handleMembershipDenial(error){
 if(!practiceRoomClient)return false;
 if(!stopRevokedMobileSession({error,storage:sessionStorage,seatKey:key,contextKey:'mahjong-practice-room-context-v1'}))return false;
 active=false;revoked=true;pollEpoch++;identity=null;view=null;
 render({players:[],started:false,revision:0});$('joinPanel').classList.add('hidden');
 notice('會員資格已失效，請返回誰與爭鋒房間重新登入或確認成員資格。',true);
 return true;
}
function restoreSeatIdentity(){key=practiceRoomClient?`mahjong-practice-seat-${practiceRoomClient.roomId}-v1`:'mahjong-practice-poc-seat-v1';try{identity=JSON.parse(sessionStorage.getItem(key)||'null');}catch{try{sessionStorage.removeItem(key);}catch{}identity=null;}}
async function api(path,body){if(practiceRoomClient){try{return await practiceRoomClient.request(path.replace(/^\//,''),body);}catch(error){
 if((path==='/snapshot'||path==='/sync')&&identity&&identity.token===body?.token&&error.status===400&&error.message==='無權操作'){
  try{sessionStorage.removeItem(key);}catch{}
  pollEpoch++;identity=null;view=null;
  render({players:[],started:false,revision:0});
  const message='這個分頁的座位連線已失效，請點「接回原座位」。';
  notice(message,true);throw Error(message);
 }
 await handleMembershipDenial(error);throw error;
 }}const res=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await res.json();if(!res.ok)throw Error(data.message||data.error||'連線失敗');return data;}
const clear=(node)=>node.replaceChildren();
const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=String(value);if(cls)n.className=cls;return n;};
const winds=['東','南','西','北'];
const positions=['self','right','opposite','left'];
const relative=(seat,mine)=>positions[(seat-mine+4)%4];
const seatWind=(seat,dealer=0)=>winds[(seat-dealer+4)%4];
const tileLabel=t=>{const [s,n]=t.split(/(?=\d)/);return n?`${n}${s}`:t;};
const chinese=['','一','二','三','四','五','六','七','八','九'];
const pips=[
 [],[[50,50]],[[34,24],[66,76]],[[28,22],[50,50],[72,78]],
 [[26,25],[74,25],[26,75],[74,75]],
 [[23,19],[77,19],[50,50],[23,81],[77,81]],
 [[27,17],[73,17],[27,50],[73,50],[27,83],[73,83]],
 [[25,15],[50,15],[75,15],[28,43],[72,43],[28,79],[72,79]],
 [[22,15],[78,15],[22,38],[78,38],[22,62],[78,62],[22,85],[78,85]],
 [[20,16],[50,16],[80,16],[20,50],[50,50],[80,50],[20,84],[50,84],[80,84]]
];
let selectedTile=null,previousTable=null,frame=null,autoPassAttempt=null;
function makeTile(type,button=false,extra=''){
 const tile=text(button?'button':'span','','tile'+(extra?' '+extra:''));
 if(button)tile.type='button';
 tile.setAttribute('aria-label',tileLabel(type));
 const mark=text('span','','tile-mark');mark.setAttribute('aria-hidden','true');
 const parts=/^(萬|筒|索)([1-9])$/.exec(type);
 if(parts){
  const [,s,value]=parts,n=Number(value);
  if(s==='萬'){
   const glyph=text('span',chinese[n],'tile-wan');glyph.append(text('b','萬'));mark.append(glyph);
  }else if(s==='索'){
   const area=text('span','','bamboo-face'+(n===1?' single':''));
   const layout=n<=3?[n]:n===4?[2,2]:n===5?[2,1,2]:n===6?[3,3]:n===7?[2,3,2]:n===8?[3,2,3]:[3,3,3];
   for(const count of layout){
    const row=text('span','','bamboo-row');
    for(let i=0;i<count;i++)row.append(text('i','','bamboo-stem'));
    area.append(row);
   }
   const legend=text('span',value+'索','bamboo-legend');
   mark.classList.add('tile-bamboo');mark.append(area,legend);
  }else{
   const area=text('span','','pipboard'+(n===1?' single':''));
   for(const [[x,y],i] of pips[n].map((pair,i)=>[pair,i])){
    const colour=n===1||n===5&&i===2?'red':'';
    const pip=text('i','',colour);pip.style.left=`${x}%`;pip.style.top=`${y}%`;
    if(n>=7&&s==='筒')pip.style.width='27%';
    area.append(pip);
   }
   mark.append(area);
  }
 }else mark.append(text('b',type==='白'?'':type,'tile-honor'+(type==='中'?' red':type==='發'?' green':type==='白'?' white':'')));
 tile.append(mark);return tile;
}
function playerSeat(data){return data?.table?.mySeat??data?.mySeat??identity?.seat;}
const portraitPattern=/^https:\/\/api\.mahjongbattle\.app\/api\/files\/users\/[A-Za-z0-9_]{1,64}\/[A-Za-z0-9_.-]{1,160}\.(?:png|webp|jpe?g)$/i;
function appendPortrait(host,player,cls){
 if(typeof player?.portraitUrl!=='string'||!portraitPattern.test(player.portraitUrl))return;
 const img=text('img','',cls);img.alt='';img.decoding='async';img.referrerPolicy='no-referrer';
 img.addEventListener('error',()=>img.remove(),{once:true});img.src=player.portraitUrl;host.append(img);
}
function paintLobby(data){
 const root=$('players');
 const signature=JSON.stringify([data.randomSeating??false,identity?.seat,data.players.map(p=>[p.seat,p.name,p.ready,p.online,p.portraitUrl,p.computer])]);
 if(root.dataset.lobbyVersion===signature)return;
 root.dataset.lobbyVersion=signature;
 clear(root);
 const relativeSlots=['bottom','right','top','left'];
 for(let seat=0;seat<4;seat++){
  const x=data.players.find(p=>p.seat===seat),mine=seat===identity?.seat;
  const slot=data.randomSeating?relativeSlots[(seat-(identity?.seat??0)+4)%4]:relativeSlots[seat];
  const box=text('div','',`lobby-position lb-${slot}${x?' occupied':''}${mine?' mine':''}${x?.ready?' is-ready':''}${x?.computer?' computer':''}`);
  const name=x?`${x.name}${mine?'（你）':''}`:'等玩家';
  const state=x?.computer?'電腦 · 已準備':x?(x.online===false?'暫時離線':x.ready?'✓ 已準備':'尚未準備'):'空位';
  const portrait=text('span',x?.computer?'機':data.randomSeating?(x?Array.from(x.name)[0]:'＋'):winds[seat],'lobby-portrait');
  portrait.setAttribute('aria-hidden','true');
  appendPortrait(portrait,x,'');
  box.append(portrait,text('span',name,'lobby-player-name'),text('span',state,'lobby-player-status'));
  root.append(box);
 }
 const center=text('div','','lobby-center');center.setAttribute('aria-hidden','true');
 const tiles=text('span','','lobby-minitiles');tiles.append(...['東','發','中'].map(x=>text('i',x)));
 center.append(tiles,text('strong',data.randomSeating?'準備後抽位':'練習牌桌'));root.append(center);
}
function routeControls(gameOn){
 const target=$(gameOn?'tableToolActions':'lobbyTools');
 for(const id of ['reconnect','reset'])if($(id).parentNode!==target)target.append($(id));
}
let turnCueKey=null,turnCueDeadline=null;
function paintTurnCue(data){
 const cue=$('turnCue'), seconds=$('turnSeconds'), label=$('turnCueText');
 const g=data?.table;
 const discard=!!(identity&&g?.phase==='discard'&&!data.match?.finished&&data.abort?.status!=='aborted');
 const own=discard&&g.turn===g.mySeat;
 cue.classList.toggle('hidden',!g);
 cue.classList.toggle('is-own-turn',own);
 cue.classList.toggle('is-claim-turn',hasClaimAction(data));
 if(g){
  const who=own?'輪到你出牌':discard?`輪到 ${seatWind(g.turn,data.match?.dealer??0)}家 ${g.seats[g.turn]} 出牌`:currentTurnText(data);
  if(label.textContent!==who)label.textContent=who;
 }
 if(!own){turnCueKey=null;turnCueDeadline=null;seconds.hidden=true;return;}
 const key=[data.match?.handNumber,g.revision,g.turn].join(':');
 if(turnCueKey!==key){turnCueKey=key;turnCueDeadline=null;}
 if(Number.isFinite(data.discardRemainingMs)){
  const next=performance.now()+Math.max(0,data.discardRemainingMs);
  turnCueDeadline=turnCueDeadline===null?next:Math.min(turnCueDeadline,next);
 }
 tickTurnCue();
}
function tickTurnCue(){
 const seconds=$('turnSeconds');
 seconds.hidden=turnCueDeadline===null;
 if(seconds.hidden)return;
 const left=Math.ceil(Math.max(0,turnCueDeadline-performance.now())/1000);
 const label=left>0?`${left} 秒`:'自動出牌中';
 if(seconds.textContent!==label)seconds.textContent=label;
}
setInterval(tickTurnCue,100);
function render(data){
 const wasWaiting=view&&!view.started;
 view=data;
 const gameOn=!!(identity&&data.started&&data.table&&!data.match?.finished);
 $('game').classList.toggle('hidden',!gameOn);
 document.body.classList.toggle('playing',gameOn);routeControls(gameOn);paintTurnCue(gameOn?data:null);
 $('joinPanel').classList.toggle('hidden',!!identity);
 $('lobby').classList.toggle('hidden',!identity||gameOn||!!data.match?.finished);
 $('count').textContent=`${data.players.length}/4`;
 const mine=data.players.find(p=>p.seat===playerSeat(data));
 if(!gameOn&&!data.match?.finished)paintLobby(data);
 renderFinal(data);
 const isReady=!!mine?.ready,numReady=data.players.filter(p=>p.ready).length;
 const bots=data.players.filter(p=>p.computer).length,empty=4-data.players.length;
 const fill=$('computerFill');
 fill.classList.toggle('hidden',!identity||data.started||!data.computerPlayers||!(empty||bots));
 fill.disabled=busy;
 fill.textContent=empty?`＋ 加 ${empty} 位電腦補位`:'移除電腦補位';
 $('identity').textContent=!identity?'加入後就能準備開桌。':data.randomSeating
  ?(isReady?`已準備 ${numReady}/4，四人都準備好後自動抽位。`:'四人都準備好後，會自動抽東南西北。')
  :(isReady?`已準備 ${numReady}/4，等其他玩家準備。`:'四人都準備好，就會開桌。');
 $('lobbyActions').classList.toggle('hidden',!identity);
 $('leave').classList.toggle('hidden',!identity||data.started);
 $('reset').classList.toggle('hidden',!identity);$('reconnect').classList.toggle('hidden',!identity);
 $('ready').classList.toggle('hidden',!identity||data.started);
 $('ready').classList.toggle('is-ready',isReady);
 $('ready').disabled=busy;
 $('ready').setAttribute('aria-pressed',String(isReady));
 $('ready').textContent=isReady?'✓ 已準備 · 點一下取消':'我準備好了';
 if(gameOn&&data.randomSeating&&wasWaiting){
  const message=`抽位完成，你坐${winds[playerSeat(data)]}位`;
  notice(message);setTimeout(()=>{if($('notice').textContent===message)notice('');},3300);
 }
 renderAbort(data);renderSettlement(data);renderDraw(data);
 if(!gameOn){selectedTile=null;previousTable=null;frame=null;autoPassAttempt=null;return;}
 const g=data.table, handNumber=data.match?.handNumber??1;
 const key=`${handNumber}:${g.revision}`;
 const isNew=frame!==key;
 if(isNew){
  const old=previousTable?.handNumber===handNumber?previousTable:null;
  const latest=g.latestDiscard;
  const prior=old?.latest;
  const delta={
   drew:!!old&&!!g.ownDrawnTileId&&!old.ownTiles.includes(g.ownDrawnTileId),
   discard:!!old&&!!latest&&(prior?.seat!==latest.seat||prior?.index!==latest.index||prior?.type!==latest.type)
  };
  if(!old||g.phase!=='discard'||g.turn!==g.mySeat||!g.myHand.some(t=>t.id===selectedTile))selectedTile=null;
  paintTable(data,delta);
  previousTable={handNumber, ownTiles:g.myHand.map(t=>t.id),latest};
  frame=key;
 }else paintSeats(data); // Presence and dealer/turn remain server-driven.
 paintControls(data);
 scheduleAutoPass(data);
}
function paintSeats({table:g,players,match,abort}){
 const root=$('tableSeats');clear(root);
 g.seats.forEach((name,seat)=>{
  const pos=relative(seat,g.mySeat), mine=pos==='self';
  const isTurn=g.turn===seat&&g.phase==='discard'&&abort?.status!=='aborted';
  const player=players.find(p=>p.seat===seat),offline=player?.online===false;
  const dealer=match?.dealer===seat,wind=seatWind(seat,match?.dealer??0);
  const row=text('div','',`seat ${pos}`);row.setAttribute('data-seat',String(seat));
  const badge=text('div','',`seat-badge${isTurn?' turn':''}${offline?' offline':''}`);
  if(isTurn)badge.setAttribute('aria-current','true');
  badge.setAttribute('aria-label',`${wind}位，${name}${mine?'，你':''}${dealer?'，莊家':''}${offline?'，暫時離線':''}${isTurn?'，正在出牌':''}`);
  if(typeof player?.portraitUrl==='string'&&/^https:\/\/api\.mahjongbattle\.app\/api\/files\/users\/[A-Za-z0-9_]{1,64}\/[A-Za-z0-9_.-]{1,160}\.(?:png|webp|jpe?g)$/i.test(player.portraitUrl)){
   const portrait=text('img','','seat-portrait');portrait.alt='';portrait.decoding='async';portrait.referrerPolicy='no-referrer';
   portrait.addEventListener('error',()=>portrait.remove(),{once:true});portrait.src=player.portraitUrl;badge.append(portrait);
  }
  badge.append(text('b',wind,'seat-wind'),text('span',mine?'你':name,'seat-name'));
  if(isTurn)badge.append(text('span','出牌中','seat-playing'));
  if(dealer||offline)badge.append(text('span',offline?'離線':'莊','seat-flag'));
  row.append(badge);
  if(!mine){
   const backs=text('div','','backs'),n=g.otherHandCounts?.[seat]??0;
   backs.setAttribute('aria-label',`${n} 張蓋牌`);
   for(let i=0;i<n;i++){const b=text('i','');b.setAttribute('aria-hidden','true');backs.append(b);}
   row.append(backs);
  }
  root.append(row);
 });
}
function currentTurnText(data){
 const g=data.table;
 if(data.abort?.status==='aborted')return '本局已中止';
 if(hasClaimAction(data))return claimCue(data);
 if(g.phase==='claims'&&g.kongOffer){
  if(g.availableClaims?.hu)return '可以搶槓胡';
  if(g.claimSubmitted)return '已宣告，等待其他玩家';
  return '加槓待確認';
 }
 if(g.phase==='claims')return g.claimSubmitted?'已宣告，等其他玩家':hasClaimChoice(g.availableClaims)?'請選擇宣告':'等其他玩家回應';
 if(g.phase==='discard')return g.turn===g.mySeat?'輪到你出牌':`輪到 ${g.seats[g.turn]}`;
 if(g.phase==='win_pending_scoring')return `${g.seats[g.winner]} ${g.winSource==='robbing_kong'?'搶槓胡':g.winSource==='kong_replacement'?'槓上自摸':g.selfDraw?'自摸':'胡牌'}・等待核對胡牌`;
 if(g.phase==='exhausted')return '牌牆摸完，等待流局規則確認';
 return '等待下一步';
}
function paintTable(data,{drew,discard}){
 const g=data.table,match=data.match||{};
 $('round').textContent=`${match.roundWind||'東'}${chinese[match.handInRound||1]}局${match.repeatCount?`・連${match.repeatCount}`:''}`;
 $('remaining').textContent=`剩 ${g.remaining} 張・練習分 ${data.balances?.[g.mySeat]??0}`;
 const claim=g.kongOffer?null:g.latestDiscard;
 const reference=g.draftTai?.valid?`參考 ${g.draftTai.tai} 台（未結算）`:'尚未結算';
 $('phase').textContent=g.kongOffer?`${seatWind(g.kongOffer.seat,match.dealer??0)}家加槓 ${tileLabel(g.kongOffer.type)}`:g.phase==='claims'&&claim?`${seatWind(claim.seat,match.dealer??0)}家打 ${tileLabel(claim.type)}`:g.phase==='win_pending_scoring'?reference:'';
 paintSeats(data);
 const rivers=$('rivers'),melds=$('melds');clear(rivers);clear(melds);
 g.seats.forEach((name,seat)=>{
  const pos=relative(seat,g.mySeat),tiles=g.discards[seat];
  const row=text('div','',`river ${pos}`);
  row.setAttribute('aria-label',`${name}的棄牌`);
  row.style.setProperty('--river-cols',String(Math.max(7,Math.ceil(tiles.length/2))));
  row.style.setProperty('--side-cols',String(Math.max(4,Math.ceil(tiles.length/4))));
  tiles.forEach((t,i)=>{
   const recent=claim?.seat===seat&&claim.index===i;
   row.append(makeTile(t,false,`discard-tile${recent?' latest':''}${recent&&discard?' just-discarded':''}`));
  });rivers.append(row);
  const strip=text('div','',`meldstrip ${pos}`);strip.setAttribute('aria-label',`${name}的副露`);
  for(const m of (g.melds?.[seat]||[])){
   const group=text('div','','meldgroup');
   const name=m.exposure==='concealed'?'暗槓':m.exposure==='added'?'加槓':({chow:'吃',pong:'碰',kong:'槓'})[m.kind]||'副露';
   group.setAttribute('aria-label',name);
   group.append(...m.tiles.map(t=>{
    if(t!==null)return makeTile(t);
    const back=text('span','','tile kong-back');back.setAttribute('aria-label','暗槓牌背');return back;
   }));strip.append(group);
  }
  melds.append(strip);
 });
 const hand=$('hand');clear(hand);
 hand.style.setProperty('--hand-count',String(Math.max(1,g.myHand.length)));
 const shown=[...g.myHand].sort((a,b)=>{
  if(a.id===g.ownDrawnTileId)return 1;if(b.id===g.ownDrawnTileId)return -1;
  const order=['萬','筒','索','東','南','西','北','中','發','白'];
  return order.indexOf(a.type[0])-order.indexOf(b.type[0])||a.type.localeCompare(b.type);
 });
 for(const t of shown){
  const drawn=t.id===g.ownDrawnTileId;
  const tile=makeTile(t.type,true,(drawn?'drawn':'')+(drawn&&drew?' just-drawn':''));
  tile.setAttribute('aria-label',`選擇 ${tileLabel(t.type)}`);
  tile.dataset.tileId=t.id;
  tile.addEventListener('click',()=>{
   if(busy||!canDiscard(view)||!view.table.myHand.some(p=>p.id===t.id))return;
   if(selectedTile===t.id)return act({type:'discard',tileId:t.id});
   selectedTile=t.id;paintControls(view);
  });
  hand.append(tile);
 }
}
function canDiscard(data){
 return !!(data?.table&&data.table.phase==='discard'&&data.table.turn===data.table.mySeat&&data.abort?.status!=='aborted');
}
const hasClaimChoice=c=>!!(c&&(c.hu||c.kong||c.pong||c.chows?.length));
function hasClaimAction(data){
 return data?.abort?.status!=='aborted'&&data?.table?.phase==='claims'&&!data.table.claimSubmitted&&hasClaimChoice(data.table.availableClaims);
}
function claimCue(data){
 const g=data.table,c=g.availableClaims;
 const names=[c.chows?.length?'吃':'',c.pong?'碰':'',c.kong?'槓':'',c.hu?(g.kongOffer?'搶槓胡':'胡'):''].filter(Boolean);
 const source=g.kongOffer?.type??g.latestDiscard?.type;
 return '可以'+names.join('／')+(source?' · '+tileLabel(source):'');
}

const autoPassKey=(d)=>`${d.match?.handNumber??1}:${d.table.revision}`;
function scheduleAutoPass(data){
 const g=data.table;
 if(busy||!active||data.abort?.status==='aborted'||g.phase!=='claims'||!g.availableClaims||hasClaimChoice(g.availableClaims))return;
 const key=autoPassKey(data);
 if(key===autoPassAttempt)return;
 const epoch=pollEpoch;
 queueMicrotask(()=>{
  if(busy||!active||epoch!==pollEpoch||!view?.table||autoPassKey(view)!==key||key===autoPassAttempt||view.abort?.status==='aborted'||!view.table.availableClaims||hasClaimChoice(view.table.availableClaims))return;
  autoPassAttempt=key;
  void act({type:'claim',kind:'pass'},{automatic:true});
 });
}
function paintControls(data){
 const g=data.table, myTurn=canDiscard(data),ended=data.abort?.status==='aborted';

 for(const tile of $('hand').children){
  const selected=tile.dataset.tileId===selectedTile;
  tile.disabled=!myTurn||busy;
  tile.classList.toggle('selected',selected);
  tile.setAttribute('aria-pressed',String(selected));
 }
 const claims=$('claims'),claiming=hasClaimAction(data);
 claims.classList.toggle('claim-actions',claiming);
 claims.closest('.rack').classList.toggle('has-claim-actions',claiming);
 clear(claims);
 const add=(label,handler,klass='',disabled=false,detail='')=>{
  const b=text('button',label,klass);b.type='button';b.disabled=busy||disabled;
  if(detail){b.append(text('small',detail));b.setAttribute('aria-label',label+' '+detail);}
  b.addEventListener('click',handler);claims.append(b);
 };
 if(myTurn){
  if(g.canSelfDraw)add('自摸',()=>act({type:'self_draw_win'}));
  for(const tileType of g.kongOptions?.concealed||[])add(`暗槓 ${tileLabel(tileType)}`,()=>act({type:'concealed_kong',tileType}));
  for(const tileType of g.kongOptions?.added||[])add(`加槓 ${tileLabel(tileType)}`,()=>act({type:'added_kong',tileType}));

  add('出牌',()=>selectedTile&&act({type:'discard',tileId:selectedTile}),'confirm-discard',!selectedTile);
  if(!selectedTile)claims.append(text('span','點牌選取，再點一次打出','hint'));
 }else if(!ended&&g.phase==='claims'&&g.availableClaims&&!g.claimSubmitted){
  for(const kind of ['hu','kong','pong'])if(g.availableClaims[kind])add(({hu:g.kongOffer?'搶槓胡':'胡',kong:'槓',pong:'碰'})[kind],()=>act({type:'claim',kind}),'claim-choice'+(kind==='hu'?' claim-win':''));
  for(const option of g.availableClaims.chows||[])add('吃',()=>act({type:'claim',kind:'chow',chowTypes:option}),'claim-choice',false,option.map(tileLabel).join('＋'));
  if(hasClaimChoice(g.availableClaims)||autoPassAttempt===autoPassKey(data))add('過',()=>act({type:'claim',kind:'pass'}),claiming?'claim-pass':'');
  else claims.append(text('span','沒有可宣告的牌，自動略過','hint'));
 }else{
  claims.append(text('span',ended?'請到選項查看中止結果':g.kongOffer?'等其他玩家確認是否搶槓':'等到你的回合，手牌就能點選','hint'));
 }
 claims.append(text('span','橫放可放大牌桌','hint rotate-hint'));
}

function renderFinal(data){
 const finished=!!data.match?.finished;const panel=$('finalPanel');panel.classList.toggle('hidden',!finished);
 const target=$('finalSummary');clear(target);if(!finished)return;
 for(const p of [...(data.finalSummary||[])].sort((a,b)=>b.amount-a.amount||a.seat-b.seat)){target.append(text('div',`${['東','南','西','北'][p.seat]}位 ${p.name}：${p.amount>0?'+':''}${p.amount}`,'player'));}
 const next=data.nextMatchReady||[];
 $('nextMatchStatus').textContent=`四人都同意才會開下一將，從 0 分重新開始（${next.length}/4）`;
 $('nextMatch').disabled=!identity||busy;
 $('nextMatch').textContent=next.includes(playerSeat(data))?'取消續打':'再打一將';
 $('finalHands').textContent=`共完成 ${data.history?.length||0} 手（含連莊）｜四家合計 0`;
}

const isFinalRotation=match=>match?.roundNumber===4&&match.handInRound===4;
function renderSettlement(data){
 const panel=$('settlementPanel'),actions=$('settlementActions');
 const previousInput=actions.firstElementChild?.tagName==='INPUT'?actions.firstElementChild:null;
 const taiDraft=previousInput?.value??'';
 const restoreFocus=previousInput&&document.activeElement===previousInput;
 clear(actions);
 const pending=data.started&&!data.match?.finished&&data.abort?.status!=='aborted'&&data.table?.phase==='win_pending_scoring';
 panel.classList.toggle('hidden',!identity||!pending);
 if(!identity||!pending)return;
 const proposal=data.settlement;
 const description=data.table.winSource==='robbing_kong'?`${data.table.seats[data.table.winner]} 搶槓胡`:
  data.table.winSource==='kong_replacement'?`${data.table.seats[data.table.winner]} 槓上自摸`:`${data.table.seats[data.table.winner]} ${data.table.selfDraw?'自摸':'胡牌'}`;
 $('settlementTitle').textContent=`${description}｜四人確認台數`;
 if(proposal?.status==='confirmed_pending_application'){
  $('settlementInfo').textContent=`四人已確認 ${proposal.tai} 台，等待執行結算。`;
  const complete=isFinalRotation(data.match)&&data.table.winner!==data.match.dealer;
  const step=complete?'結束本將':'開始下一手';
  const b=text('button',`確認結算並${step}`);b.type='button';b.disabled=busy;
  b.addEventListener('click',()=>{if(confirm(`四人已確認台數。確定套用練習分並${step}？`))settlementRequest('/settlement/apply',{});});actions.append(b);return;
 }
 if(proposal?.status==='voting'){
  $('settlementInfo').textContent=`提議 ${proposal.tai} 台｜已確認 ${proposal.votes.length}/4 人`;
  if(proposal.votes.includes(playerSeat(data))){actions.append(text('span','你已確認，等待其他玩家','muted'));return;}
  for(const [agree,label] of [[true,'確認台數'],[false,'否決重提']]){
   const b=text('button',label);b.type='button';b.disabled=busy;
   b.addEventListener('click',()=>settlementRequest('/settlement/vote',{agree}));actions.append(b);
  }return;
 }
 $('settlementInfo').textContent='請四位玩家先核對胡牌牌型與台數；任一人否決即可重新提議。';
 const input=document.createElement('input');input.type='number';input.min='0';input.max='100';input.step='1';input.placeholder='確認台數';input.setAttribute('aria-label','台數');input.style.maxWidth='110px';input.value=taiDraft;actions.append(input);if(restoreFocus)input.focus();
 const b=text('button','提出台數');b.type='button';b.disabled=busy;
 b.addEventListener('click',()=>settlementRequest('/settlement/propose',{tai:input.value.trim()===''?NaN:Number(input.value)}));actions.append(b);
}
async function settlementRequest(path,extra){
 if(!identity||busy)return;
 if(path==='/settlement/propose'&&(!Number.isInteger(extra.tai)||extra.tai<0||extra.tai>100))return notice('請輸入 0～100 的整數台數',true);
 await operate(async()=>{await api(path,{...identity,...extra});await refresh();});
}

function renderDraw(data){
 const panel=$('drawPanel'),actions=$('drawActions');clear(actions);
 const pending=data.started&&!data.match?.finished&&data.abort?.status!=='aborted'&&data.table?.phase==='exhausted';
 panel.classList.toggle('hidden',!identity||!pending);
 if(!identity||!pending)return;
 const proposal=data.drawDecision;
 if(proposal?.status==='confirmed_pending_application'){
  $('drawInfo').textContent=`四人已確認：${proposal.dealerRepeats?'莊家連莊':'輪莊'}，流局不計分。`;
  const b=text('button',`確認流局並${isFinalRotation(data.match)&&!proposal.dealerRepeats?'結束本將':'開始下一手'}`);b.disabled=busy;
  b.addEventListener('click',()=>{if(confirm('確定執行四人同意的流局決議？'))settlementRequest('/draw/apply',{});});actions.append(b);return;
 }
 if(proposal?.status==='voting'){
  $('drawInfo').textContent=`提議：${proposal.dealerRepeats?'莊家連莊':'輪莊'}｜已同意 ${proposal.votes.length}/4`;
  if(proposal.votes.includes(playerSeat(data))){actions.append(text('span','你已同意，等待其他玩家','muted'));return;}
  for(const [agree,label] of [[true,'同意'],[false,'否決重提']]){
   const b=text('button',label);b.disabled=busy;b.addEventListener('click',()=>settlementRequest('/draw/vote',{agree}));actions.append(b);
  }return;
 }
 $('drawInfo').textContent='牌牆已摸完，請四人依約定規則決定是否連莊。';
 for(const [dealerRepeats,label] of [[true,'提議：莊家連莊'],[false,'提議：輪莊']]){
  const b=text('button',label);b.disabled=busy;b.addEventListener('click',()=>settlementRequest('/draw/propose',{dealerRepeats}));actions.append(b);
 }
}

let previousAbort=null;
function renderAbort(data){
 const panel=$('abortPanel'),actions=$('abortActions');clear(actions);
 panel.classList.toggle('hidden',!identity||!data.started);if(!identity||!data.started){previousAbort=null;$('tableTools').open=false;return;}
 const info=$('abortInfo');const proposal=data.abort;
 if(proposal?.status&&previousAbort!==proposal.status)$('tableTools').open=true;
 previousAbort=proposal?.status??null;
 if(proposal?.status==='aborted'){
  info.textContent='四位玩家已一致同意中止。本局不計入正式戰績。請確認已看完結束狀態，再清空練習桌。';
  const b=text('button','清空練習桌並返回等待室');b.type='button';b.disabled=busy;
  b.addEventListener('click',async()=>{
   if(!confirm('確認清空這張練習桌？所有玩家的本局手牌與練習紀錄將無法恢復，正式戰績不受影響。'))return;
   await operate(async()=>{await api('/abort/reset',identity);pollEpoch++;sessionStorage.removeItem(key);identity=null;view=null;await refresh();notice('練習桌已清空，可重新加入');});
  });actions.append(b);return;}
 if(proposal?.status==='voting'){
  info.textContent=`中止投票：${proposal.votes.length}/4 人同意`;
  if(proposal.votes.includes(playerSeat(data))){actions.append(text('span','你已同意，等待其他玩家','muted'));return;}
  for(const [agree,label] of [[true,'同意中止'],[false,'反對中止']]){
   const b=text('button',label);b.type='button';b.disabled=busy;
   b.addEventListener('click',()=>abortRequest('/abort/vote',{agree},label));actions.append(b);
  }
  return;
 }
 const solo=data.players.filter(p=>!p.computer).length===1&&data.players.some(p=>p.computer);
 $('abortHelp').textContent=solo?'只會結束這一桌練習，不計入正式戰績。':'有玩家離線達 3 分鐘才能提出，須四人一致同意。';
 info.textContent=solo?'可結束這桌單人練習，並釋出練習桌。':'若有玩家長時間離線，可申請四人共同決定是否中止。';
 const b=text('button',solo?'結束單人練習':'提出中止申請');b.type='button';b.disabled=busy;
 b.addEventListener('click',()=>abortRequest('/abort/propose',{},solo?'結束單人練習':'提出中止申請'));actions.append(b);
}
async function abortRequest(path,extra,label){
 if(!identity||busy)return;
 if(!confirm(`確定${label}？四位玩家一致同意才會中止。`))return;
 await operate(async()=>{await api(path,{...identity,...extra});await refresh();notice(`${label}已送出`);});
}

async function refresh(){
 const epoch=pollEpoch;
 if(!identity&&practiceRoomClient){render({players:[],started:false,revision:0});return;}
 if(!identity){
  const res=await fetch('/state',{cache:'no-store'});if(!res.ok)throw Error('無法取得等待室');
  const data=await res.json();if(epoch===pollEpoch&&!identity)render(data);return;
 }
 const data=await api('/snapshot',identity);
 if(epoch===pollEpoch&&data.revision>=(view?.revision??-1))render(data);
}
async function operate(work,{automatic=false}={}){
 if(busy)return;
 busy=true;notice('');
 if(view)render(view);
 try{await work();}
 catch(e){if(!revoked){if(!automatic||!e.message.includes('版本過期'))notice(e.message,true);await refresh().catch(()=>{});}}
 finally{
  busy=false;
  // Repaint even when the server rejects an action without advancing revision.
  if(view&&!revoked)render(view);
 }
}
async function act(action,opts){
 if(!identity||!view?.table||busy)return;
 const expectedRevision=view.table.revision;
 if(action.type==='discard')selectedTile=null;
 const epoch=pollEpoch;
 return operate(async()=>{
  const result=await api('/action',{...identity,requestId:crypto.randomUUID(),expectedRevision,action});
  if(epoch!==pollEpoch)return;
  if(result.snapshot){
   if(result.snapshot.revision>=(view?.revision??-1))render(result.snapshot);
  }else await refresh(); // Compatible with the existing RC3 service.
 },opts);
}
function useSeat({seat,token}){
 if(!Number.isInteger(seat)||seat<0||seat>3||typeof token!=='string'||!(/^[a-f0-9]{64}$/.test(token)))throw Error('連線回應異常，請再試一次。');
 pollEpoch++;
 identity={seat,token};
 try{sessionStorage.setItem(key,JSON.stringify(identity));}catch{}
}
function seatButtonsDisabled(value){$('join').disabled=value;$('resumeSeat').disabled=value;}
async function requestSeat(resume){
 if(!practiceRoomClient||busy||revoked||identity)return;
 const name=$('name').value.trim();
 if(!resume&&!name)return notice('請輸入暱稱',true);
 seatButtonsDisabled(true);
 try{await operate(async()=>{
  notice(resume?'正在接回原座位…':'正在加入等待室…');
  let res;
  try{
   res=await api('/join',resume?{resume:true}:{name});
  }catch(error){
   if(!resume&&error.message==='此會員已入座')throw Error('你已入座，請點「接回原座位」。');
   if(resume&&error.code==='action_rejected'&&['此會員已入座','暱稱無效','房間已滿','牌局已開始'].includes(error.message))
    throw Error('練習伺服器尚未更新，暫時不能接回原座位。');
   throw error;
  }
  if(resume&&res.resumed!==true)throw Error('尚未能接回原座位，請再試一次。');
  useSeat(res);
  await refresh();
  notice(resume?'已接回原座位':'已加入練習桌');
 });}finally{if(!revoked)seatButtonsDisabled(false);}
}
$('join').addEventListener('click',()=>requestSeat(false));
$('resumeSeat').addEventListener('click',()=>requestSeat(true));
$('computerFill').addEventListener('click',async()=>{
 if(!identity||!view?.computerPlayers||view?.started||busy)return;
 await operate(async()=>{
  const fill=view.players.length<4;
  await api('/bots',{...identity,fill});
  await refresh();
 });
});
$('leave').addEventListener('click',async()=>{
 if(!identity||busy||view?.started)return;
 if(!confirm('確定離開練習等待室？原座位會開放其他人加入。'))return;
 await operate(async()=>{
  await api('/leave',identity);
  pollEpoch++;sessionStorage.removeItem(key);identity=null;view=null;
  await refresh();notice('已安全離開等待室，座位已釋出');
 });
});
$('reset').addEventListener('click',()=>{if(busy)return;if(!confirm('只清除這支手機儲存的練習身分；伺服器上的座位不會退出，可能無法重新加入同一桌。確定嗎？'))return;sessionStorage.removeItem(key);identity=null;view=null;pollEpoch++;refresh().then(()=>notice('本機身分已清除；原座位仍保留在伺服器')).catch(e=>notice(e.message,true));});
$('reconnect').addEventListener('click',()=>operate(async()=>{await refresh();$('tableTools').open=false;notice('已重新取得最新牌桌狀態');}));
$('nextMatch').addEventListener('click',async()=>{
 if(!identity||!view?.match?.finished)return;
 await operate(async()=>{
  await api('/match/ready',{...identity,value:!(view.nextMatchReady||[]).includes(playerSeat(view)),expectedRevision:view.revision});
  await refresh();
 });
});
$('ready').addEventListener('click',async()=>{if(!identity||!view)return;await operate(async()=>{const player=view.players.find(p=>p.seat===identity.seat);await api('/ready',{...identity,value:!player?.ready});await refresh();if(view?.started&&!view.randomSeating)notice('');});});
let polling=false;
async function poll(){
 if(polling)return;polling=true;
 try{
  while(active){
   const epoch=pollEpoch;
   try{
    if(!identity){await refresh();await new Promise(r=>setTimeout(r,1200));continue;}
    const rev=view?.revision??-1;
    const data=await api('/sync',{...identity,sinceRevision:rev});
    if(!active||epoch!==pollEpoch)continue;
    if(data.changed&&data.snapshot&&data.snapshot.revision>=(view?.revision??-1))render(data.snapshot);
    else if(!data.changed)await new Promise(r=>setTimeout(r,250));
   }catch(e){
    if(!active)break;
    if(epoch!==pollEpoch)continue;
    notice(`連線中斷：${e.message}`,true);await new Promise(r=>setTimeout(r,2000));
   }
  }
 }finally{polling=false;}
}
window.addEventListener('pagehide',()=>{active=false;pollEpoch++;});
window.addEventListener('pageshow',e=>{if(e.persisted&&!revoked){active=true;refresh().catch(err=>notice(err.message,true));void poll();}});
async function bootPractice(){
 try{await loadRoomContext();}
 catch(e){
  active=false;
  $('roomHint').textContent='尚未連上房間';
  $('tableModeHint').textContent='請返回房間，從練習桌按鈕進來。';
  notice(e.message,true);
  return;
 }
 restoreSeatIdentity();
 seatButtonsDisabled(false);
 if(!identity)render({players:[],started:false,revision:0});
 try{await refresh();}
 catch(e){if(!revoked)notice(e.message,true);}
 if(!revoked)void poll();
}
void bootPractice();

})();
