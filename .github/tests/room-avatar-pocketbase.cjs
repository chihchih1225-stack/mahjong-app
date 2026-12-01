// Real PocketBase with a disposable loopback-only database. Never use deployed data.
const assert=require('node:assert/strict')
const {mkdtemp,rm}=require('node:fs/promises')
const {resolve}=require('node:path')
const {tmpdir}=require('node:os')
const {spawn,execFileSync}=require('node:child_process')
const {createServer}=require('node:net')
const {once}=require('node:events')
const {setTimeout:sleep}=require('node:timers/promises')

async function run(){
  const binary=process.env.MAHJONG_TEST_POCKETBASE
  assert(binary,'Set MAHJONG_TEST_POCKETBASE to a PocketBase binary')
  const dir=await mkdtemp(resolve(tmpdir(),'mahjong-room-avatar-'))
  const password='fixture-pass-202'
  const adminEmail='fixture-admin@example.test'
  const flags=['--dir='+dir,'--migrationsDir='+resolve(dir,'migrations'),'--hooksDir='+resolve('pocketbase/pb_hooks'),'--dev=false']
  let server
  try{
    const socket=createServer()
    socket.listen(0,'127.0.0.1')
    await once(socket,'listening')
    const port=socket.address().port
    await new Promise((res,rej)=>socket.close(e=>e?rej(e):res()))
    const url='http://127.0.0.1:'+port
    execFileSync(binary,['superuser','upsert',adminEmail,password,...flags],{stdio:'pipe'})
    server=spawn(binary,['serve','--http=127.0.0.1:'+port,...flags],{stdio:['ignore','pipe','pipe']})
    let log=''
    server.stdout.on('data',data=>{log+=data})
    server.stderr.on('data',data=>{log+=data})
    let ready=false
    for(let i=0;i<80;i++){
      if(await fetch(url+'/api/health').then(r=>r.ok).catch(()=>false)){ready=true;break}
      if(server.exitCode!==null)break
      await sleep(75)
    }
    assert(ready,log)
    async function call(path,{token,method='GET',body,status=200}={}){
      const headers=token?{Authorization:token}:{}
      if(body&&!(body instanceof FormData)){
        headers['Content-Type']='application/json'
        body=JSON.stringify(body)
      }
      const response=await fetch(url+'/api/'+path,{method,headers,body})
      assert.equal(response.status,status,`${method} ${path} ${await response.clone().text()} ${log}`)
      return response
    }
    const send=async(path,options)=>(await call(path,options)).json()
    const login=async(collection,identity)=>(await send('collections/'+collection+'/auth-with-password',
      {method:'POST',body:{identity,password}})).token
    const admin=await login('_superusers',adminEmail)
    const write=(path,body,method='POST')=>send(path,{method,body,token:admin})
    const users=await send('collections/users',{token:admin})
    assert(users.fields.some(f=>f.name==='avatar'))
    await write('collections/users',{viewRule:'id = @request.auth.id',
      listRule:'id = @request.auth.id',updateRule:'id = @request.auth.id'},'PATCH')
    const rooms=await write('collections',{name:'rooms',type:'base',fields:[{name:'name',type:'text'}]})
    await write('collections',{name:'room_members',type:'base',listRule:'@request.auth.id != ""',fields:[
      {name:'room',type:'relation',collectionId:rooms.id,maxSelect:1},
      {name:'user',type:'relation',collectionId:users.id,maxSelect:1}
    ]})
    const create=(collection,body)=>write('collections/'+collection+'/records',body)
    const a=await create('users',{email:'a@example.test',password,passwordConfirm:password,name:'Member A'})
    const b=await create('users',{email:'b@example.test',password,passwordConfirm:password,name:'Member B'})
    const c=await create('users',{email:'c@example.test',password,passwordConfirm:password,name:'Member C'})
    const room=await create('rooms',{name:'Shared room'})
    const other=await create('rooms',{name:'Other room'})
    await create('room_members',{room:room.id,user:a.id})
    const membershipB=await create('room_members',{room:room.id,user:b.id})
    await create('room_members',{room:other.id,user:c.id})
    const tokenA=await login('users',a.email),tokenB=await login('users',b.email),tokenC=await login('users',c.email)
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKioAAAAASUVORK5CYII=','base64')
    async function changeAvatar(user,token,name){
      const body=new FormData()
      body.append('avatar',new Blob([png],{type:'image/png'}),name)
      return (await send('collections/users/records/'+user.id,{method:'PATCH',token,body})).avatar
    }
    const a1=await changeAvatar(a,tokenA,'penguin.png')
    const b1=await changeAvatar(b,tokenB,'rabbit.png')
    const path='mahjong/rooms/'+room.id+'/avatars'
    const expected=(id,avatar)=>({id,avatar})
    const sort=rows=>rows.sort((x,y)=>x.id.localeCompare(y.id))
    for(const token of [tokenA,tokenB]){
      const response=await call(path,{token})
      assert.equal(response.headers.get('cache-control'),'private, no-store')
      assert.deepEqual(sort((await response.json()).items),sort([expected(a.id,a1),expected(b.id,b1)]))
    }
    await call(path,{status:401})
    await call(path,{token:tokenC,status:404})
    await call('mahjong/rooms/'+other.id+'/avatars',{token:tokenA,status:404})
    await call('collections/users/records/'+b.id,{token:tokenA,status:404})
    const expanded=await send('collections/room_members/records?expand=user',{token:tokenA})
    assert.equal(expanded.items.find(m=>m.user===b.id).expand?.user,undefined)
    const a2=await changeAvatar(a,tokenA,'hedgehog.png')
    assert.notEqual(a1,a2)
    assert.deepEqual(sort((await send(path,{token:tokenB})).items),sort([expected(a.id,a2),expected(b.id,b1)]))
    const image=await fetch(url+'/api/files/users/'+a.id+'/'+a2)
    assert.equal(image.status,200)
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),png)
    await call('collections/room_members/records/'+membershipB.id,{token:admin,method:'DELETE',status:204})
    await call(path,{token:tokenB,status:404})
    assert.deepEqual((await send(path,{token:tokenA})).items,[expected(a.id,a2)])
    console.log('PocketBase room avatars passed: reciprocal updates, image bytes, outsider and removed member denied, users rules unchanged')
  }finally{
    if(server&&server.exitCode===null){const closed=once(server,'close');server.kill();await closed}
    await rm(dir,{recursive:true,force:true})
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
