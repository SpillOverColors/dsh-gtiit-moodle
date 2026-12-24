import {StringDecoder} from 'node:string_decoder'
import {pathToFileURL} from 'node:url'
import {html} from './host/embed.mjs'
import {workspace} from './host/backend.mjs'
import {createSessionStore} from './host/session-store.mjs'
import {ensureProtocolHandler} from './host/win-protocol.mjs'
const UI_URI='ui://gtiit-studio/workspace-v1213-webwork.html'
const VERSION='1.2.13'
const tabs=['overview','schedule','study','mail','subscriptions','downloads','settings']
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false})
const str={type:'string'}
const read={readOnlyHint:true,destructiveHint:false,openWorldHint:false}
const tools=[
 {name:'open_gtiit',title:'GTIIT Moodle',description:'Start the installed GTIIT Moodle plugin when the user says 启动 GTIIT 插件. Show its embedded panel. The plugin manages Moodle login and automatic WeBWorK sync together in one dedicated external browser. Do not start separate browser or chat flows.',inputSchema:schema({tab:{type:'string',enum:tabs}}),annotations:read,_meta:{ui:{resourceUri:UI_URI},'openai/outputTemplate':UI_URI,'openai/ui':{entrypoints:[{type:'global'}]}}},
 {name:'gtiit_panel',description:'Private embedded UI requests only.',inputSchema:schema({path:str,body:{type:'object',additionalProperties:true}},['path']),_meta:{ui:{visibility:['app']},'openai/visibility':'private'}},
 {name:'gtiit_login_url',description:'Only on an explicit GTIIT login request, read the pending Moodle launch URL created by the panel. Legacy diagnostic only. Use the panel for login. Never print the URL. Does not start a login or return a session token.',inputSchema:schema(),annotations:read},
 {name:'webwork_courses',description:'Read enrolled course WeBWorK entry points after the user connects. Each entry includes its expected eight-digit course code. Diagnostic only. The panel handles automatic sync.',inputSchema:schema(),annotations:{...read,openWorldHint:true}},
 {name:'webwork_visible_deadlines',description:'Merge visible future Open Assignments rows from the exact Moodle WeBWorK entry into the current panel schedule in memory only. Supply only coursePath without query/fragment and visible {name,due} text rows.',inputSchema:schema({cmid:{type:'integer'},coursePath:str,rows:{type:'array',maxItems:100,items:schema({name:str,due:str},['name','due'])}},['cmid','coursePath','rows']),annotations:{destructiveHint:false,openWorldHint:false}}
]
const content=text=>[{type:'text',text}]
async function run(ws,name,args){
 if(name==='open_gtiit'){
  const tab=args.tab??'overview'
  if(!tabs.includes(tab))throw Error()
  return {content:content('GTIIT · 登录 Moodle 后自动同步 WeBWorK。'),structuredContent:{tab,launchId:crypto.randomUUID()},_meta:{ui:{resourceUri:UI_URI},'openai/outputTemplate':UI_URI}}
 }
 if(name==='gtiit_panel')return {content:[],_meta:{reply:await ws.request(args)}}
 if(name==='gtiit_login_url')return {content:content(JSON.stringify({url:ws.loginUrl()}))}
 if(name==='webwork_courses')return {content:content(JSON.stringify(await ws.targets()))}
 if(name==='webwork_visible_deadlines')return {content:content(JSON.stringify(ws.ingest(args)))}
 throw Error()
}
const runningAsCli=Boolean(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
export async function serve({input=process.stdin,output=process.stdout,workspaceOptions}={}){
 const ws=workspace(workspaceOptions??(runningAsCli?{sessionStore:createSessionStore(),protocolRegistrar:ensureProtocolHandler}:{}))

  let state='new'
  const send = data=>output.write(JSON.stringify({jsonrpc:'2.0',...data})+'\n')
  async function receive(line) {
    let msg
    try {msg=JSON.parse(line)} catch {send({id:null,error:{code:-32700,message:'Parse error'}});return}
    if (!msg || typeof msg!=='object' || Array.isArray(msg) || msg.jsonrpc!=='2.0' || typeof msg.method!=='string') {send({id:null,error:{code:-32600,message:'Invalid request'}});return}
    if (!Object.hasOwn(msg,'id')) {if(msg.method==='notifications/initialized'&&state==='negotiated')state='ready';return}
    const {id,method,params={}}=msg
    if (typeof id!=='string'&&!Number.isSafeInteger(id)) {send({id:null,error:{code:-32600,message:'Invalid request'}});return}
    if(method==='initialize') {
      if(state!=='new'||typeof params.protocolVersion!=='string'){send({id,error:{code:-32602,message:'Invalid initialization'}});return}
      state='negotiated'
      send({id,result:{protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:{tools:{},resources:{}},serverInfo:{name:'gtiit-studio',version:VERSION}}});return
    }
    if(method==='ping'){send({id,result:{}});return}
    if(state!=='ready'){send({id,error:{code:-32002,message:'Server not initialized'}});return}
    if(method==='tools/list'){send({id,result:{tools}});return}
    if(method==='resources/list'){send({id,result:{resources:[{uri:UI_URI,name:'GTIIT Moodle',mimeType:'text/html;profile=mcp-app'}]}});return}
    if(method==='resources/read'){
      if(params.uri!==UI_URI){send({id,error:{code:-32602,message:'Unknown resource'}});return}
      send({id,result:{contents:[{uri:UI_URI,mimeType:'text/html;profile=mcp-app',text:html(),_meta:{ui:{prefersBorder:true}}}]}});return
    }
    if(method==='tools/call'){
      try{send({id,result:await run(ws,params.name,params.arguments??{})})}catch{send({id,result:{isError:true,content:content('操作未完成，请确认登录状态、课程和输入。')}})}
      return
    }    send({id,error:{code:-32601,message:'Method not found'}})
  }
  const decoder=new StringDecoder('utf8')
  let buffer=''
  for await (const chunk of input){
    buffer+=decoder.write(chunk)
    if(buffer.length>1024*1024){send({id:null,error:{code:-32600,message:'Request too large'}});return}
    let i
    while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);if(line)await receive(line)}
  }
  ws.stop()
}
if (runningAsCli) await serve()
