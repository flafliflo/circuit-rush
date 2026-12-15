const {spawn}=require('node:child_process')
const [name,...args]=process.argv.slice(2)
if(process.env.SWEEP_WORKER){
 const ts=require('typescript'),fs=require('fs')
 require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
 process.argv.splice(2,1)
 require('./'+name+'.ts')
}else for(const id of args.length?args:['0'])spawn(process.execPath,['--preserve-symlinks','--preserve-symlinks-main',__filename,name,id],{env:{...process.env,SWEEP_WORKER:'1'},stdio:'inherit'}).on('exit',code=>{if(code)process.exitCode=code})
