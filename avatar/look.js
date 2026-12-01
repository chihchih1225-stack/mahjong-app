(function(root){
  const limits=Object.freeze([25,1,9,1,14,1,1])
  const valid=look=>Array.isArray(look)&&look.length===limits.length&&
    look[0]>=2&&limits.every((limit,i)=>Number.isInteger(look[i])&&look[i]>=0&&look[i]<limit)
  const fresh=()=>[2,0,0,0,0,0,0]
  function fromFile(file){
    const raw=String(file||'')
    const modern=/^lookv2([a-z0-9]{7})(?:[_\.]|$)/i.exec(raw)
    const legacy=/^look([0-9]{7})(?:[_\.]|$)/i.exec(raw)
    if(!modern&&!legacy)return null
    const look=(modern||legacy)[1].split('').map(ch=>parseInt(ch,36))
    // Old animal looks may still carry hidden human customisation values.
    for(const slot of [1,3,5,6])look[slot]=0
    return valid(look)?look:null
  }
  function toFile(look){
    if(!valid(look))throw new TypeError('Invalid avatar look')
    return 'lookv2'+look.map(n=>n.toString(36)).join('')+'.png'
  }
  root.mahjongAvatarLook=Object.freeze({limits,valid,fresh,fromFile,toFile})
})(globalThis)
