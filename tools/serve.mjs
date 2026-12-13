// Local-only preview. A seekable narration track needs byte-range responses.
import http from 'node:http'
import { createReadStream, statSync, realpathSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
const types = {'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.m4a':'audio/mp4','.jpg':'image/jpeg'}
const port = Number(process.argv[2] || 8979)
http.createServer((req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(pathname==='/'){res.writeHead(302,{Location:'/wuling/'});res.end();return}
    const url=pathname.endsWith('/') ? pathname+'index.html' : pathname
    if(!/^\/(wuling\/|vendor\/|(?:(?:index|light)\.html|style\.css|[\w-]+\.mjs)$)/.test(url)||url.includes('..')) throw Error()
    const file=realpathSync(resolve(root,'.'+url))
    if(!file.startsWith(root+sep)) throw Error()
    const {size}=statSync(file)
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
    const start=range ? +range[1] : 0, end=range?.[2] ? Math.min(+range[2],size-1) : size-1
    if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
    if(range)res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
    res.writeHead(range?206:200,{'Content-Type':types[extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Content-Length':end-start+1})
    if(req.method==='HEAD')return res.end()
    const stream=createReadStream(file,{start,end})
    res.on('close',()=>stream.destroy())
    stream.on('error',()=>res.destroy()).pipe(res)
  } catch {res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port+'/wuling/'))
