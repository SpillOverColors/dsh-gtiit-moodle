(()=>{
const tabs={overview:'overview',schedule:'schedule',study:'learning',mail:'mail',subscriptions:'subscriptions',downloads:'library',settings:'settings'}
const pending=new Map()
let seq=0,host,hostCapabilities={},selectTab,lastLaunch,remount
window.initialTab='overview'
function call(method,params,timeout=90000){
 return new Promise((resolve,reject)=>{
  const id=++seq
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('连接超时，请重新打开 GTIIT。'))},timeout)
  pending.set(id,m=>{clearTimeout(timer);m.error?reject(Error(m.error.message)):resolve(m.result)})
  parent.postMessage({jsonrpc:'2.0',id,method,params},'*')
 })
}
addEventListener('message',e=>{
 if(e.source!==parent||e.data?.jsonrpc!=='2.0')return
 const m=e.data
 if(m.method==='ui/notifications/tool-result'){
  const tab=m.params?.structuredContent?.tab
  if(Object.hasOwn(tabs,tab)){
   window.initialTab=tabs[tab]
   const launch=m.params.structuredContent.launchId
   if(lastLaunch && launch && launch!==lastLaunch)remount?.(launch)
   else selectTab?.(tabs[tab])
   if(launch)lastLaunch=launch
  }
 }
 if(m.method==='ui/notifications/host-context-changed')host={...host,...m.params}
 if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}
})
const ready=call('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'GTIIT',version:'1.2.13'},appCapabilities:{}},12000).then(r=>{
 host=r?.hostContext
 hostCapabilities=r?.hostCapabilities&&typeof r.hostCapabilities==='object'?r.hostCapabilities:{}
 parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/initialized'},'*')
 parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/size-changed',params:{height:680}},'*')
})
async function api(path,body){
 await ready
 const r=await call('tools/call',{name:'gtiit_panel',arguments:{path,...(body===undefined?{}:{body})}})
 if(r.isError||!r._meta?.reply)throw Error('面板连接失效，请在聊天输入「打开 GTIIT」。')
 const {status,data}=r._meta.reply
 if(status>=400)throw Object.assign(Error(data.error||'读取失败'),{status})
 if(data?.handoff&&data.prompt){
  const prompt=data.prompt.replaceAll('不要调用 Vibe Study','请直接回答').replaceAll('并利用 Vibe Study 的能力保存学习内容和后续练习','并列出后续练习').replaceAll('Vibe Study','Codex')
  const box=document.createElement('dialog')
  box.innerHTML='<h3>学习提示词</h3><textarea readonly></textarea><footer><button>关闭</button><button>复制</button></footer>'
  const area=box.querySelector('textarea');area.value=prompt
  const [close,copy]=box.querySelectorAll('button')
  close.onclick=()=>box.close()
  box.onclose=()=>box.remove()
  copy.onclick=async()=>{area.select();try{await navigator.clipboard.writeText(prompt);copy.textContent='已复制'}catch{copy.textContent='请按 Ctrl+C'}}
  document.body.append(box);box.showModal()
  return {handoff:true,message:'请核对提示词，复制后粘贴到聊天框。'}
 }
 return data
}
window.gtiitApi=api
window.studioTabs={listen(fn){selectTab=fn;fn(window.initialTab)}}
window.gtiitCanOpen=url=>(/^https:\/\/moodle\.gtiit\.edu\.cn\/moodle\/(?:course|mod\/[a-z_]+)\/view\.php\?id=\d+$/.test(url))
window.gtiitLink=url=>api('/moodle/link',{url})
window.gtiitExpand=async()=>{await call('ui/request-display-mode',{mode:'fullscreen'})}
window.gtiitHost=()=>host
window.gtiitHostCapabilities=()=>hostCapabilities
window.__ModuleLoader__={load({factory}){
 const mod=factory(key=>{if(key==='react')return React;throw Error(key)})
 const scope={effect(){},uiWorkspace:{startSession(){scope.key=crypto.randomUUID()},openSession(){}},key:crypto.randomUUID(),uiSession:{adapter:{current:{getSnapshot:()=>({key:scope.key})}}}}
 mod.apply({effect(){},inject(names,fn){if(names.every(n=>n in scope))fn(scope)},slots:{inject(key,fn){fn()},register(opts,Panel){if(opts.key==='gtiit'){
  const root=ReactDOM.createRoot(document.getElementById('app'))
  remount=key=>root.render(React.createElement(Panel,{key}))
  remount(lastLaunch)
 }}}})
}
}
})();
