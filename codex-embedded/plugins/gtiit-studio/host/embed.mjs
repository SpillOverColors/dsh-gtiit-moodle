import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
let page
export function html(){
 if(page)return page
 const js=['react.js','dom.js','adapter.js','../base/client.js'].map(file=>'<script>'+read(file).replaceAll('</script','<\\/script')+'</script>').join('')
 page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('style.css')+'</style><body><main id="app"></main>'+js+'</body></html>'
 return page
}