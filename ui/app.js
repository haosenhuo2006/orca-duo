'use strict'
const $=id=>document.getElementById(id)
const escapeText=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'
const logo=a=>a==='codex'?'<img class="codex" src="codex.svg" alt="">':'<img src="gemini.png" alt="">'
const nameOf=a=>a==='codex'?'Codex':'Gemini'
const timeOf=(s,day=false)=>new Date(s.replace(' ','T')+'Z').toLocaleString(document.documentElement.lang,day?{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}:{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const modes={
 review:[tr("联合分析"),'Workflow',3,tr("双方独立回答，再由 Codex 核对并汇总。")],
 compare:[tr("并排对比"),'GitCompareArrows',2,tr("两份独立回答，互不查看。")],
 discuss:[tr("交叉质疑"),'MessagesSquare',5,tr("双方先独立回答，再互评，最后由 Codex 汇总。")],
 codex:['Codex','',1,tr("单独发给新的 Codex CLI 会话。")],
 gemini:['Gemini','',1,tr("单独发给 Antigravity CLI。")]
}
const states={done:tr("已完成"),running:tr("进行中"),stopped:tr("已停止"),failed:tr("未完成"),pending:tr("等待前置步骤"),ready:tr("等待调度"),dispatched:tr("运行中"),completed:tr("已完成"),blocked:tr("未执行"),ok:tr("已登录"),missing:tr("未安装"),login:tr("待登录"),unknown:tr("待检查")}
const tag=s=>'<span class="tag '+s+'"><i class="dot '+s+'"></i>'+states[s]+'</span>'
const examples=[
 ['FlaskConical',tr("实验设计"),tr("希望验证 VAE 的 KL 权重是否影响重建质量。请设计最小对照实验，写清控制变量、评价指标和可能的混杂因素。")],
 ['Braces',tr("代码审查"),tr("独立检查下面的代码是否存在张量维度或梯度传播错误，给出最小复现和修正方案。\n\n")],
 ['BookOpen',tr("论文质疑"),tr("请找出以下论证中缺失的前提，给出可检验的反例，并区分论文结论和你的推断。\n\n")]
]
let active='',mode='review',current=null,items=[],auth={},models=[],model='',last='',sending=false,busy=false,toastId,loading=false,first=true
let savedPrompt=''
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,3600)}
async function rpc(op,params={}){
 const x=await window.webkit.messageHandlers.duo.postMessage({op,...params})
 if(x.error)throw Error(tr(x.error))
 return x.value
}
window.addEventListener('unhandledrejection',e=>toast(e.reason.message||String(e.reason)))
window.addEventListener('error',e=>toast(e.message))
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i))
const link=kind=>'<svg class="link" viewBox="0 0 70 72" preserveAspectRatio="none" stroke="currentColor" stroke-width="1.3" fill="none"><path d="'+({
 split:'M0 36H13C39 36 30 11 56 11H70M13 36C39 36 30 61 56 61H70',
 join:'M0 11H14C40 11 31 36 57 36H70M0 61H14C40 61 31 36 57 36',
 cross:'M0 11H8C37 11 34 61 62 61H70M0 61H8C37 61 34 11 62 11H70',
 line:'M0 36H70'
})[kind]+'"/></svg>'
function draw(){
 $('modes').innerHTML=Object.entries(modes).map(([k,[title,i]])=>'<button data-mode="'+k+'" class="'+(mode===k?'chosen':'')+'">'+(i?icon(i):logo(k))+title+'</button>').join('')
 const node=(img,text,desc='')=>'<div class="node">'+img+text+(desc?'<small>'+desc+'</small>':'')+'</div>'
 const stack=desc=>'<div class="stack">'+['codex','gemini'].map(a=>node(logo(a),nameOf(a),desc)).join('')+'</div>'
 let flow=node(icon('FileText'),tr("任务"))
 if(modes[mode][2]===1)flow+=link('line')+node(logo(mode),nameOf(mode))+link('line')+node(icon('CircleCheck'),tr("回答"))
 else{
  flow+=link('split')+stack(tr("独立分析"))
  if(mode==='discuss')flow+=link('cross')+stack(tr("互评"))
  flow+=link('join')+(mode==='compare'?node(icon('GitCompareArrows'),tr("并排查看")):node(logo('codex'),tr("Codex 汇总")))
 }
 const picker=mode==='codex'?'':"<select id=\"model\" aria-label=\"" + tr("选择 Gemini 模型") + "\">"+(models.length?models.map(x=>'<option '+(model===x?'selected':'')+'>'+escapeText(x)+'</option>').join(''):"<option>" + tr("Gemini · 自动选择") + "</option>")+'</select>'
 $('workflow').innerHTML='<div class="flow">'+flow+'</div><div class="row flowinfo">'+modes[mode][3]+' · '+modes[mode][2]+(modes[mode][2]===1&&document.documentElement.lang==="en"?" call":tr(" 次调用")) + "<div class=\"grow\"></div>"+picker+'</div>'
 if($('model'))$('model').onchange=()=>model=$('model').value
 input()
}
async function refresh(fetchModels=false){
 if(loading)return
 loading=true
 try{
  $('refresh').disabled=true
  auth=await rpc('health')
  $('auth').innerHTML=['codex','gemini'].map(a=>'<div class="agent">'+logo(a)+nameOf(a)+'<div class="grow"></div>'+(a==='gemini'&&auth[a]==='login'?"<button id=\"login\">" + tr("登录 ↗") + "</button>":tag(auth[a]))+'</div>').join('')
  if($('login'))$('login').onclick=async()=>{await rpc('login');toast(tr("请在终端完成 Google 登录，然后刷新连接。"))}
  if(fetchModels&&auth.gemini==='ok'){
   try{models=await rpc('models')}catch{toast(tr("型号列表暂不可用，发起任务时会重新获取。"));return}
   if(!models.includes(model))model=models.find(x=>x.endsWith('-medium'))||models[0]||''
   draw()
  }
 }finally{loading=false;$('refresh').disabled=false}
}
function historyMode(id) {
 if (document.documentElement.lang==='en') {
  if(id==='review')return 'Review'
  if(id==='discuss')return 'Discuss'
 }
 return modes[id][0]
}
function historyList(){
 const filter=$('filter').value,query=$('search').value.toLowerCase().trim()
 const rows=items.filter(i=>(!filter||i.state===filter)&&i.title.toLowerCase().includes(query))
 const content=rows.map(i=>'<button data-run="'+i.id+'" class="'+(active===i.id?'chosen':'')+'"><div class="title">'+escapeText(i.title)+'</div><div class="row"><i class="dot '+i.state+'"></i>'+'<span class="clip">'+states[i.state]+' · '+historyMode(i.mode)+'</span><time>'+clockLabel(i.created_at)+'</time></div></button>').join('')||'<div class="empty">'+(items.length?tr("没有匹配的任务"):tr("暂无任务"))+'</div>'
 if($('history').innerHTML!==content)$('history').innerHTML=content
}
function openRun(id){
 active=id;last='';current=null
 $('scroll').scrollTop=0;$('compose').hidden=!!id;$('detail').hidden=!id
 $('crumb').textContent=id?tr("任务详情"):tr("新建任务")
 $('top').innerHTML=id?'':'<span class="tag">'+icon('Monitor')+tr(" 本地工作区") + "</span>"
 $('detail').innerHTML=''
 historyList()
 if(id)sync()
 else{$('prompt').focus();input()}
}
function show(d,i){
 current=d
 const key=JSON.stringify([d,i])
 if(last===key)return
 last=key
 const detailsOpen=$('detail').querySelector('details')?.open
 const offsets=Array.from($('detail').querySelectorAll('.result,.prompt')).map(x=>x.scrollTop)
 const b=(id,ico,txt)=>'<button class="outline" id="'+id+'">'+icon(ico)+txt+'</button>'
 $('top').innerHTML=i.state==='running'?b('stop','CircleStop',i.stopped?tr("停止中"):tr("停止任务")):b('retry','SquarePen',tr("编辑重跑"))+b('copyAll','Copy',tr("复制全部"))+"<button id=\"remove\" title=\"" + tr("删除本地记录") + "\">"+icon('Trash2')+'</button>'
 if($('stop')){
  $('stop').disabled=Boolean(i.stopped)
  $('stop').onclick=async()=>{await rpc('stop',{id:i.id});sync()}
 }else{
  $('retry').onclick=()=>draft(i.mode,d.prompt,i.model)
  $('remove').onclick=()=>{pendingDelete=i.id;$('confirm').showModal()}
  $('copyAll').onclick=()=>copy([d.prompt,...d.tasks.map(t=>nameOf(t.agent)+' · '+tr(t.title)+'\n'+t.result)].join('\n\n'))
 }
 let html='<h1>'+modes[i.mode][0]+'</h1><div class="row meta">'+tag(i.state)+'<span>'+timeOf(i.created_at,true)+'</span><span>'+(i.source==='skill'?tr("来自 Codex Skill"):tr("来自面板"))+'</span><span>'+escapeText(i.model)+'</span></div><div class="prompt">'+escapeText(d.prompt)+'</div>'
 html+='<div class="row">'+d.tasks.map(t=>'<div class="step '+t.status+'"></div>').join('')+'<span class="meta">'+d.tasks.filter(t=>t.status==='completed').length+' / '+d.tasks.length+tr(" 已完成") + "</span></div>"
 const groups=[...new Set(d.tasks.map(t=>t.title))]
 for(const [n,title] of groups.entries()){
  html+='<div class="stage"><span>0'+(n+1)+'</span>'+escapeText(tr(title))+'</div><div class="cards">'
  for(const t of d.tasks.filter(t=>t.title===title)){
   html+='<article class="card"><div class="row">'+logo(t.agent)+'<b>'+nameOf(t.agent)+'</b><div class="grow"></div>'+tag(t.status)+(t.result?'<button data-copy="'+t.id+"\" title=\"" + tr("复制结果") + "\">"+icon('Copy')+'</button>':'')+'</div><div class="result">'+escapeText((t.status==='completed'?t.result:tr(t.result))||(t.status==='dispatched'?tr("等待模型返回完整答复…"):states[t.status]))+'</div></article>'
  }
  html+='</div>'
 }
 if(i.state!=='running'&&d.tasks.some(t=>t.status==='completed'))html+=b('follow','MessageSquarePlus',tr("带上回答继续讨论"))
 html+='<details '+(detailsOpen?'open':'')+"><summary>" + tr("运行日志 · ")+d.events.length+'</summary>'+d.events.map(e=>'<p>'+timeOf(e.created_at)+'　'+(e.agent==='coordinator'?tr("分配任务"):escapeText(e.agent))+'　'+escapeText(eventLabel(e.subject))+'</p>').join('')+'</details>'
 $('detail').innerHTML=html
 $('detail').querySelectorAll('.result,.prompt').forEach((x,n)=>x.scrollTop=offsets[n]||0)
 $('detail').querySelectorAll('[data-copy]').forEach(x=>x.onclick=()=>copy(d.tasks.find(t=>t.id===x.dataset.copy).result))
 if($('follow'))$('follow').onclick=()=>draft(i.mode,tr("追问：\n\n原问题：")+d.prompt+'\n\n'+d.tasks.filter(t=>t.status==='completed').map(t=>nameOf(t.agent)+' · '+tr(t.title)+tr("（仅供核对）\n")+t.result).join('\n\n'),i.model,3)
}
function draft(newmode,prompt,choice,pos){
 if(prompt.length>48000){toast(tr("材料超过 48000 字，请手动选取片段。"));return}
 if($('prompt').value.trim()&&$('prompt').value!==prompt){savedPrompt=$('prompt').value;toast(tr("原草稿已暂存，可用 ⌘ ⇧ D 恢复。"))}
 mode=newmode;if(models.includes(choice))model=choice
 $('prompt').value=prompt;draw();openRun('');$('prompt').setSelectionRange(pos??prompt.length,pos??prompt.length)
}
async function sync(){
 if(busy)return
 busy=true
 const id=active
 try{
  const s=await rpc('snapshot',{id})
  items=s.items;historyList()
  if(active!==id)return
  if(id&&s.detail)show(s.detail,items.find(i=>i.id===id))
  else if(id)openRun('')
  else if(first&&items[0]?.state==='running'&&!$('prompt').value)openRun(items[0].id)
  first=false
 }finally{busy=false;if(active!==id&&active)sync()}
}
function input(){
 $('length').textContent=$('prompt').value.length?$('prompt').value.length.toLocaleString()+' / 48,000':''
 $('start').disabled=sending||!$('prompt').value.trim()
}
async function start(){
 if($('start').disabled)return
 const prompt=$('prompt').value
 if((mode!=='codex'&&auth.gemini==='login')||(mode!=='gemini'&&auth.codex==='login')){toast(tr("请先登录对应账号，然后刷新本机连接。"));return}
 sending=true;input()
 try{
  const id=await rpc('start',{mode,prompt,model:mode==='codex'?'':model})
  if($('prompt').value===prompt)$('prompt').value=''
  openRun(id)
 }finally{sending=false;input()}
}
async function copy(text){await rpc('copy',{text});toast(tr("已复制"))}
let pendingDelete=''
$('new').onclick=()=>openRun('')
$('search').oninput=historyList;$('filter').onchange=historyList
$('refresh').onclick=()=>refresh(true)
$('modes').onclick=e=>{const x=e.target.closest('[data-mode]');if(x){mode=x.dataset.mode;draw()}}
$('history').onclick=e=>{const x=e.target.closest('[data-run]');if(x)openRun(x.dataset.run)}
$('examples').innerHTML=examples.map(([i,t],n)=>'<button data-ex="'+n+'">'+icon(i)+t+'</button>').join('')
$('examples').onclick=e=>{const x=e.target.closest('[data-ex]');if(x)draft(mode,examples[x.dataset.ex][2],model)}
$('attach').onclick=async()=>{
 const txt=await rpc('import')
 if($('prompt').value.length+txt.length>48000)return toast(tr("总字数超出限制，请选取片段。"))
 $('prompt').value+=txt;input();$('prompt').focus()
}
$('prompt').oninput=input;$('start').onclick=start
$('keep').onclick=()=>$('confirm').close()
$('erase').onclick=async()=>{await rpc('delete',{id:pendingDelete});$('confirm').close();openRun('');sync()}
document.addEventListener('keydown',e=>{
 if($('confirm').open||!(navigator.userAgent.includes('Mac')?e.metaKey:e.ctrlKey))return
 if(e.key==='Enter'&&!active){e.preventDefault();start()}
 if(e.key==='n'){e.preventDefault();openRun('')}
 if(e.key.toLowerCase()==='d'&&e.shiftKey&&savedPrompt){e.preventDefault();draft(mode,savedPrompt,model)}
})
draw();openRun('');sync();refresh(true)
setInterval(()=>{if(!document.hidden)sync()},1500)
window.addEventListener('focus',()=>{sync();if(auth.gemini==='login')refresh(false)})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})

$('projectHome').onclick=()=>rpc('project')
