import demo from './demo.mjs'
// The live app needs the Supabase chunk before it can start. Without this hint the
// browser only discovers it after running the main script.
const preload={name:'preload-login',apply:'build',transformIndexHtml:{order:'post',handler(_,{bundle}){
 const chunks=Object.values(bundle||{}).filter(c=>c.isDynamicEntry)
 if(!chunks.length)return
 return [...chunks.map(c=>({tag:'link',attrs:{rel:'modulepreload',crossorigin:true,href:'/'+c.fileName},injectTo:'head'})),
 ...(preload.url?[{tag:'link',attrs:{rel:'preconnect',crossorigin:true,href:preload.url},injectTo:'head'}]:[])]
}}}
preload.configResolved=c=>{preload.url=c.env.VITE_SUPABASE_URL}
export default {plugins:[demo(),preload],server:{host:'127.0.0.1',port:5182,strictPort:true,fs:{deny:['.env','.env.*','**/.git/**','**/.demo-db*/**','**/*.pem']}}}
