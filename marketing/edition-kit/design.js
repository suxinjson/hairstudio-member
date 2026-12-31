const logo='<img class="logo" src="brand/smile.svg" alt=""><img class="logo inverse" src="brand/smile-light.svg" alt="">';
const icon=id=>'<img class="glyph" src="icons/'+id+'.svg" alt="">';
const actions=items=>'<div class="actions">'+items.map(([id,text])=>'<div>'+icon(id)+text+'</div>').join('')+'</div>';
const editionIcons=['device','backup','team','chart'];
const details={
 '07-basic':['sale','ledger','export'],
 '08-plus':['device','calendar','backup'],
 '09-standard':['team','voice','calendar'],
 '10-pro':['chart','speaker','calendar']
};
const arrow='<svg viewBox="0 0 40 40"><path d="M4 20h31m-12-12 12 12-12 12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const head=t=>`<header><div class="brand">${logo}会员管家</div><span>${t}</span></header>`;
const foot=(l,r='')=>`<footer><span>${l}</span><span>${r}</span></footer>`;
const at=(x,y,html,style='')=>`<div class="abs" style="left:${x}px;top:${y}px;${style}">${html}</div>`;
const phone=(asset,x,y,w,r=0)=>`<div class="phone" style="width:${w}px;left:${x}px;top:${y}px;transform:rotate(${r}deg)"><img src="assets/${asset}.png"></div>`;
const ring=(x,y,d)=>`<div class="circle" style="top:${y}px;left:${x}px;width:${d}px;height:${d}px"></div>`;
const photo='<img class="photo" src="assets/salon.png"><div class="shade"></div>';
const list=(items,icons)=>'<div class="features">'+items.map((s,i)=>'<div>'+icon(icons[i])+s+'</div>').join('')+'</div>';
const slides=[];
function add(name,title,cls,html,style=''){slides.push({name,title,html:`<article class="${cls}" style="${style}">${html}</article>`})}
const demo='演示数据', preview='版本规划 · 建议价';
add('01-main','主图 A · 手机收银','hero lime',
head('单店收银软件')+ring(551,126,1030)+ring(628,203,876)+
at(67,229,'<h1>会员管理<br><em class="stroke">手机收银</em></h1>'+actions([['balance','查余额'],['recharge','办充值'],['sale','记消费']]))+
at(74,869,'<b>一个人开店，或多人轮班</b><br>按需选单机或云端','font-size:38px;line-height:1.65')+
phone('members',697,204,438,5)+foot('安卓手机界面  /  演示数据'));
add('02-salon','主图 B · 发廊场景','dark hero',
photo+head('美发工作室')+at(70,257,'<h1 style="font-size:119px">这次剪完<br><em>还剩多少？</em></h1><p class="tag">手机查会员余额</p>')+
at(72,940,'<div class="steps flow">'+icon("member")+'查会员'+arrow+icon("service")+'选项目'+arrow+icon("sale")+'核对扣款</div>')+foot('会员储值与收银软件','AI 场景示意'),'--bg:#093e33');
add('03-service','操作详情 · 选项目','cream',head('会员消费   /   01')+
at(69,226,'<h2>洗剪吹<br><em>点选就能记</em></h2><p style="margin-top:45px;line-height:1.7">把店里的常用服务设好价<br>结账时直接选项目</p>')+
at(72,746,'<div class="steps">'+icon('service')+'洗剪吹 × 1</div><em class="bigdata">¥35.00</em>','border-top:3px solid;width:476px;padding-top:30px')+
ring(601,150,970)+phone('service',668,160,459,-3)+foot('手机界面  /  '+demo));
add('04-review','操作详情 · 扣前核对','dark',head('会员消费   /   02')+
at(68,202,'<h2>扣多少，<em>还剩多少</em></h2><p style="margin-top:26px;font-size:40px">确认前，先和顾客一起核对。</p>')+
`<div class="crop" style="left:74px;top:480px;width:587px;height:542px"><img style="width:642px;margin:-536px 0 0 -27px" src="assets/review.png"></div>`+
at(724,520,'<p>原余额　¥125</p><p style="margin:28px 0 42px">洗剪吹　− ¥35</p><hr><p style="margin:40px 0 14px">扣后剩余</p><em class="bigdata" style="font-size:146px">¥90</em>','width:395px;font-size:41px')+
foot('核对页局部  /  '+demo,'确认后才提交'));
add('05-report','经营报表 · 收工对账','lime',head('日常对账')+
at(68,219,'<h2>今天收了多少<br><em>用了多少？</em></h2><p style="margin-top:36px">实收充值和消费扣款分开看</p>')+
`<div class="paper" style="top:614px;left:80px;width:500px;transform:rotate(-3deg)"><div class="steps">${icon("chart")}今日收支</div><hr><div class="row">实收充值<b>¥530</b></div><div class="row">充值赠送<b>¥60</b></div><div class="row">消费扣款<b>¥238</b></div></div>`+
phone('report',700,177,439,3)+foot('经营概览  /  '+demo));
add('06-choice','购买前 · 单机还是云端','cream',head('选购指南')+
at(67,194,'<h2>几个人一起记账？</h2>')+
at(74,400,'<h3>一台手机<br>自己管账</h3><p style="margin-top:42px">选独立离线账本</p>'+list(['安卓单机记账','断网也能充值、消费','主账保存在本机'],['device','sale','ledger']),'background:#ddfa6e;padding:50px;width:515px;height:627px;border-radius:34px')+
at(609,400,'<h3>多人轮班<br>共用一本账</h3><p style="margin-top:42px">选云端账本</p>'+list(['按账号分配权限','网页管理门店','充值、消费需联网'],['team','web','cloud']),'background:#064538;color:#fffdf4;padding:50px;width:517px;height:627px;border-radius:34px')+foot('单机请定期导出备份。云端遇到断网，请先核对原单。'));
const editions=[
['07-basic','离线基础版','一人一机，自己管账','199','买断','单店 · 1 台安卓设备',['断网可充值、扣款','本机保存会员账本','手动导出备份'],'local','lime','自行保管备份文件'],
['08-plus','离线增强版','单机收银，联网备份','298','首年','买断 ¥199 + 备份 ¥99/年',['1 台安卓设备','日备份 30 天 · 月版 12 个月','已有基础版，只加购备份'],'local','cream','备份服务到期，本机买断仍有效'],
['09-standard','云端标准版','多人轮班，共用一本账','199','每年','单店 · 2 台设备 · 3 个员工账号',['网页管理与员工权限','云端语音','日备份 60 天 · 月版 12 个月'],'members','dark','云端充值、扣款均需联网'],
['10-pro','云端专业版','更多设备，分工更细','399','每年','单店 · 5 台设备 · 10 个员工账号',['操作审计与高级分析','智能音箱','日备份 180 天 · 月版 24 个月'],'report','cream','云端需联网，断网扣款未开放']];
for(const [id,name,who,price,unit,quota,features,asset,theme,note] of editions){
add(id,name+' · 方案预览','edition '+theme+(id==='10-pro'?' pro':''),head('<span class="pill">'+preview+'</span>')+
ring(577,98,1150)+ring(656,177,992)+at(70,200,`<p style="font-size:40px">${who}</p><h2>${name}</h2><div class="price"><em class="bigdata">¥${price}</em>${unit}</div><b style="font-size:35px">${quota}</b>${list(features,details[id])}`)+
phone(asset,699,172,426,3)+foot(note,'界面为演示数据'),id==='10-pro'?'--bg:#112d45;--ink:#f3f7ff;--accent:#a6e5ff':id==='08-plus'?'--bg:#ffebbe;--accent:#a64312':'');
}

add('11-plans','四档价格与设备数对比','cream',head('<span class="pill">'+preview+'</span>')+
at(68,190,'<h2>单店四个版本怎么选</h2>')+
at(74,368,editions.map(([id,n,s,p,u,q,f],i)=>`<div class="compare"><b>${icon(editionIcons[i])}${n}</b><span>${['1 台安卓设备<br>本机记账，手动备份','1 台安卓设备<br>联网备份，续费 ¥99/年','2 台设备 · 3 个员工账号<br>多人收银，网页管理','5 台设备 · 10 个员工账号<br>高级分析与操作审计'][i]}</span><div class="cost"><em>¥${p}</em> <small>${u}</small></div></div>`).join(''),'width:1052px')+
foot('基础版加购备份只需 ¥99/年　·　两档云端版记账需联网'));
add('12-backup','增强版 · 备份期限说明','dark',head('离线增强版   /   功能规划')+
at(67,201,'<h2>买了一年备份，<br><em>为什么写着 30 天？</em></h2>')+
at(75,518,[['1 年','从开通起，享受一年的联网备份服务'],['30 天','每份日版从云端核验成功起滚动保留'],['12 个月','另存最近 12 个完整自然月的月版']].map(([a,b])=>`<div class="row" style="height:146px;border-top:2px solid #ffffff48"><h3 style="font-size:58px"><em>${a}</em></h3><span style="width:758px;font-size:38px">${b}</span></div>`).join('')+'<p style="font-size:32px;margin-top:44px;line-height:1.6">有效期内，最后一份核验成功的备份会保留。<br>未上传的记录无法从云端找回，主账中的历史流水不受影响。</p>','width:1050px'));
add('13-poster','竖版海报 · 发廊场景','post dark',photo+head('美发工作室')+
at(58,231,'<h1>会员余额<br><em>随手查</em></h1><p style="margin-top:41px;font-size:41px;font-weight:700">手机上的储值账本</p>')+
at(59,1090,'<div class="steps flow">'+icon("member")+'查会员'+arrow+icon("service")+'选服务'+arrow+icon("sale")+'核对扣款</div><p style="margin-top:30px;font-size:34px">安卓单机可离线记账　·　云端多人联网收银</p>')+foot('会员管家  /  单店会员管理软件','AI 场景示意'));
add('14-story','全屏海报 · 四档方案','post lime',head(preview)+
at(54,185,'<h1 style="font-size:106px">小店会员账<br><em>手机就能管</em></h1><p style="margin-top:70px;font-size:41px;line-height:1.7">一台手机自己记<br>或多人联网共用</p>'+list(['查会员余额','按项目扣款','看经营报表'],['member','service','chart']))+
ring(326,177,984)+phone('members',595,270,397,6)+
at(60,1210,editions.map(([id,n,s,p,u])=>`<div class="row" style="height:117px;border-top:2px solid #0f362c66;font-size:44px"><b class="plan-label">${icon(editionIcons[Number(id.slice(0,2))-7])}${n}</b><span style="font-size:32px">${['单机记账','含首年备份','2 台设备','5 台设备'][id.slice(0,2)-7]}</span><b style="width:227px;text-align:right">¥${p} <small>${u}</small></b></div>`).join(''),'width:960px')+
at(60,1730,'增强版续备份 ¥99/年　·　云端充值、消费需联网','font-size:32px')+foot('单店方案，价格与权益待确认','演示数据'),'height:1920px');
const main=document.querySelector('main');
const current=new URLSearchParams(location.search).get('art');
if(current){
 const item=slides.find(s=>s.name===current);
 main.innerHTML=item.html;
}else{
 main.className='picgrid';
 main.insertAdjacentHTML('beforebegin','<section class="intro"><h3><img src="brand/smile.svg" width="44" style="vertical-align:middle;margin-right:12px">会员管家 · 单店产品图册</h3><p>01–06 和 13 为演示素材。07–12 和 14 为规划稿，价格与权益待确认。<br>本套素材供发布前评审，查看 <a href="brand.html">标志与图标</a>、<a href="copy.md">渠道文案</a> 与 <a href="README.md">使用说明</a>。</p></section>');
 main.innerHTML=slides.map(({name,title,html})=>`<figure><div class="panel">${html}</div><figcaption>${name.slice(0,2)}　${title}<a href="images/${name}.png" download>下载 PNG</a></figcaption></figure>`).join('');
 const resize=()=>document.querySelectorAll('.panel').forEach(el=>{const a=el.firstElementChild;const scale=el.clientWidth/a.offsetWidth;a.style.transform='scale('+scale+')';el.style.height=a.offsetHeight*scale+'px'});
 window.addEventListener('resize',resize);resize();
}
