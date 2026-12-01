(function(){
  let openEditor=null, roomState=null, liveState=null, previewPortrait=null, promptedFor=''
  const isPreview=()=>/\.vercel\.app$/i.test(location.hostname)
  const accountId=()=>pbAuth?.record?.id||''
  const promptKey=id=>'mahjong-avatar-prompt-v202:'+id

  function avatarURL(record){
    if(!record?.id||typeof record.avatar!=='string'||!record.avatar)return ''
    return PB_BASE_URL+'/api/files/users/'+encodeURIComponent(record.id)+'/'+encodeURIComponent(record.avatar)
  }
  function clearPreview(){
    if(previewPortrait)URL.revokeObjectURL(previewPortrait.url)
    previewPortrait=null
  }
  function forget(){
    const id=accountId()
    try{if(id)sessionStorage.removeItem(promptKey(id))}catch{}
    promptedFor='';roomState=null;liveState=null
    clearPreview();openEditor?.dialog.close()
  }
  function userPortrait(id){
    if(!id||!accountId())return ''
    if(id===accountId())
      return previewPortrait?.id===id?previewPortrait.url:avatarURL(pbAuth.record)
    if(roomState?.roomId!==currentRoomId||roomState?.viewerId!==accountId())return ''
    return roomState.portraits.get(id)||''
  }
  function imageMarkup(url,extra=''){
    return url?'<img class="account-avatar-image '+extra+'" src="'+escapeHtml(url)+'" alt="" decoding="async" width="36" height="36">':''
  }
  // A missing/protected image should never replace a player's name or initials.
  document.addEventListener('error',event=>{
    if(event.target?.classList?.contains('account-avatar-image'))event.target.remove()
  },true)

  function updateProfile(){
    const button=document.getElementById('profileAvatarButton')
    if(!button)return
    button.hidden=!accountId()
    const url=userPortrait(accountId())
    button.innerHTML=imageMarkup(url)+(url?'更換頭像':'選擇頭像')
  }
  async function loadRoomPortraits(roomId){
    if(!roomId||!accountId()||!pbAuth?.token)return []
    const abort=new AbortController()
    const timeout=setTimeout(()=>abort.abort(),4000)
    try{
      const data=await pbRequest('/api/mahjong/rooms/'+encodeURIComponent(roomId)+'/avatars',
        {signal:abort.signal,cache:'no-store'})
      return Array.isArray(data.items)?data.items:[]
    }catch{
      // An unavailable portrait endpoint must not prevent room membership or scoring.
      return []
    }finally{ clearTimeout(timeout) }
  }
  function rememberRoom(roomId,viewerId,members,players,roomPortraits=[]){
    if(roomId!==currentRoomId||!viewerId||viewerId!==accountId())return
    const portraits=new Map(),usersByName=new Map()
    const memberIds=new Set(members.map(member=>member.user).filter(Boolean))
    if(memberIds.has(viewerId)){
      for(const user of roomPortraits){
        if(!memberIds.has(user?.id))continue
        const url=avatarURL(user)
        if(url)portraits.set(user.id,url)
      }
    }
    for(const player of players){
      const name=canonicalPlayerName(player.display_name)
      if(!name)continue
      const id=player.player_type==='guest'?'':player.user||''
      usersByName.set(name,usersByName.has(name)&&usersByName.get(name)!==id?'':id)
    }
    roomState={roomId,viewerId,portraits,usersByName}
  }
  function rememberLiveSeats(session,byId,roomPlayers){
    const usersByName=new Map()
    for(const id of session.players||[]){
      const player=Object.hasOwn(byId,id)?byId[id]:null
      if(!player)continue
      const name=canonicalRoomPlayerName(player,roomPlayers)
      if(!name)continue
      const user=player.player_type==='guest'?'':player.user||''
      usersByName.set(name,usersByName.has(name)&&usersByName.get(name)!==user?'':user)
    }
    liveState={roomId:session.room,sessionId:session.id,viewerId:accountId(),usersByName}
  }
  function seat(name,viewer=liveViewerMode){
    if(!currentRoomId||!accountId())return ''
    const key=canonicalPlayerName(name)
    const state=viewer?liveState:roomState
    const matches=state?.roomId===currentRoomId&&state.viewerId===accountId()&&
      (!viewer||state.sessionId===v32ViewingSessionId)
    const record=!viewer&&Object.hasOwn(remoteRoomPlayerMap,name)?remoteRoomPlayerMap[name]:null
    const verified=record?.room===currentRoomId&&record.player_type!=='guest'?record.user||'':''
    const id=matches&&state.usersByName.has(key)?state.usersByName.get(key):verified
    return imageMarkup(userPortrait(id),'seat-avatar-image')
  }

  function choose({automatic=false}={}){
    if(!accountId()||!pbAuth?.token)return
    if(openEditor)return
    const id=accountId(),token=pbAuth.token
    const dialog=document.createElement('dialog')
    dialog.className='account-avatar-dialog'
    dialog.setAttribute('aria-label','選擇我的牌桌頭像')
    const bar=document.createElement('div');bar.className='account-avatar-bar'
    const note=document.createElement('span')
    note.textContent=isPreview()?'測試版・不會寫入正式帳號':'我的牌桌頭像'
    const close=document.createElement('button');close.type='button'
    close.textContent=automatic?'稍後再選':'關閉'
    const frame=document.createElement('iframe');frame.title='頭像編輯器'
    const params=new URLSearchParams({account:'1'})
    const saved=(previewPortrait?.id===id?previewPortrait.look:null)||mahjongAvatarLook.fromFile(pbAuth.record.avatar)
    if(saved)params.set('look',saved.join('-'))
    if(isPreview())params.set('preview','1')
    frame.src='/avatar/index.html?'+params
    bar.append(note,close);dialog.append(bar,frame);document.body.append(dialog)
    openEditor={dialog}
    let sending=false
    function report(message){
      frame.contentWindow?.postMessage({type:'mahjong-avatar-error',message},location.origin)
    }
    async function receive(event){
      const data=event.data
      if(event.origin!==location.origin||event.source!==frame.contentWindow||data?.type!=='mahjong-avatar-save'||sending)return
      if(!mahjongAvatarLook.valid(data.look)||!(data.blob instanceof Blob)||data.blob.type!=='image/png'||data.blob.size<8||data.blob.size>1000000){
        report('這個頭像無法儲存，請重新選擇。');return
      }
      if(accountId()!==id||pbAuth.token!==token){dialog.close();return}
      sending=true;close.disabled=true
      try{
        if(isPreview()){
          clearPreview()
          previewPortrait={id,look:[...data.look],url:URL.createObjectURL(data.blob)}
        }else{
          const body=new FormData()
          body.append('avatar',data.blob,mahjongAvatarLook.toFile(data.look))
          const record=await pbRequest('/api/collections/users/records/'+encodeURIComponent(id),{method:'PATCH',body})
          if(record.id!==id||!record.avatar)throw new Error('帳號尚未收到頭像，請稍後再試。')
          if(accountId()!==id||pbAuth.token!==token){dialog.close();return}
          savePocketBaseAuth({token,record:{...pbAuth.record,...record}})
        }
        updateProfile();dialog.close()
      }catch(error){
        report('頭像沒有儲存。'+(error.message||'請稍後再試。'))
      }finally{
        sending=false;close.disabled=false
      }
    }
    window.addEventListener('message',receive)
    dialog.addEventListener('close',()=>{
      window.removeEventListener('message',receive)
      dialog.remove()
      if(openEditor?.dialog===dialog)openEditor=null
    },{once:true})
    dialog.addEventListener('cancel',event=>{if(sending)event.preventDefault()})
    close.addEventListener('click',()=>dialog.close())
    dialog.showModal()
  }
  function maybePrompt(){
    const id=accountId()
    if(!id||pbAuth.record.avatar||previewPortrait?.id===id||currentVisibleSectionId()!=='home'||promptedFor===id)return
    try{
      if(sessionStorage.getItem(promptKey(id)))return
      sessionStorage.setItem(promptKey(id),'1')
    }catch{}
    promptedFor=id
    choose({automatic:true})
  }
  globalThis.mahjongAvatars=Object.freeze({
    updateProfile,choose,maybePrompt,forget,loadRoomPortraits,rememberRoom,rememberLiveSeats,seat,
    member:id=>imageMarkup(userPortrait(id),'room-avatar-image')
  })
})()
