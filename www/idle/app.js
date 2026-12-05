const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let timers=[]; const T=x=>(timers.push(x),x), clearT=()=>{timers.forEach(x=>{clearInterval(x);clearTimeout(x)});timers=[]};
const rnd=(a,b)=>Math.floor(Math.random()*(b-a+1))+a, pick=a=>a[rnd(0,a.length-1)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._x);t._x=setTimeout(()=>t.classList.remove('on'),1700)}
function copy(v){const s=String(v);const f=()=>{const a=document.createElement('textarea');a.value=s;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(e){}a.remove();toast('已复制 ✓')};
 if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(()=>toast('已复制 ✓'),f)}else f()}
let keyHandler=null;
let ac;function beep(f=660,d=.12,type='sine'){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(.16,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}
const store={get:(k,d)=>{try{return JSON.parse(localStorage.getItem('idle_'+k))??d}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem('idle_'+k,JSON.stringify(v))}catch(e){}}};

/* ===== 全站违禁词拦截（一处生效，不用改各个工具） ===== */
(function(){
 const BAN_WORDS=(window.__CONFIG__&&window.__CONFIG__.bannedWords)||[];   /* ← 词条一字未改，已搬到 config/banned-words.json */
 const SEL='#app input, #app textarea, #app select, #app [contenteditable]';
 const val=el=>el.isContentEditable?el.textContent:(el.value==null?'':String(el.value));
 const setVal=(el,v)=>{if(el.isContentEditable)el.textContent=v;else el.value=v};
 const hit=v=>BAN_WORDS.find(w=>String(v).includes(w));
 const scrub=v=>BAN_WORDS.reduce((s,w)=>s.split(w).join(''),String(v));
 const fields=()=>[...document.querySelectorAll(SEL)];
 const stop=e=>{e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation()};
 const warn=w=>{toast('⛔ 含违禁词「'+w+'」，已清除');try{beep(220,.16,'square')}catch(_){ }};
 const guard=(e,scan)=>{
  const el=e.target;
  if(!el||!el.closest||!el.closest('#app'))return;
  let bad=null;
  if(scan)bad=fields().map(f=>({f,w:hit(val(f))})).find(x=>x.w);
  else{const w=hit(val(el));if(w)bad={f:el,w}}
  if(!bad)return;
  stop(e);
  setVal(bad.f,scrub(val(bad.f)));
  warn(bad.w);
  /* 补派一次 input，让页面自己的统计/重绘跟上清洗后的值 */
  try{bad.f.dispatchEvent(new Event('input',{bubbles:true}))}catch(_){ }
 };
 /* 1) 输入/粘贴/改动时即时清除 */
 document.addEventListener('input',e=>guard(e,false),true);
 document.addEventListener('change',e=>guard(e,false),true);
 /* 2) 兜底：点按钮、敲回车前全量扫一遍，脏数据不放行 */
 document.addEventListener('click',e=>{
  if(e.target&&e.target.closest&&e.target.closest('a[href]'))return;  /* 外链照常跳 */
  guard(e,true);
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Enter')guard(e,true)},true);
 window.__BANNED__={BAN_WORDS,hit,scrub};
})();

const TOOLS=[
 {id:'card',ic:'🪪',nm:'加我微信',ds:'名片·长按二维码'},
 {id:'dice',ic:'🎲',nm:'掷骰子',ds:'多颗·多面数'},
 {id:'coin',ic:'🪙',nm:'抛硬币',ds:'选择困难救星'},
 {id:'eat',ic:'🍜',nm:'今天吃啥',ds:'随机决定一顿'},
 {id:'fortune',ic:'🥠',nm:'今日抽签',ds:'宜忌·吉凶'},
 {id:'book',ic:'🔮',nm:'答案之书',ds:'问一句翻一页'},
 {id:'wheel',ic:'🎡',nm:'幸运转盘',ds:'转到啥算啥'},
 {id:'picker',ic:'🙋',nm:'抽人分组',ds:'点名·随机分组'},
 {id:'guess',ic:'🔢',nm:'猜数字',ds:'1~100 几次猜中'},
 {id:'rps',ic:'✊',nm:'石头剪刀布',ds:'跟手机比一场'},
 {id:'memory',ic:'🧠',nm:'记忆翻牌',ds:'16 张配对'},
 {id:'math',ic:'🧮',nm:'口算挑战',ds:'60 秒能拿几分'},
 {id:'reaction',ic:'⚡',nm:'反应测试',ds:'变绿就点'},
 {id:'stopwatch',ic:'⏱️',nm:'秒表',ds:'计时·记圈'},
 {id:'pomodoro',ic:'🍅',nm:'番茄钟',ds:'专注倒计时'},
 {id:'breathe',ic:'🧘',nm:'呼吸引导',ds:'4-4-6 放松'},
 {id:'colors',ic:'🎨',nm:'随机配色',ds:'点色块复制'},
 {id:'password',ic:'🔐',nm:'随机密码',ds:'长度自选'},
 {id:'morse',ic:'📡',nm:'摩斯电码',ds:'还能滴滴播放'},
 {id:'text',ic:'📝',nm:'文本工具箱',ds:'统计·反转·竖排'},
 {id:'date',ic:'🗓️',nm:'日子计算',ds:'进度条·倒数'},
 {id:'bubbles',ic:'🫧',nm:'泡泡纸',ds:'纯解压'},
 {id:'todo',ic:'📋',nm:'待办清单',ds:'本地保存'},
 {id:'piano',ic:'🎹',nm:'叮咚琴',ds:'按 1~8 也行'},
];

const V={
card(){return{h:`
<img class="avatar" src="avatar.jpg" alt="头像" onerror="this.classList.add('hide')">
<div class="mid">Whr0115</div>
<div class="hint">希望是种慢性病，<br>我早已痊愈了。</div>
<div class="qrw" id="qrw"><img src="qr.png" alt="微信二维码" onerror="document.getElementById('qrw').classList.add('empty')"><span class="ph">二维码图片缺失<br>把图片命名为 <b>qr.png</b> 放进 ~/www/</span></div>
<div class="hint">长按识别二维码，或复制下方微信号搜索</div>
<div class="mono" style="text-align:center">我的微信号　<b id="wx">wwhhrr20120115</b></div>
<div class="row"><button class="btn full" id="cp">一键复制微信号</button></div>`,
 i(){const b=$('#cp');b.onclick=()=>{copy($('#wx').textContent.trim());b.textContent='已复制 ✓';T(setTimeout(()=>b.textContent='一键复制微信号',1500))}}}},

dice(){return{h:`
<div class="row"><span class="badge">颗数</span><input class="inp grow" id="n" type="number" value="2" min="1" max="8">
<span class="badge">面数</span><select class="inp grow" id="f"><option>6</option><option>10</option><option>20</option><option>100</option></select></div>
<div class="dice" id="d"></div><button class="btn full" id="go">🎲 掷一把</button>
<div class="hint" id="sum"></div>`,
 i(){const draw=()=>{const n=Math.min(8,Math.max(1,+$('#n').value||1)),f=+$('#f').value,v=Array.from({length:n},()=>rnd(1,f));
 $('#d').innerHTML=v.map(x=>'<i>'+x+'</i>').join('');$('#sum').textContent='合计 '+v.reduce((a,b)=>a+b,0)+'　·　平均 '+(v.reduce((a,b)=>a+b,0)/n).toFixed(1)};
 $('#go').onclick=()=>{let k=0;const t=T(setInterval(()=>{const n=Math.min(8,Math.max(1,+$('#n').value||1)),f=+$('#f').value;
 $('#d').innerHTML=Array.from({length:n},()=>'<i>'+rnd(1,f)+'</i>').join('');if(++k>7){clearInterval(t);draw();beep(880,.08)}},70))};draw()}}},

coin(){let z=0,f=0;return{h:`<div id="coin">🪙</div><div class="mid" id="r">点下面开始</div>
<button class="btn full" id="go">抛一次</button><div class="stat"><span id="s">正面 0 · 反面 0</span></div>`,
 i(){$('#go').onclick=()=>{const c=$('#coin');c.classList.remove('flip');void c.offsetWidth;c.classList.add('flip');
 T(setTimeout(()=>{const w=Math.random()<.5;w?z++:f++;$('#r').textContent=w?'正面':'反面';c.textContent=w?'👑':'🌙';
 $('#s').textContent='正面 '+z+' · 反面 '+f;beep(w?880:520,.1)},600))}}}},

eat(){const def=['黄焖鸡','麻辣烫','汉堡','泡面','食堂','火锅','烤肉','沙拉','饺子','炒饭','不吃了','随缘'];return{h:`
<div class="hint">一行一个，改成你自己的菜单</div>
<textarea id="o">${def.join('\n')}</textarea><div class="big" id="r" style="margin-top:14px">🍽️</div>
<div class="row"><button class="btn grow" id="go">帮我选</button><button class="btn ghost sm" id="cp">复制菜单</button></div>`,
 i(){const list=()=>$('#o').value.split('\n').map(s=>s.trim()).filter(Boolean);
 $('#go').onclick=()=>{const a=list();if(!a.length)return toast('先写点吃的');let k=0;
 const t=T(setInterval(()=>{$('#r').textContent=pick(a);if(++k>11){clearInterval(t);const w=pick(a);$('#r').textContent=w;toast('就吃这个：'+w);beep(990,.12)}},80))};
 $('#cp').onclick=()=>copy($('#o').value)}}},

fortune(){const L=['大吉','中吉','小吉','吉','末吉','凶','小凶'];const Y=['摸鱼','喝奶茶','写代码','晒太阳','早睡','发呆','整理桌面','听歌','散步','吃火锅','看云','给朋友发消息'];
 const J=['加班','熬夜','冲动消费','钻牛角尖','空腹咖啡','乱升级','跟人抬杠','刷短视频到三点'];
 return{h:`<div class="hint" id="d"></div><div class="big" id="l">🥠</div><div class="mid" id="p"></div>
 <div class="row"><button class="btn grow" id="go">今日一签</button><button class="btn ghost grow" id="again">再抽一次</button></div>
 <div class="mono" id="txt"></div>`,
 i(){const draw=(seed)=>{const dt=new Date();const sd=seed?(dt.getFullYear()*372+dt.getMonth()*31+dt.getDate()):null;
 const R=(a,b)=>sd===null?rnd(a,b):(sd*9301+49297)%32767/(32768)*(b-a+1)+a|0;
 const lv=L[Math.min(6,Math.floor(R(0,6.99)))],y=[...Y].sort(()=>Math.random()-.5).slice(0,2),j=[...J].sort(()=>Math.random()-.5).slice(0,2);
 $('#d').textContent=dt.toLocaleDateString('zh-CN')+' · '+'日一二三四五六'[dt.getDay()];
 $('#l').textContent=lv;$('#p').textContent=pick(['今天宜慢一点','别急，会好的','水到渠成','小确幸在路上','先歇会儿']);
 $('#txt').textContent='【宜】'+y.join('　')+'\n【忌】'+j.join('　')+'\n\n签文随机，图一乐，别当真 🙂';beep(720,.1)};
 $('#go').onclick=()=>draw(true);$('#again').onclick=()=>draw(false);draw(true)}}},

book(){const A=['是的','再等等','别想了，去做','不是现在','换个方向','答案你已经知道了','问问朋友','先睡一觉','大胆一点','算了','会顺利的','不划算','值得','三思','顺其自然','明天再说','就它了','别回头'];
 return{h:`<div class="hint">心里默念一个问题，然后翻页</div>
 <input class="inp" id="q" placeholder="比如：今晚要不要吃夜宵？"><div class="big" id="a" style="margin:18px 0">📖</div>
 <button class="btn full" id="go">翻一页</button><div class="hint" id="qq"></div>`,
 i(){$('#go').onclick=()=>{const q=$('#q').value.trim();$('#qq').textContent=q?'「'+q+'」':'（没问也行，书不挑人）';
 $('#a').textContent='· · ·';let k=0;const t=T(setInterval(()=>{$('#a').textContent=['翻阅中','再翻翻','快了'][k%3];if(++k>5){clearInterval(t);$('#a').textContent=pick(A);beep(600,.1)}},220))}}}},

wheel(){const def=['奶茶','摸鱼','散步','看电影','早睡','打游戏','看书','请客'];return{h:`
<div class="hint" id="pin" style="font-size:20px">🔻</div><div id="wheel"><span class="pin">🔻</span></div>
<textarea id="o" style="min-height:70px">${def.join('\n')}</textarea><div class="mid" id="r" style="margin:12px 0">转一下？</div>
<button class="btn full" id="go">🎡 开转</button>`,
 i(){let deg=0;const build=()=>{const a=$('#o').value.split('\n').map(s=>s.trim()).filter(Boolean);if(!a.length)return[];
 const cs=['#ff8a80','#ffd180','#ffff8d','#b9f6ca','#80d8ff','#b388ff','#f8bbd0','#c5e1a5'];
 const n=Math.min(12,a.length);$('#wheel').style.background='conic-gradient('+Array.from({length:n},(_,i)=>cs[i%8]+' '+(i*360/n)+'deg '+((i+1)*360/n)+'deg').join(',')+')';return a.slice(0,n)};
 build();$('#o').oninput=build;
 $('#go').onclick=()=>{const a=build();if(!a.length)return toast('先写几个选项');
 deg+=rnd(5,8)*360+rnd(0,359);$('#wheel').style.transform='rotate('+deg+'deg)';$('#r').textContent='转动中…';
 T(setTimeout(()=>{const n=a.length,idx=Math.floor(((360-(deg%360))/ (360/n))%n);$('#r').textContent='🎯 '+a[idx];toast('转到：'+a[idx]);beep(920,.15)},4100))}}}},

picker(){return{h:`<div class="hint">一行一个名字</div><textarea id="o">张三\n李四\n王五\n赵六\n我</textarea>
<div class="big" id="r" style="margin:14px 0">🙋</div>
<div class="row"><button class="btn grow" id="one">抽一个</button><span class="badge">分成</span><input class="inp" id="g" type="number" value="2" min="1" max="10" style="width:70px"><span class="badge">组</span><button class="btn grow ghost" id="grp">随机分组</button></div>
<div class="mono" id="out"></div>`,
 i(){const list=()=>$('#o').value.split('\n').map(s=>s.trim()).filter(Boolean);
 $('#one').onclick=()=>{const src=list();if(!src.length)return toast('先写几个名字');let k=0;
 const t=T(setInterval(()=>{$('#r').textContent=pick(src);if(++k>10){clearInterval(t);const w=pick(src);$('#r').textContent=w;toast('就你了：'+w);beep(900,.1)}},70))};
 $('#grp').onclick=()=>{if(!list().length)return toast('先写几个名字');
 const a=[...list()].sort(()=>Math.random()-.5),n=Math.min(10,Math.max(1,+$('#g').value||2));
 const gs=Array.from({length:n},()=>[]);a.forEach((x,i)=>gs[i%n].push(x));
 $('#out').textContent=gs.map((g,i)=>'第'+(i+1)+'组：'+(g.join('、')||'（空）')).join('\n')}}}},

guess(){let n=0,c=0;return{h:`<div class="hint">我心里想了 1~100 的一个数</div>
<div class="row"><input class="inp grow" id="v" type="number" placeholder="猜一个"><button class="btn" id="go">提交</button></div>
<div class="mid" id="r">开始吧</div><div class="stat"><span id="s">已猜 0 次</span><button class="btn ghost sm" id="re">重开</button></div>`,
 i(){const reset=()=>{n=rnd(1,100);c=0;$('#s').textContent='已猜 0 次';$('#r').textContent='开始吧';$('#v').value=''};
 $('#go').onclick=()=>{const v=+$('#v').value;if(!v||v<1||v>100)return toast('填 1~100');c++;
 $('#s').textContent='已猜 '+c+' 次';$('#r').textContent=v===n?'🎉 猜中了！就是 '+n:v<n?'📈 小了，往大猜':'📉 大了，往小猜';
 if(v===n)beep(1046,.2);$('#v').select()};$('#re').onclick=reset;reset()}}},

rps(){const A=['✊','✌️','🖐️'],N=['石头','剪刀','布'];let w=0,l=0,d=0;return{h:`
<div class="big" id="p">✊ vs ❓</div><div class="mid" id="r">出个手</div>
<div class="mini" style="grid-template-columns:repeat(3,1fr);margin:14px 0">${A.map((a,i)=>`<button data-i="${i}">${a}</button>`).join('')}</div>
<div class="stat"><span id="s">胜 0 · 负 0 · 平 0</span><button class="btn ghost sm" id="re">清零</button></div>`,
 i(){$$('#app .mini button').forEach(b=>b.onclick=()=>{const me=+b.dataset.i,pc=rnd(0,2);
 $('#p').textContent=A[me]+' vs '+A[pc];const res=(me-pc+3)%3;
 if(res===0){d++;$('#r').textContent='平局，再来'}else if(res===1){w++;$('#r').textContent='你赢了 🎉';beep(900,.1)}else{l++;$('#r').textContent='手机赢了 🤖';beep(300,.12)}
 $('#s').textContent='胜 '+w+' · 负 '+l+' · 平 '+d});$('#re').onclick=()=>{w=l=d=0;$('#s').textContent='胜 0 · 负 0 · 平 0';$('#r').textContent='出个手'}}}},

memory(){const E=['🍎','🍋','🍇','🍉','🍒','🥑','🍑','🥝'];return{h:`
<div class="stat"><span id="s">步数 0 · 配对 0/8</span><button class="btn ghost sm" id="re">重开</button></div>
<div class="mini" id="g" style="grid-template-columns:repeat(4,1fr)"></div><div class="hint">点开两张，一样的就消掉</div>`,
 i(){let deck,open=[],lock=false,step=0,done=0;
 const start=()=>{deck=[...E,...E].sort(()=>Math.random()-.5).map((e,i)=>({e,i,ok:false}));open=[];lock=false;step=0;done=0;paint();upd()};
 const upd=()=>$('#s').textContent='步数 '+step+' · 配对 '+done+'/8';
 const paint=()=>{$('#g').innerHTML=deck.map(c=>'<button data-i="'+c.i+'" style="font-size:22px">'+(c.ok?'✅':(open.includes(c.i)?c.e:'❓'))+'</button>').join('');
 $$('#g button').forEach(b=>b.onclick=()=>{const i=+b.dataset.i,c=deck[i];if(lock||c.ok||open.includes(i))return;
 open.push(i);paint();if(open.length===2){step++;upd();lock=true;const[a,z]=open.map(k=>deck[k]);
 if(a.e===z.e){T(setTimeout(()=>{a.ok=z.ok=true;done++;open=[];lock=false;paint();upd();beep(880,.08);
 if(done===8){toast('全配对完成！');beep(1046,.3)}},180))}else{T(setTimeout(()=>{open=[];lock=false;paint()},600))}}})};
 $('#re').onclick=start;start()}}},

math(){let score=0,combo=0,left=60,ans=0;return{h:`
<div class="stat"><span id="s">得分 0 · 连击 0 · 剩余 60s</span></div>
<div class="big" id="q">准备好了？</div>
<div class="row"><input class="inp grow" id="v" type="number" placeholder="答案"><button class="btn" id="ok">提交</button></div>
<div class="mid" id="r"></div><button class="btn full ghost" id="go" style="margin-top:10px">开始 60 秒</button>`,
 i(){const next=()=>{const t=rnd(1,3),a=rnd(2,99),b=t===3?rnd(2,9):rnd(2,99);
 if(t===1){ans=a+b;$('#q').textContent=a+' + '+b+' = ?'}
 else if(t===2){const x=Math.max(a,b),y=Math.min(a,b);ans=x-y;$('#q').textContent=x+' − '+y+' = ?'}
 else{ans=a*b;$('#q').textContent=a+' × '+b+' = ?'}
 $('#v').value='';$('#v').focus()};
 const upd=()=>$('#s').textContent='得分 '+score+' · 连击 '+combo+' · 剩余 '+left+'s';
 $('#ok').onclick=()=>{if(left<=0)return;if(+$('#v').value===ans){score+=10+combo;combo++;$('#r').textContent='✅ 对！';beep(900,.07)}else{combo=0;$('#r').textContent='❌ 是 '+ans};upd();next()};
 $('#go').onclick=()=>{score=combo=0;left=60;upd();next();$('#r').textContent='';
 T(setInterval(()=>{left--;upd();if(left<=0){$('#q').textContent='⏰ 结束，得分 '+score;$('#r').textContent='点「开始 60 秒」再来';beep(400,.3)}},1000))}}}},

reaction(){let best=store.get('react',0),t0=0,state=0,wait=null;return{h:`
<div class="react" id="box">点这里开始</div>
<div class="stat"><span id="s">最佳：${best?best+' ms':'暂无'}</span></div>
<div class="hint">变绿立刻点，别抢跑</div>`,
 i(){const b=$('#box');const cancel=()=>{if(wait!==null){clearTimeout(wait);wait=null}};
 b.onclick=()=>{
 if(state===0){state=1;b.className='react wait';b.textContent='等绿色…';
 wait=T(setTimeout(()=>{wait=null;state=2;b.className='react go';b.textContent='点！';t0=Date.now();beep(1000,.05)},rnd(1200,4000)))}
 else if(state===1){cancel();state=0;b.className='react';b.textContent='抢跑了 😅 再点重来'}
 else{const ms=Date.now()-t0;state=0;b.className='react';b.textContent=ms+' ms　再点重来';
 if(!best||ms<best){best=ms;store.set('react',ms);toast('新纪录！')}$('#s').textContent='最佳：'+best+' ms'}}}}},

stopwatch(){let t=0,run=false,laps=[];return{h:`
<div class="big" id="t">00:00.00</div>
<div class="row"><button class="btn grow" id="go">开始</button><button class="btn ghost grow" id="lap">记圈</button><button class="btn ghost grow" id="re">归零</button></div>
<div class="list" id="l"></div>`,
 i(){const fmt=x=>{const m=String(Math.floor(x/6000)).padStart(2,'0'),s=String(Math.floor(x/100)%60).padStart(2,'0'),c=String(x%100).padStart(2,'0');return m+':'+s+'.'+c};
 const tick=()=>$('#t').textContent=fmt(t);
 const lapsPaint=()=>$('#l').innerHTML=laps.map((v,i)=>'<div class="item">第 '+(laps.length-i)+' 圈　<b>'+fmt(v)+'</b></div>').join('');
 T(setInterval(()=>{if(run){t++;tick()}},10));
 $('#go').onclick=()=>{run=!run;$('#go').textContent=run?'暂停':'继续'};
 $('#lap').onclick=()=>{laps.unshift(t);lapsPaint()};
 $('#re').onclick=()=>{run=false;t=0;laps=[];$('#go').textContent='开始';tick();lapsPaint()};tick();lapsPaint()}}},

pomodoro(){let left=0,run=false;return{h:`
<div class="row"><span class="badge">分钟</span><input class="inp grow" id="m" type="number" value="25" min="1" max="120"></div>
<div class="big" id="t">25:00</div><div class="bar"><i id="bar" style="width:100%"></i></div>
<div class="row"><button class="btn grow" id="go">开始</button><button class="btn ghost grow" id="re">重置</button></div>
<div class="hint">专注完给自己倒杯水 🥤</div>`,
 i(){const total=()=>(Math.min(120,Math.max(1,+$('#m').value||25))*60);
 const paint=()=>{const m=String(Math.floor(left/60)).padStart(2,'0'),s=String(left%60).padStart(2,'0');
 $('#t').textContent=m+':'+s;$('#bar').style.width=(left/total()*100)+'%'};
 T(setInterval(()=>{if(run&&left>0){left--;paint();if(left===0){run=false;$('#go').textContent='开始';toast('时间到！起来动动 🍅');beep(880,.2);T(setTimeout(()=>beep(1046,.3),250))}}},1000));
 $('#go').onclick=()=>{if(!left)left=total();run=!run;$('#go').textContent=run?'暂停':'继续';paint()};
 $('#re').onclick=()=>{run=false;left=total();$('#go').textContent='开始';paint()};left=total();paint()}}},

breathe(){const S=[['吸气',4,1],['屏住',4,1],['呼气',6,.62]];return{h:`
<div class="hint">4 秒吸 · 4 秒停 · 6 秒呼，跟着圆圈来</div>
<div id="breath">准备</div><div class="mid" id="r" style="margin-top:12px"></div>
<div class="row"><button class="btn grow" id="go">开始</button><button class="btn ghost grow" id="stop">停</button></div>`,
 i(){let i=0,on=false;const step=()=>{if(!on)return;const[n,sec,scale]=S[i];const b=$('#breath');
 b.style.transition='transform '+sec+'s linear';b.style.transform='scale('+scale+')';b.textContent=n;$('#r').textContent=n+' · '+sec+' 秒';
 if(n==='吸气')beep(520,.15);if(n==='呼气')beep(360,.2);i=(i+1)%3;T(setTimeout(step,sec*1000))};
 $('#go').onclick=()=>{if(on)return;on=true;i=0;step()};
 $('#stop').onclick=()=>{on=false;$('#breath').style.transform='scale(.62)';$('#breath').textContent='准备';$('#r').textContent=''}}}},

colors(){return{h:`<div class="swatches" id="s"></div>
<div class="row"><button class="btn grow" id="go">换一套</button><button class="btn ghost grow" id="cp">复制全部</button></div>
<div class="mono" id="out"></div><div class="hint">点单个色块复制 HEX</div>`,
 i(){let cur=[];const draw=()=>{const h=rnd(0,359),mode=pick(['analog','triad','mono']);
 const hs=mode==='analog'?[0,18,36,54,72].map(x=>(h+x)%360):mode==='triad'?[0,120,240,30,210].map(x=>(h+x)%360):[0,0,0,0,0];
 cur=hs.map((x,i)=>{const l=mode==='mono'?[28,42,56,70,84][i]:[52,60,66,72,80][i];return hsl(x,rnd(55,80),l)});
 $('#s').innerHTML=cur.map(c=>'<div style="background:'+c+'" data-c="'+c+'">'+c+'</div>').join('');
 $('#out').textContent=cur.join('　');$$('#s div').forEach(d=>d.onclick=()=>copy(d.dataset.c))};
 function hsl(h,s,l){s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l);
 const f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));
 return '#'+[f(0),f(8),f(4)].map(x=>Math.round(255*x).toString(16).padStart(2,'0')).join('').toUpperCase()}
 $('#go').onclick=draw;$('#cp').onclick=()=>copy(cur.join('\n'));draw()}}},

password(){return{h:`
<div class="row"><span class="badge">长度 <b id="lv">16</b></span><input class="grow" id="len" type="range" min="6" max="48" value="16"></div>
<div class="row"><label><input type="checkbox" id="u" checked> A-Z</label><label><input type="checkbox" id="d" checked> 0-9</label><label><input type="checkbox" id="s" checked> 符号</label></div>
<div class="mono" id="out" style="font-size:17px;text-align:center"></div>
<div class="row"><button class="btn grow" id="go">换一个</button><button class="btn ghost grow" id="cp">复制</button></div>
<div class="hint" id="tip"></div>`,
 i(){$('#len').oninput=()=>{$('#lv').textContent=$('#len').value;gen()};
 const gen=()=>{const L=+( $('#len').value),base='abcdefghijkmnopqrstuvwxyz',U='ABCDEFGHJKLMNPQRSTUVWXYZ',D='23456789',S='!@#$%^&*-_=+?';
 let pool=base,need=[pick(base)];if($('#u').checked){pool+=U;need.push(pick(U))}if($('#d').checked){pool+=D;need.push(pick(D))}if($('#s').checked){pool+=S;need.push(pick(S))}
 let a=need.concat(Array.from({length:Math.max(0,L-need.length)},()=>pick([...pool]))).sort(()=>Math.random()-.5);
 const v=a.slice(0,L).join('');$('#out').textContent=v;$('#tip').textContent='强度：'+(L>=20&&need.length>=4?'💪 很硬':L>=12?'👍 够用':'⚠️ 有点短');return v};
 $('#go').onclick=gen;$('#cp').onclick=()=>copy($('#out').textContent);gen()}}},

morse(){const M={A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',I:'..',J:'.---',K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',P:'.--.',Q:'--.-',R:'.-.',S:'...',T:'-',U:'..-',V:'...-',W:'.--',X:'-..-',Y:'-.--',Z:'--..',0:'-----',1:'.----',2:'..---',3:'...--',4:'....-',5:'.....',6:'-....',7:'--...',8:'---..',9:'----.'};
 return{h:`<div class="hint">仅支持英文字母和数字，空格分词</div>
 <input class="inp" id="t" value="HELLO WORLD"><div class="mono" id="out"></div>
 <div class="row"><button class="btn grow" id="go">转换</button><button class="btn ghost grow" id="cp">复制</button><button class="btn ghost grow" id="play">▶ 播放</button></div>`,
 i(){const conv=()=>$('#t').value.toUpperCase().split('').map(c=>c===' '?'/':M[c]||'').filter(Boolean).join(' ');
 $('#go').onclick=()=>{$('#out').textContent=conv();beep(700,.06)};
 $('#cp').onclick=()=>copy(conv());
 $('#play').onclick=()=>{const s=conv();let t=0;s.split('').forEach(c=>{if(c==='.'){T(setTimeout(()=>beep(720,.08,'square'),t));t+=140}
 else if(c==='-'){T(setTimeout(()=>beep(720,.24,'square'),t));t+=320}else t+=140});toast('播放中 📡')};$('#go').click()}}},

text(){return{h:`<textarea id="t" placeholder="随便粘点东西进来">闲得慌
Idle Time
闲得慌</textarea>
<div class="stat" id="s"></div><div class="mono" id="out" style="display:none"></div>
<div class="row"><button class="btn sm" data-a="rev">倒着写</button><button class="btn sm" data-a="uniq">行去重</button><button class="btn sm" data-a="clean">去空行</button><button class="btn sm" data-a="vert">竖排</button><button class="btn sm" data-a="wide">全角</button><button class="btn sm ghost" data-a="cp">复制结果</button><button class="btn sm ghost" data-a="clr">清空</button></div>`,
 i(){const stat=()=>{const v=$('#t').value,zh=(v.match(/[\u4e00-\u9fa5]/g)||[]).length,en=(v.match(/[a-zA-Z]+/g)||[]).length;
 $('#s').innerHTML='<span>字符 '+v.length+'</span><span>汉字 '+zh+'</span><span>英文词 '+en+'</span><span>行 '+v.split('\n').length+'</span><span>字节 '+new Blob([v]).size+'</span>'};
 $('#t').oninput=()=>{stat();$('#out').style.display='none'};
 $$('#app [data-a]').forEach(b=>b.onclick=()=>{const v=$('#t').value,a=b.dataset.a;let r=v;
 if(a==='rev')r=[...v].reverse().join('');
 if(a==='uniq')r=[...new Set(v.split('\n'))].join('\n');
 if(a==='clean')r=v.split('\n').filter(x=>x.trim()).join('\n');
 if(a==='vert')r=[...v.replace(/\n/g,'')].join('\n');
 if(a==='wide')r=v.replace(/ /g,'　').replace(/[\x21-\x7E]/g,c=>String.fromCharCode(c.charCodeAt(0)+65248));
 if(a==='cp')return copy($('#out').textContent||v);
 if(a==='clr'){$('#t').value='';stat();$('#out').style.display='none';return}
 $('#out').style.display='block';$('#out').textContent=r;toast('搞定 ✓')});stat()}}},

date(){return{h:`<div class="mid" id="today"></div><div class="hint">今年已经过去</div>
<div class="bar"><i id="bar"></i></div><div class="big" id="pct"></div><div class="line"></div>
<div class="row"><span class="badge">挑个日子</span><input class="inp grow" id="d" type="date"></div>
<div class="mid" id="r" style="margin-top:10px"></div><div class="row"><button class="btn ghost sm" data-q="100">100 天后</button><button class="btn ghost sm" data-q="1000">1000 天后</button><button class="btn ghost sm" data-q="10000">10000 天后</button></div>`,
 i(){const now=new Date(),y=now.getFullYear(),s=new Date(y,0,1),e=new Date(y+1,0,1);
 const p=(now-s)/(e-s)*100;$('#today').textContent=now.toLocaleDateString('zh-CN')+'　星期'+'日一二三四五六'[now.getDay()];
 $('#bar').style.width=p+'%';$('#pct').textContent=p.toFixed(2)+' %';
 $('#d').value=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const show=()=>{const d=new Date($('#d').value+'T00:00:00');if(isNaN(d))return;
 const diff=Math.round((d-now)/86400000);$('#r').textContent=(diff>0?'还有 '+diff+' 天':diff<0?'已经过去 '+(-diff)+' 天':'就是今天！')+'　·　那天是星期'+'日一二三四五六'[d.getDay()]};
 $('#d').onchange=show;$$('#app [data-q]').forEach(b=>b.onclick=()=>{const d=new Date(now.getTime()+ +b.dataset.q*86400000);
 $('#d').value=d.toISOString().slice(0,10);show()});show()}}},

bubbles(){return{h:`<div class="stat"><span id="s">已按 0 / 48</span><button class="btn ghost sm" id="re">再来一张</button></div>
<div class="bubbles" id="g"></div><div class="hint" id="tip">按完就没了，别急</div>`,
 i(){const start=()=>{$('#g').innerHTML=Array.from({length:48},(_,i)=>'<i data-i="'+i+'"></i>').join('');$('#s').textContent='已按 0 / 48';$('#tip').textContent='按完就没了，别急';
 let n=0;$$('#g i').forEach(b=>b.onclick=()=>{if(b.classList.contains('pop'))return;b.classList.add('pop');n++;beep(rnd(400,900),.045,'sine');
 $('#s').textContent='已按 '+n+' / 48';if(n===48){$('#tip').textContent='🎉 全按完了，舒服了没';toast('解压完成');beep(1046,.25)}})};
 $('#re').onclick=start;start()}}},

todo(){return{h:`<div class="row"><input class="inp grow" id="v" placeholder="想干点啥…"><button class="btn" id="add">加</button></div>
<div class="list" id="l"></div><div class="row"><button class="btn ghost sm" id="clr">清掉已完成</button><span class="badge" id="s"></span></div>`,
 i(){let a=store.get('todo',[]);const save=()=>store.set('todo',a),paint=()=>{
 $('#l').innerHTML=a.length?a.map((x,i)=>'<div class="item '+(x.done?'done':'')+'" data-i="'+i+'"><span>'+(x.done?'✅':'⬜')+'</span>'+esc(x.t)+'<span class="x" data-x="'+i+'">✕</span></div>').join(''):'<div class="hint">空的，挺好 🌿</div>';
 $('#s').textContent='共 '+a.length+' 条 · 待办 '+a.filter(x=>!x.done).length;
 $$('#l .item').forEach(d=>d.onclick=e=>{if(e.target.dataset.x!==undefined){a.splice(+e.target.dataset.x,1)}else{a[+d.dataset.i].done=!a[+d.dataset.i].done}save();paint()})};
 $('#add').onclick=()=>{const v=$('#v').value.trim();if(!v)return;a.unshift({t:v,done:false});$('#v').value='';save();paint()};
 $('#v').onkeydown=e=>{if(e.key==='Enter')$('#add').click()};$('#clr').onclick=()=>{a=a.filter(x=>!x.done);save();paint()};paint()}}},

piano(){const F=[261.6,293.7,329.6,349.2,392,440,493.9,523.3],N=['Do','Re','Mi','Fa','Sol','La','Si','Do↑'];
 return{h:`<div class="hint">点按键，或敲键盘 1~8</div><div class="mini" style="grid-template-columns:repeat(4,1fr)">${N.map((n,i)=>`<button data-i="${i}">${i+1}<br><small>${n}</small></button>`).join('')}</div>
<div class="mono" id="log">来弹一句 🎵</div>`,
 i(){const hit=i=>{beep(F[i],.35,'sine');const b=$('#app [data-i="'+i+'"]');if(b){b.style.background='#07c160';b.style.color='#fff';T(setTimeout(()=>{b.style.background='';b.style.color=''},180))}
 const l=$('#log');l.textContent=(l.textContent==='来弹一句 🎵'?'':l.textContent+' ')+N[i];if(l.textContent.length>80)l.textContent=N[i]};
 $$('#app .mini button').forEach(b=>b.onclick=()=>hit(+b.dataset.i));
 keyHandler=e=>{if(/^[1-8]$/.test(e.key))hit(+e.key-1)};
 window.addEventListener('keydown',keyHandler)}}}
};

function home(){clearT();if(keyHandler){window.removeEventListener('keydown',keyHandler);keyHandler=null}
 const q=store.get('q','');
 $('#app').innerHTML=`<div class="head"><h1 id="logo">人类无聊行为观察报告</h1><span class="sp"></span><span class="badge" id="online-badge">在线 …</span><span class="badge">${TOOLS.length} 个</span></div>
 <div class="sub" id="sub"></div>
 <input class="inp" id="q" placeholder="🔍 找功能…" value="${esc(q)}">
 <div class="row"><button class="btn grow" id="rand">不知道干啥就给我愣着</button><button class="btn ghost grow" id="wx">🪪 直接加微信</button></div>
 <div class="row home-trio"><button class="btn ghost grow" id="msg-open">📮 留言板</button><button class="btn ghost grow" id="game-dice">🎲 联机掷骰</button><button class="btn ghost grow" id="game-bubble">🫧 联机抢泡泡</button></div>
 <div class="line"></div><div class="grid" id="grid"></div>
 <div class="hint" style="margin-top:16px">
  有任何 bug 不支持任何反馈 有问题请去精神病院 想要更多功能 请访问
  <a href="https://www.sdmhc.com.cn/" target="_blank" rel="noopener" style="color:#07c160;text-decoration:underline;cursor:pointer">https://www.sdmhc.com.cn/</a>
</div>`;
 $('#sub').textContent='精神病指数 '+rnd(60,100)+'%　·　'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+' 打开的第 '+ window.__visitTotal() +' 次';
 store.set('visits',store.get('visits',0)+1);
 const paint=()=>{const k=$('#q').value.trim().toLowerCase();store.set('q',$('#q').value);
 const a=TOOLS.filter(t=>!k||(t.nm+t.ds+t.id).toLowerCase().includes(k));
 $('#grid').innerHTML=a.length?a.map(t=>`<div class="tile" data-id="${t.id}"><div class="ic">${t.ic}</div><div class="nm">${t.nm}</div><div class="ds">${t.ds}</div></div>`).join(''):'<div class="hint">再乱填打死你</div>';
 $$('#grid .tile').forEach(d=>d.onclick=()=>location.hash=d.dataset.id)};
 $('#q').oninput=paint;paint();
 $('#rand').onclick=()=>location.hash=pick(TOOLS).id;$('#wx').onclick=()=>location.hash='card';
 let n=0;$('#logo').onclick=()=>{if(++n>=5){n=0;for(let i=0;i<28;i++){const s=document.createElement('div');s.className='conf';s.textContent=pick(['🎉','✨','🎊','💚','🫧']);s.style.left=rnd(0,100)+'vw';s.style.animationDelay=(Math.random()*.6)+'s';document.body.appendChild(s);T(setTimeout(()=>s.remove(),3200))}toast('彩蛋：这么闲得慌的话 抓紧写数学去吧 🎉');beep(1046,.2)}}};

function open(id){const t=TOOLS.find(x=>x.id===id);if(!t)return home();clearT();
 if(keyHandler){window.removeEventListener('keydown',keyHandler);keyHandler=null}
 const v=V[id](),back='<div class="row"><button class="btn ghost sm" id="back">← 全部功能</button><span class="badge">'+t.ic+' '+t.nm+'</span></div><div class="line"></div>';
 $('#app').innerHTML=back+'<div id="body">'+v.h+'</div>';$('#back').onclick=()=>location.hash='';
 try{v.i()}catch(e){console.error(e);$('#body').insertAdjacentHTML('beforeend','<div class="hint">网站都累了，你还玩？滚回去写作业去。</div>')}}

function route(){const id=location.hash.replace(/^#/,'');id&&V[id]?open(id):home()}
window.addEventListener('hashchange',route);
