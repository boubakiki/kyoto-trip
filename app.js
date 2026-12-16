'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const main=$('#main'), pop=$('#pop'), topbar=$('#top');
const rootUrl=new URL('./',location.href).href, storeName='kyoto-v1:'+location.pathname.replace(/index\.html$/,'')+':';
const read=(key,fallback='')=>{try{return localStorage.getItem(storeName+key)||fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(storeName+key,value)}catch{}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico=(name,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';
const btn=(act,label,icon='',cls='',attrs='')=>'<button type="button" class="'+cls+'" data-act="'+act+'" '+attrs+'>'+(icon?ico(icon):'')+label+'</button>';
const ext=(url,label,icon='',cls='')=>'<a href="'+esc(url)+'" class="'+cls+'" target="_blank" rel="noopener noreferrer">'+(icon?ico(icon):'')+label+'</a>';
const phone=(num,label='')=>'<a class="btn" href="tel:'+num.replace(/^0/,'+81').replaceAll('-','')+'">'+ico('Phone',17)+(label||num)+'</a>';
const tabs=[['plan','여행 일정','CalendarDays'],['map','동선 지도','Map'],['book','예약·정보','Tickets'],['jp','여행 일본어','Languages']];
let D,P,Q,R,key='',day=0,view='plan',cat='전체',query='',mapInst=null,playing=null,activeVoice=null,toastTimer,expanded=new Set(),lastTime='',favs=[],scrolls={},lastDay=null,cacheReady=false;
try{favs=JSON.parse(read('stars','[]'));if(!Array.isArray(favs))favs=[]}catch{}
function notify(msg){const n=$('#notice');(pop.open?pop:document.body).appendChild(n);n.textContent=msg;n.className='on';clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.className='',2700)}
function now(){const t=new Date(Date.now()+9*3600000).toISOString();return {date:t.slice(0,10),time:t.slice(11,16)}}
const when=i=>D[i].date.slice(5,7)+'월 '+D[i].date.slice(-2)+'일 ('+D[i].day+')';
const currentDay=()=>D.findIndex(x=>x.date===now().date);
function clock(){
 const x=now(),list=D[day].stops,live=x.date===D[day].date,idx=live?list.findIndex(s=>s.end>x.time):-1;
 return {live,idx,ongoing:idx>=0&&list[idx].start<=x.time,time:x.time};
}
function badge(s){return !s?'':'<span class="flag '+(s.includes('확정')?'yes':s==='미예약'?'no':'')+'">'+(s.includes('확정')?ico('Check',14):'')+s+'</span>'}
function nav(){return tabs.map(([v,n,i])=>btn('view:'+v,n,i,'navitem',view===v?'aria-current="page"':'')).join('')}
function header(){
 topbar.hidden=false;topbar.innerHTML='<div class="wrap bar">'+btn('home','<img src="./brand.svg" width="41" height="41" alt="">교토 여행수첩','','logo')+'<nav aria-label="화면 선택">'+nav()+'</nav><div class="tools">'+btn('taxi:hotel','숙소<span>로</span>','BedDouble','toHotel','aria-label="숙소로 돌아가기"')+btn('font','가<sup>+</sup>','','bigbtn','aria-label="큰 글씨" aria-pressed="'+document.body.classList.contains('large')+'"')+btn('share','','Share2','square','aria-label="가족 링크 공유"')+'</div></div>';
 $('#mobile').innerHTML=nav();
 $('#foot').innerHTML='<div class="footline"><span id="cached">'+cacheLabel()+'</span>'+btn('credits','사진·지도·음성 출처','Info')+(!OWNER?btn('lock','수첩 잠그기','LockKeyhole'):'')+'</div>';
}
const cacheLabel=()=>cacheReady?'일정·지도·음성 저장됨':navigator.onLine?'길찾기는 인터넷 연결이 필요해요':'오프라인으로 보는 중';
function calendar(){return '<div class="datebar"><div class="dates" role="group" aria-label="날짜 선택">'+D.map((d,i)=>btn('day:'+i,'<span class="dname">'+d.date.slice(5).replace('-','.')+' <span>'+d.day+'</span></span><span class="dlabel">'+TRIP.labels[i]+'</span>','','day','aria-pressed="'+(day===i)+'" aria-label="'+when(i)+' '+d.label+'"')).join('')+'</div></div>'}
function banner(){return '<section class="hero"><div class="cap">KYOTO <i></i> JAPAN</div><h1>'+TRIP.title+' <span class="seal" lang="ja">京都</span></h1><div class="meta"><span>'+ico('CalendarDays',17)+''+TRIP.date+'</span><b></b>3박 4일<b></b><span>'+ico('Users',18)+'4명</span></div></section>'}
function mapHead(full=false){return '<section class="panel mapcard"><div class="maphead"><h3>'+ico('MapPinned',21)+'교토 시내 동선</h3>'+(full?btn('refit','전체 보기','Scan','flat'):btn('view:map','지도 크게','Maximize2','flat'))+'</div><div id="road" aria-label="교토 방문 순서 지도" role="region"></div><div class="mapfoot">'+ico('Route',17)+'점선은 방문 순서예요. 실제 경로는 길찾기로 확인하세요.</div></section>'}
function bareAddress(k){return P[k].lat+','+P[k].lng}
function gmaps(k){return P[k].maps||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(P[k].jp+' '+P[k].addr)}
function dir(k,m='taxi',from=''){
 const mode=m==='walk'?'walking':m==='train'?'transit':'driving';
 return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(bareAddress(k))+'&travelmode='+mode+(from?'&origin='+encodeURIComponent(bareAddress(from)):'');
}
function controls(k,m='taxi',from='',allowTaxi=true){
 return '<div class="actionrow">'+ext(dir(k,m),'현 위치에서 길찾기','Navigation','btn primary')+(allowTaxi?btn('taxi:'+k,'택시 카드','CarFront','btn'):'')+ext(gmaps(k),'위치 보기','MapPin','btn')+(from&&from!==k?ext(dir(k,m,from),'이전 장소에서','Route','btn'):'')+'</div>'
}
const taxiOK=k=>!['icn','kix','kixjr'].includes(k);
function sourceOf(i,d=day){const prev=D[d].stops[i-1];return prev?(prev.dest||prev.k):d>0?'hotel':''}
function detailRow(icon,title,value){return !value?'':'<div class="line">'+ico(icon,18)+'<div><b>'+title+'</b><div>'+value+'</div></div></div>'}
function placeInfo(k,label=true){
 const p=P[k];return '<div class="placeInfo">'+(label?'<h3>'+p.name+'</h3>':'')+detailRow('MapPin','위치','<span lang="ja">'+p.jp+'<br>'+p.addr+'</span>')+detailRow('Clock3','이용 안내',p.hours)+'<div class="actionrow">'+(p.tel?phone(p.tel):'')+ext(p.url,'장소 안내','ExternalLink','btn')+btn('copyaddr:'+k,'주소 복사','Copy','btn')+'</div></div>'
}
const seats=s=>s.icon==='TrainFront'?'<div class="seats"><b>'+TRIP.car+'</b> '+TRIP.seats+' <small>일반실 지정석</small></div>':'';
function stopDetail(i,d=day){
 const s=D[d].stops[i],prev=sourceOf(i,d),train=s.icon==='TrainFront',ride=!!s.dest;
 return '<div class="detail">'+(s.photo?'<img class="scenery" src="./'+s.photo+'.webp" loading="lazy" alt="'+(s.icon==='TrainFront'?'하루카 열차':P[s.k].name+' 주변')+'">':'')+'<div class="dialogmeta">'+when(d)+'　'+s.start+' – '+s.end+badge(s.status)+'</div><h3>'+s.sub+'</h3>'+seats(s)+
 detailRow(s.mode==='walk'?'Footprints':'CarFront',s.mode==='walk'?'도보 이동':'택시 이동',s.travel)+detailRow('NotebookText','기억할 점',s.tip)+detailRow('Wallet','비용 안내',s.cost)+
 (s.phrase!==null?btn('phrase:'+s.phrase,Q[s.phrase][1]+ico('ChevronRight',16),'Languages','phraseLink'):'')+
 (ride?'<div class="actionrow">'+ext(gmaps(s.k),'출발지 지도','MapPin','btn')+ext(gmaps(s.dest),'도착지 지도','MapPin','btn')+(train?ext(dir(s.dest,'train',s.k),'열차 경로','TrainFront','btn'):'')+'</div>':controls(s.k,s.mode,prev,taxiOK(s.k)))+placeInfo(s.k)+(ride?placeInfo(s.dest):'')+'</div>'
}
function openStop(i,d=day){const s=D[d].stops[i];modal(s.title,stopDetail(i,d))}
function stopRow(s,i,c){
 const active=c.idx===i,ride=!!s.dest,taxi=s.mode==='taxi',isWalk=s.mode==='walk';
 let actions=ride?btn('stop:'+i,s.icon==='TrainFront'?'좌석·승차 안내':'탑승 안내','Ticket','smallbtn')+ext(gmaps(s.dest),'도착지 지도','MapPin','smallbtn'):ext(dir(s.k,s.mode),'길찾기','Navigation','smallbtn')+(taxiOK(s.k)?btn('taxi:'+s.k,'택시 카드','CarFront','smallbtn'):'');
 if(s.phrase!==null&&!ride)actions+=btn('phrase:'+s.phrase,'일본어','Volume2','smallbtn');
 return '<li class="event '+(active?'current':'')+'" id="s'+i+'"><div class="time"><strong>'+s.start+'</strong><small>'+s.end+'</small>'+(active?'<em>'+(c.ongoing?'지금':'다음')+'</em>':'')+'</div><span class="node">'+ico(s.icon,19)+'</span><div class="block">'+
 '<button type="button" data-act="stop:'+i+'" class="intro"><span class="txt"><span class="headtxt"><strong>'+s.title+'</strong>'+badge(s.status)+'</span><span class="sub">'+s.sub+'</span></span>'+ico('ChevronRight',20)+'</button>'+seats(s)+
 (s.travel?'<div class="leg">'+ico(taxi?'CarFront':'Footprints',16)+(taxi?'택시 · ':'')+s.travel+'</div>':'')+
 '<div class="rowbuttons">'+actions+'</div></div></li>';
}
function liveTitle(c){const list=D[day].stops,cur=list[c.idx],next=list[c.idx+1];return c.live?'<section class="live"><span>'+ico('Clock3',18)+'현지 '+c.time+'</span>'+(cur?btn('scroll:'+c.idx,(c.ongoing?'지금 ':'다음 ')+cur.start+' '+cur.title+ico('ChevronDown',16)):btn('scroll:0','오늘 일정 끝'))+(cur&&next&&c.ongoing?'<small>다음 '+next.start+' '+next.title+'</small>':'')+'</section>':''}
function timeline(){
 const d=D[day],c=clock();return '<div class="wrap">'+banner()+calendar()+'<div id="now">'+liveTitle(c)+'</div><div class="columns"><section><div class="sectiontitle"><div><span class="eyebrow">DAY 0'+(day+1)+'</span><h2>'+d.label+'</h2></div>'+btn('view:map',d.area,'MapPin','flat region')+'</div><p class="summary">'+d.summary+'</p><ol class="events">'+d.stops.map((s,i)=>stopRow(s,i,c)).join('')+'</ol></section><aside class="side">'+mapHead()+quickList()+'</aside></div></div>'
}
function quickList(){const list=D[day].stops;return '<section class="panel quick"><h3>'+ico('BookmarkCheck',21)+'이날 챙길 일정</h3>'+list.map((s,i)=>s.status.includes('확정')||s.status==='미예약'?btn('stop:'+i,'<time>'+s.start+'</time><b>'+s.title+'</b>'+badge(s.status)+ico('ChevronRight',17)):'').join('')+'</section>'}
function routePage(){
 const d=D[day];return '<div class="wrap inner"><h1>동선 지도</h1>'+calendar()+'<div class="mapgrid"><div class="mapwrap">'+mapHead(true)+'</div><div class="routeList"><h2>'+d.label+'</h2><p class="summary">교토 시내 구간이에요. 한 장소에 여러 번 들르면 지도에는 첫 번호가 떠요. 번호를 누르면 시간별 일정이 보여요.</p>'+
 R[day].map((k,j)=>{const i=routeStop(k,j),s=d.stops[i];return '<div class="rr">'+btn('point:'+j,'<span class="counter">'+(j+1)+'</span><span class="rttext"><b>'+P[k].name+'</b><small>'+(s?s.start+'　'+(s.mode==='taxi'?'택시 · ':'')+(s.travel||s.sub):'숙소에서 출발')+'</small></span>','','rbtn')+ext(dir(k,s?.mode),'길찾기','Navigation','smallbtn')+'</div>'}).join('')+
 '<p class="note">교통 상황과 택시 승하차 지점에 따라 시간과 요금이 달라져요. 공항과 열차 정보는 여행 일정에서 확인하세요.</p></div></div></div>'
}
function routeStop(k,j){if(j===0&&day!==0)return -1;const s=D[day].stops;let prev=-1;for(let x=day===0?0:1;x<=j;x++){let n=s.findIndex((a,i)=>i>prev&&a.k===R[day][x]);if(n<0)return -1;prev=n}return prev}
function selectMarker(k){
 const ids=R[day].map((n,i)=>k===n?i:-1).filter(i=>i>=0);
 if(ids.length===1)return point(ids[0]);
 const choices=ids.map(j=>{const s=D[day].stops[routeStop(k,j)];
 return s?btn('point:'+j,'<span class="counter">'+(j+1)+'</span><span>'+s.start+'　'+s.title+'</span>'+ico('ChevronRight',16),'','phraseLink'):'<p>① 숙소에서 출발</p>'}).join('');
 modal(P[k].name,choices+controls(k,k==='locker'?'walk':'taxi')+placeInfo(k,false))
}
function point(j){const k=R[day][j],n=routeStop(k,j);if(n>=0)openStop(n);else modal(P[k].name,controls(k)+placeInfo(k))}
function calendarNav(d){day=d;delete scrolls.plan;delete scrolls.map;render(false);const y=$('.datebar').getBoundingClientRect().top;if(y<=topbar.offsetHeight+1)window.scrollTo(0,$('.datebar').parentElement.getBoundingClientRect().top+window.scrollY+$('.datebar').parentElement.firstElementChild.offsetHeight-topbar.offsetHeight)}


function emergency(){return '<div class="panel infoBox"><h3>'+ico('PhoneCall')+'일본에서 도움이 필요할 때</h3><div class="actionrow">'+phone('119','119 구급·소방')+phone('110','110 경찰')+phone('050-3816-2787','한국어 관광 안내')+'</div><p>일본정부관광국 24시간 상담 · +81 50-3816-2787</p>'+ext('https://www.japan.travel/ko/plan/hotline/','안내 페이지','ExternalLink','flat')+'</div>'}
function bookings(){
 const reminders=['여권 4권과 왕복 항공권','하루카 예약 메일 두 건과 수령 정보, 결제 카드','식당 예약 화면과 숙박 확인서','만찬 식당과 의자 좌석 확인','일본에서 쓸 통신 수단과 충전기','엔화와 카드, 따뜻한 옷과 편한 신발'];
 return '<div class="wrap inner"><h1>예약·정보</h1><div class="infoGrid"><div><section class="panel infoBox"><h3>'+ico('BedDouble')+'우리 숙소 '+badge('숙박 확정')+'</h3><h2>'+P.hotel.name+'</h2><p>'+TRIP.stay+'</p>'+controls('hotel')+placeInfo('hotel',false)+'</section><section class="panel infoBox"><h3>'+ico('ListChecks')+'출발 전 확인</h3><p>체크한 내용은 이 기기에만 저장돼요.</p>'+reminders.map((x,i)=>'<label class="check"><input type="checkbox" data-check="'+i+'" '+(read('check'+i)?'checked':'')+'><span>'+x+'</span></label>').join('')+'</section>'+emergency()+'</div><div><section class="panel infoBox"><h3>'+ico('Tickets')+'교통과 식사</h3>'+
 D.map((d,i)=>'<h4 class="subdate">'+when(i)+'</h4>'+d.stops.map((s,j)=>s.status&&!['계획','선택','숙박 확정'].includes(s.status)?btn('booking:'+i+':'+j,'<span><b>'+s.start+'　'+s.title+'</b><small>'+s.sub+'</small>'+seats(s)+'</span>'+badge(s.status)+ico('ChevronRight',16),'','resrow'):'').join('')).join('')+
 '<p>'+TRIP.total+'</p><p>이 수첩은 승차권이나 예약증으로 쓸 수 없어요. 실제 예약 확인 화면을 따로 보관하세요.</p></section><section class="panel infoBox"><h3>'+ico('NotebookText')+'이동할 때</h3><p>택시 요금은 한 대 기준 예상 금액이에요. 4명과 여행 가방이 모두 들어가지 않으면 대형차 한 대 또는 택시 두 대를 요청하세요.</p><p>추천 시간과 관람료는 바뀔 수 있어요. 각 장소의 안내 링크와 당일 전광판을 확인하세요.</p>'+btn('category:택시','택시에서 쓸 일본어','Languages','btn')+'</section></div></div></div>'
}
function audioBtn(i,slow=false){
 const id=i+':'+(slow?'1':'0'),is=activeVoice===id;
 return btn('play:'+id,'<span>'+(is?'멈춤':slow?'천천히':'듣기')+'</span>',is?'Square':slow?'Gauge':'Volume2','btn sound'+(slow?'':' primary'),'aria-label="'+Q[i][1]+' '+(slow?'천천히 듣기':'듣기')+'" aria-pressed="'+is+'"')
}
function voiceUI(){ $$('[data-act^="play:"]').forEach(x=>{const [,i,s]=x.dataset.act.split(':'),is=activeVoice===i+':'+s;x.setAttribute('aria-pressed',String(is));x.innerHTML=ico(is?'Square':s==='1'?'Gauge':'Volume2')+'<span>'+(is?'멈춤':s==='1'?'천천히':'듣기')+'</span>'}) }
function mute(){const a=playing;playing=null;activeVoice=null;if(a){if(a.pause)a.pause();else window.speechSynthesis?.cancel()}voiceUI()}
function play(i,slow){
 const id=i+':'+slow,stop=activeVoice===id;mute();if(stop)return;
 const a=new Audio('data:audio/mpeg;base64,'+AUDIO[i]);a.preservesPitch=true;a.playbackRate=slow==='1'?0.72:1;
 playing=a;activeVoice=id;voiceUI();
 const fail=()=>{if(playing!==a)return;
  if('speechSynthesis'in window){const u=new SpeechSynthesisUtterance(Q[i][4]||Q[i][2]);playing=u;u.lang='ja-JP';u.rate=slow==='1'?0.62:0.94;u.onend=u.onerror=()=>{if(playing===u)mute()};speechSynthesis.speak(u)}
  else{mute();notify('소리를 켜고 Safari나 Chrome에서 열어 주세요.')}
 };
 a.onended=()=>{if(playing===a)mute()};a.onerror=fail;try{a.play().catch(fail)}catch{fail()}
}
function star(i){const on=favs.includes(i);return btn('star:'+i,'','Star','favorite'+(on?' marked':''),'aria-label="'+(on?'즐겨찾기 해제':'즐겨찾기 추가')+'" aria-pressed="'+on+'"')}
function phraseCard(i,display=false){
 const [c,ko,ja,rd]=Q[i];return '<article class="phrase '+(display?'huge':'panel')+'"><div class="phhead"><b>'+ko+'</b>'+star(i)+'</div><p class="ja" lang="ja">'+ja+'</p><p class="read">'+rd+'</p><div class="actionrow">'+audioBtn(i)+audioBtn(i,true)+(display?btn('copyja:'+i,'복사','Copy','btn'):btn('phrase:'+i,'크게','Maximize2','btn'))+'</div></article>'
}
function showPhrase(i){modal(Q[i][0]+' 일본어',phraseCard(i,true)+(i===19?btn('taxi:hotel','숙소 주소 보여주기','BedDouble','btn'):'')+(i>=57?emergency():''))}
function phraseList(){
 const q=query.trim().replaceAll(' ','').toLowerCase(),arr=Q.map((x,i)=>i).filter(i=>(cat==='전체'||cat===Q[i][0]||cat==='즐겨찾기'&&favs.includes(i))&&Q[i].join('').replaceAll(' ','').toLowerCase().includes(q));
 $('#results').innerHTML='<p class="smalltext">'+cat+' · '+arr.length+'개</p>'+(cat==='도움 요청'?emergency():'')+(arr.length?'<div class="phraseGrid">'+arr.map(i=>phraseCard(i)).join('')+'</div>':'<div class="empty">'+(cat==='즐겨찾기'&&!query?'필요한 문장의 별표를 누르면 여기에 모여요.':'일치하는 문장이 없어요.')+btn('category:전체','모든 표현 보기','RefreshCcw','btn')+'</div>');
}
function jpPage(){
 return '<div class="wrap inner"><div class="sectiontitle"><h1>여행 일본어</h1>'+btn('category:도움 요청','도움 요청','HeartHandshake','flat red')+'</div><p class="summary">‘듣기’로 따라 하고, ‘크게’로 상대방에게 보여 주세요.</p><div class="searchbox">'+ico('Search',22)+'<input type="search" id="q" placeholder="한국어, 일본어, 한글 발음으로 검색" value="'+esc(query)+'" aria-label="일본어 표현 검색"></div><div class="cats">'+['전체','즐겨찾기',...new Set(Q.map(p=>p[0]))].map(c=>btn('category:'+c,c,c==='즐겨찾기'?'Star':'','chip','aria-pressed="'+(cat===c)+'"')).join('')+'</div><div id="results"></div></div>'
}
function taxi(k){
 const p=P[k],i=k==='hotel'||k==='curd'?19:k==='station'||k==='locker'||k==='tree'?18:12;
 modal('택시 기사님께 보여 주세요','<div class="taxi"><span>'+p.name+'</span><div lang="ja"><p>こちらまでお願いします。</p><strong>'+p.jp+'</strong><p>'+p.addr+'</p>'+(p.tel?'<p>☎ '+p.tel+'</p>':'')+'<p class="special">できるだけ入口の近くで<br>降ろしてください。</p></div><p>가능하면 입구 가까이 내려 주세요.</p></div><div class="actionrow">'+audioBtn(i)+btn('phrase:15','입구 가까이','Volume2','btn')+btn('copyaddr:'+k,'주소 복사','Copy','btn')+ext(dir(k),'길찾기','Navigation','btn')+(p.tel?phone(p.tel):'')+'</div><div class="ask">'+[13,14,16].map(a=>btn('phrase:'+a,Q[a][1]+ico('ChevronRight',16),'Languages','phraseLink')).join('')+'</div>')
}
let prevScreens=[];
function modal(title,html,back=false){
 mute();
 if($('#notice'))document.body.appendChild($('#notice'));
 if(pop.open&&!back)prevScreens.push([$('#pop-title').textContent,$('#dlgbody').innerHTML,pop.scrollTop]);
 if(!pop.open)prevScreens=[];
 pop.innerHTML='<div class="dlgbar">'+(prevScreens.length?btn('back','','ArrowLeft','square','aria-label="이전 화면"'):'')+'<h2 id="pop-title">'+esc(title)+'</h2>'+btn('close','','X','square','aria-label="닫기"')+'</div><div id="dlgbody">'+html+'</div>';
 if(!pop.open){pop.showModal();document.body.classList.add('modalopen')}
 pop.scrollTop=0;pop.querySelector('[data-act=close]').focus({preventScroll:true})
}
function backPop(){if(!prevScreens.length)pop.close();else{const [t,h,y]=prevScreens.pop();modal(t,h,true);pop.scrollTop=y}}
pop.addEventListener('close',()=>{if($('#notice'))document.body.appendChild($('#notice'));mute();document.body.classList.remove('modalopen')});
pop.addEventListener('cancel',e=>{if(prevScreens.length){e.preventDefault();backPop()}});
pop.addEventListener('click',e=>{if(e.target!==pop)return;const r=pop.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)pop.close()});
function credits(){
 let s='<div class="credits"><h3>사진</h3><p>위키미디어 공용 사진의 크기와 표시 영역을 조정하고 WebP로 변환했어요. 각 사진은 원본과 같은 조건으로 이용할 수 있어요.</p>';
 Object.values(PHOTOS).forEach(x=>s+='<p>'+ext(x.url,esc(x.title))+' · '+esc(x.author)+' · '+ext(x.licenseUrl,x.license)+'</p>');
 s+='<h3>지도</h3><p>'+ext('https://openfreemap.org','OpenFreeMap')+' · '+ext('https://www.openmaptiles.org/','© OpenMapTiles')+' · '+ext('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')+' · '+ext('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')+'</p><p>교토의 도로와 물길 등 일부 지형을 단순화했어요. <a href="./map-data.js" download>지도 데이터 받기</a></p><h3>일본어 음성</h3><p>HTS Voice “Mei” © 2009–2013 Nagoya Institute of Technology, Department of Computer Science (MMDAgent Project Team) · '+ext('https://creativecommons.org/licenses/by/3.0/','CC BY 3.0')+' · 속도, 음높이, 음량을 조정하고 MP3로 변환했어요. 합성 음성과 한글 독음은 실제 발음과 차이가 있어요.</p><h3>서체와 코드</h3><p>'+ext('./license.txt','Pretendard, Noto Serif CJK, Leaflet, Lucide 이용 조건')+'</p></div>';
 modal('자료 출처',s)
}
function shareLink(jp){return rootUrl+'#k='+key+(jp?'&v=jp':'')}
function share(){
 if(OWNER){modal('가족용 링크 만들기','<div class="share"><h3>GitHub Pages로 공유하기</h3><p>이 미리보기는 본인용이에요. GitHub에 올린 뒤 아래 도구에 사용자 이름이나 배포 주소를 넣어 주세요.</p>'+ext('./family.html','가족용 링크와 QR 만들기','QrCode','btn primary')+'<p>생성한 전체 링크는 가족에게만 전달하세요. 주소를 받은 사람은 누구나 여행수첩을 볼 수 있어요.</p></div>');return}
 modal('가족과 공유하기','<div class="share"><p>링크를 받은 사람은 숙소와 전체 일정을 볼 수 있어요. 가족에게만 보내세요.</p>'+[false,true].map(j=>'<h3>'+(j?'일본어 바로가기':'여행수첩 열기')+'</h3><input readonly aria-label="가족 링크" value="'+esc(shareLink(j))+'"><div class="actionrow">'+btn('sharecopy:'+(j?1:0),'링크 복사','Copy','btn primary')+(navigator.share?btn('send:'+(j?1:0),'공유','Share2','btn'):'')+'</div>').join('')+'</div>')
}
async function copy(value){try{await navigator.clipboard.writeText(value);notify('복사했어요.')}catch{modal('길게 눌러 복사해 주세요','<textarea readonly>'+esc(value)+'</textarea>');pop.querySelector('textarea').select()}}


function goToStop(n){const el=$('#s'+n);if(el){el.scrollIntoView({block:'center',behavior:'instant'});el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1200)}}
function goto(v,force=false){
 if(!tabs.some(x=>x[0]===v))return;
 scrolls[view]=scrollY;
 if(pop.open)pop.close();
 const changed=view!==v;view=v;render(true);
 if(changed&&!force&&scrolls[v]>0)window.scrollTo(0,scrolls[v]);
 else if(view==='plan'&&clock().live&&clock().idx>0)goToStop(clock().idx)
}
function mountMap(){
 const el=$('#road');if(!el||mapInst||!el.offsetWidth)return;
 try{mapInst=roadMap(el,R[day],P,selectMarker)}
 catch(e){console.error(e);el.textContent='지도 표시가 어려워요. 아래 장소의 길찾기를 이용하세요.'}
}
function render(reset){
 mute();if(mapInst){mapInst.destroy();mapInst=null}
 header();main.innerHTML=({plan:timeline,map:routePage,jp:jpPage,book:bookings})[view]();
 if(view==='jp')phraseList();mountMap();if(reset)window.scrollTo(0,0);
 if(!OWNER&&window.isSecureContext&&location.protocol!=='file:'){try{history.replaceState(null,'',shareLink(view==='jp'))}catch{}}
}
function refreshTime(){
 if(!D||view!=='plan'||pop.open||document.hidden)return;
 const x=now();if(lastTime===x.date+x.time)return;lastTime=x.date+x.time;
 if(lastDay!==x.date&&currentDay()>=0&&lastDay&&D[day].date===lastDay){day=currentDay();render(true)}
 lastDay=x.date;
 const c=clock();$('#now').innerHTML=liveTitle(c);
 $$('.event').forEach((el,i)=>{const active=i===c.idx;el.classList.toggle('current',active);el.querySelector('em')?.remove();if(active)el.querySelector('.time').insertAdjacentHTML('beforeend','<em>'+(c.ongoing?'지금':'다음')+'</em>')})
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 const [act,a,t]=b.dataset.act.split(':'),i=Number(a);
 switch(act){
 case 'home':day=Math.max(0,currentDay());goto('plan',true);break;
 case 'view':goto(a);break;
 case 'font':document.body.classList.toggle('large');let lg=document.body.classList.contains('large');save('large',lg?'1':'0');b.setAttribute('aria-pressed',String(lg));notify(lg?'글자를 키웠어요.':'기본 글자 크기예요.');break;
 case 'share':share();break;
 case 'send':navigator.share({title:'교토 여행수첩',url:shareLink(!!i)}).catch(()=>{});break;
 case 'sharecopy':copy(shareLink(!!i));break;
 case 'day':calendarNav(i);break;
 case 'stop':openStop(i);break;
 case 'point':point(i);break;
 case 'scroll':goToStop(i);break;
 case 'taxi':taxi(a);break;
 case 'copyaddr':copy(P[a].jp+'\n'+P[a].addr);break;
 case 'copyja':copy(Q[i][2]);break;
 case 'refit':mapInst?.refit();break;
 case 'booking':openStop(Number(t),i);break;
 case 'close':pop.close();break;
 case 'back':backPop();break;
 case 'phrase':showPhrase(i);break;
 case 'category':cat=a;query='';goto('jp',true);break;
 case 'play':play(i,t);break;
 case 'star':
  favs=favs.includes(i)?favs.filter(x=>x!==i):favs.concat(i);save('stars',JSON.stringify(favs));
  $$('[data-act="star:'+i+'"]').forEach(el=>el.outerHTML=star(i));
  if(cat==='즐겨찾기'&&view==='jp')phraseList();
  notify(favs.includes(i)?'즐겨찾기에 넣었어요.':'즐겨찾기에서 뺐어요.');break;
 case 'credits':credits();break;
 case 'lock':modal('수첩 잠그기','<p>이 브라우저에서 저장한 열쇠를 지워요. 다시 열려면 가족에게 받은 전체 링크가 필요해요. 공유 링크와 방문 기록은 그대로 남아요.</p>'+btn('doLock','이 기기에서 잠그기','LockKeyhole','btn primary'));break;
 case 'doLock':save('key','');location.replace(rootUrl+'?locked=1');break;
 }
});
document.addEventListener('input',e=>{if(e.target.id==='q'){query=e.target.value;mute();phraseList()}});
document.addEventListener('change',e=>{if(e.target.dataset.check)save('check'+e.target.dataset.check,e.target.checked?'1':'')});
window.addEventListener('resize',mountMap);
document.addEventListener('visibilitychange',refreshTime);setInterval(refreshTime,15000);
function gate(error){
 main.innerHTML='<section class="gate"><img src="./brand.svg" width="64" alt=""><h1>교토 여행수첩</h1><p>'+(error||'가족에게 받은 전체 링크로 열어 주세요.')+'</p><form id="unlock"><input id="secret" type="password" placeholder="전체 링크 또는 열쇠 붙여넣기" aria-label="전체 링크 또는 열쇠" required autocomplete="off"><button class="btn primary">수첩 열기</button></form><p class="smalltext">주소의 # 뒤에 붙은 부분도 필요해요.</p></section>';
 $('#unlock').onsubmit=e=>{e.preventDefault();let s=$('#secret').value.trim();const params=new URLSearchParams(s.split('#').pop());unlock(params.get('k')||s,params.get('v'))}
}
const decode64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
let AUDIO,NAMESET,TRIP;
async function unlock(raw,v){
 if(!raw)return gate('');
 if(!window.crypto?.subtle)return gate('Safari 또는 Chrome에서 https로 시작하는 여행 링크를 열어 주세요.');
 let data;
 try{
  const cryptokey=await crypto.subtle.importKey('raw',decode64(raw),'AES-GCM',false,['decrypt']);
  const enc=decode64(CIPHER);
  data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:enc.slice(0,12)},cryptokey,enc.slice(12))));
 }catch(e){return gate('열쇠가 맞지 않아요. 가족에게 받은 링크를 끝까지 복사해 주세요.')}
 key=raw;D=data.days;P=data.places;Q=data.phrases;R=data.routes;AUDIO=data.audio;NAMESET=data.names;TRIP=data.trip;
 if(!OWNER)save('key',key);day=Math.max(0,currentDay());lastDay=now().date;
 view=v==='jp'?'jp':'plan';render(true);
 if(view==='plan'&&clock().idx>0)goToStop(clock().idx);
}
if(read('large')==='1')document.body.classList.add('large');
const params=new URLSearchParams(location.hash.slice(1));
unlock(OWNER||params.get('k')||read('key'),params.get('v'));
if(!OWNER&&'serviceWorker'in navigator&&window.isSecureContext&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{
 cacheReady=true;if($('#cached'))$('#cached').textContent=cacheLabel()
 }).catch(()=>{});
}

window.addEventListener('hashchange',()=>{
 if(OWNER)return;
 const next=new URLSearchParams(location.hash.slice(1));
 const token=next.get('k');
 if(token&&token!==key)location.reload();
 else if(D)goto(next.get('v')==='jp'?'jp':'plan',true);
});

// Leaflet map drawn entirely from the bundled Kyoto vector extract.
(function () {
  'use strict';
  const red = '#ad3b2e';
  const names = {};
  const labels = [
    ['기온',35.00395,135.7751],['니조성',35.0142,135.7482],['교토 교엔',35.0231,135.762],
    ['가모강',35.0125,135.7715,'river'],['교토역',34.9857,135.75855],['교토대',35.0261,135.7815],
    ['가라스마',35.0037,135.7594],['가미교구',35.0292,135.7439],['헤이안 신궁',35.0162,135.7824],
    ['시모교구',34.995,135.7521],['히가시야마',34.996,135.776],['우쿄구',35.0101,135.7152],
    ['가쓰라강',34.9996,135.7065,'river'],['가모강',34.9917,135.767,'river'],
    ['교토 타워',34.98752,135.75934],['고조',34.9967,135.7594],['니시키 시장',35.005,135.7647],
    ['기타노 덴만구',35.0312,135.735],['가와라마치',35.0039,135.7684],
    ['히가시혼간지',34.9912,135.7581],['니시혼간지',34.9919,135.7512],['오카자키',35.0124,135.7843]
  ];
  // Project once at z13, then cull individual features against the current tile.
  let features;
  function extract(map) {
    const result = {};
    for (const [layer, shapes] of Object.entries(MAPDATA)) {
      result[layer] = shapes.map(line => {
        let l=Infinity, r=-Infinity, t=Infinity, b=-Infinity;
        const xy = new Float64Array(line.length*2);
        for (let i=0; i<line.length; ++i) {
          const {x,y} = map.project(line[i],13);
          xy[2*i]=x; xy[2*i+1]=y;
          l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
        }
        return {l,r,t,b,xy};
      });
    }
    return result;
  }
  function tile(coords) {
    const canvas=document.createElement('canvas');
    const dpr=Math.min(2,window.devicePixelRatio || 1);
    canvas.width=canvas.height=Math.round(257*dpr);
    const ctx=canvas.getContext('2d');
    ctx.scale(canvas.width/257,canvas.height/257);
    ctx.fillStyle='#efece3'; ctx.fillRect(0,0,257,257);
    ctx.lineCap='round'; ctx.lineJoin='round';
    const scale=2**(coords.z-13), w=Math.max(.7,scale**.48);
    const x0=coords.x*256, y0=coords.y*256;
    const left=(x0-16)/scale, top=(y0-16)/scale, right=(x0+273)/scale, bottom=(y0+273)/scale;
    function draw(layer,color,width=0,outer) {
      ctx.beginPath();
      for (const {l,r,t,b,xy} of features[layer]) {
        if (l>right || r<left || t>bottom || b<top) continue;
        ctx.moveTo(xy[0]*scale-x0,xy[1]*scale-y0);
        for (let i=2;i<xy.length;i+=2) ctx.lineTo(xy[i]*scale-x0,xy[i+1]*scale-y0);
        if (!width) ctx.closePath();
      }
      if (!width) {ctx.fillStyle=color; ctx.fill(); return;}
      if (outer) {ctx.lineWidth=width+1.45; ctx.strokeStyle=outer; ctx.stroke();}
      ctx.lineWidth=width; ctx.strokeStyle=color; ctx.stroke();
    }
    draw('green','#d2e1c9');
    draw('water','#aacfdc');
    draw('river','#aacfdc',1.3*w);
    draw('minor','#fffefa',1.35*w);
    draw('road','#fffefb',2.7*w);
    draw('main','#fffdf8',4.1*w,'#ded7c7');
    draw('rail','#c8c2b7',Math.max(1.35,1.75*w));
    ctx.lineCap='butt'; ctx.setLineDash([4*w,5*w]);
    ctx.strokeStyle='#fffdfa'; ctx.lineWidth=Math.max(.8,w); ctx.stroke();
    return canvas;
  }

  const intersects=(a,b,space=0)=>a.l<b.r+space && a.r>b.l-space && a.t<b.b+space && a.b>b.t-space;
  function placements(stop, size, blocked) {
    const {x,y}=stop.pos, out=[];
    // Each pill can sit on either side of its anchor. Short leaders resolve
    // dense groups, especially the four stops in and around Kyoto Station.
    for (const side of [1,-1]) {
      for (let iy=-8; iy<=8; ++iy) {
        for (let ix=-5; ix<=5; ++ix) {
          const dx=ix*10, dy=iy*10;
          if (side*dx < -10 && Math.abs(dy)<20) continue;
          const l=x+dx+(side===1 ? -15 : 15-stop.width);
          const rect={l,r:l+stop.width,t:y+dy-15,b:y+dy+15};
          if (rect.l<6 || rect.r>size.x-6 || rect.t<6 || rect.b>size.y-6 ||
              blocked.some(b=>intersects(rect,b,3))) continue;
          let cost=dx*dx+dy*dy+(side===-1?5:0);
          if (side*dx<0) cost+=100;
          if (cost>10) cost+=60;
          out.push({...rect,dx,dy,side,cost});
        }
      }
    }
    return out.sort((a,b)=>a.cost-b.cost);
  }
  function placeStops(stops,size,blocked) {
    const work=stops.filter(s=>s.pos.x>=-1 && s.pos.y>=-1 && s.pos.x<size.x+1 && s.pos.y<size.y+1);
    for (const s of work) s.options=placements(s,size,blocked);
    work.sort((a,b)=>a.options.length-b.options.length);
    // Retain several possible arrangements so a central pin does not force
    // its neighbours to stack on top of one another.
    let states=[{cost:0,items:[]}];
    for (const s of work) {
      const pool=[];
      for (const state of states) {
        let n=0;
        for (const opt of s.options) {
          if (state.items.some(p=>intersects(opt,p,6))) continue;
          const crosses=state.items.some(p=>
            s.pos.x+opt.dx/2>p.l && s.pos.x+opt.dx/2<p.r &&
            s.pos.y+opt.dy/2>p.t && s.pos.y+opt.dy/2<p.b);
          pool.push({cost:state.cost+opt.cost+(crosses?2200:0),items:state.items.concat(opt)});
          if (++n>=14) break;
        }
      }
      if (!pool.length) {
        const l=s.pos.x-15, t=s.pos.y-15;
        const opt={l,r:l+30,t,b:t+30,dx:0,dy:0,side:1,compact:true};
        for (const state of states) state.items.push(opt);
      } else states=pool.sort((a,b)=>a.cost-b.cost).slice(0,28);
    }
    for (const s of stops) {s.wrap.hidden=true;s.leader.style.display="none";}
    work.forEach((s,i)=>{
      const p=states[0].items[i];
      s.wrap.hidden=false;
      s.button.classList.toggle('ky-left',p.side===-1);
      s.button.classList.toggle('ky-compact',!!p.compact);
      s.button.style.left=(p.l-s.pos.x)+'px';
      s.button.style.top=(p.t-s.pos.y)+'px';
      s.leader.style.display=Math.hypot(p.dx,p.dy)>16?'block':'none';
      for (const line of s.leader.querySelectorAll('line')) {
        const f=1-12/Math.max(12, Math.hypot(p.dx,p.dy));line.setAttribute('x2',p.dx*f); line.setAttribute('y2',p.dy*f);
      }
    });
    return states[0].items;
  }

  window.roadMap=function roadMap(el,keys,places,choose) {
    el.classList.add('kymap');
    const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const route=keys.filter(k=>places[k] && Number.isFinite(places[k].lat) && Number.isFinite(places[k].lng));
    const coord=k=>[places[k].lat,places[k].lng];
    const points=route.map(coord);
    const bounds=L.latLngBounds(points.length?points:[[34.99,135.73],[35.03,135.78]]);
    const map=L.map(el,{
      minZoom:11.75,maxZoom:17,zoomSnap:.125,zoomDelta:1,zoomControl:false,attributionControl:false,
      zoomAnimation:motion,fadeAnimation:false,markerZoomAnimation:motion,inertia:motion,
      maxBounds:[[34.956,135.675],[35.068,135.836]],maxBoundsViscosity:.9,
      scrollWheelZoom:false,trackResize:false
    });
    const control=L.control.zoom({zoomInTitle:'지도 확대',zoomOutTitle:'지도 축소'}).addTo(map);
    const credit=L.control.attribution({prefix:false,position:'bottomright'}).addTo(map);
    credit.addAttribution('<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>');
    let ended=false, frame=0;
    function refit() {
      if (ended) return;
      map.invalidateSize({pan:false,animate:false});
      const {x,y}=map.getSize();
      if (!x || !y) {map.setView(bounds.getCenter(),13,{animate:false}); return;}
      const px=Math.min(65,x*.155);
      const py=Math.min(63,y*.14);
      map.fitBounds(bounds,{paddingTopLeft:[px,py],paddingBottomRight:[px,py+17],maxZoom:16.5,animate:false});
    }
    refit();
    if (!features) features=extract(map);
    const Tiles=L.GridLayer.extend({createTile:tile});
    new Tiles({className:'ky-tiles',noWrap:true,keepBuffer:1,updateWhenIdle:false}).addTo(map);
    if (points.length>1) {
      L.polyline(points,{interactive:false,color:'#fffaf5',weight:5.7,opacity:.93,smoothFactor:0}).addTo(map);
      L.polyline(points,{interactive:false,color:red,weight:2.7,opacity:.93,dashArray:'5 6',smoothFactor:0}).addTo(map);
    }
    function pin(point,html,order) {
      return L.marker(point,{icon:L.divIcon({html,className:'ky-anchor',iconSize:[0,0],iconAnchor:[0,0]}),
        keyboard:false,interactive:false,zIndexOffset:order}).addTo(map);
    }
    const areas=labels.map(([title,lat,lng,type])=>{
      const node=document.createElement('span');
      node.className='ky-district'+(type?' ky-river':'');
      node.textContent=title; node.setAttribute('aria-hidden','true');
      const marker=pin([lat,lng],node,-2000);
      return {node,marker,width:node.offsetWidth};
    });
    const stops=Array.from(new Set(route)).map(k=>{
      const step=route.indexOf(k)+1;
      const wrap=document.createElement('div');
      wrap.className='ky-pin';
      wrap.innerHTML='<svg aria-hidden="true" width="1" height="1"><line stroke="white" stroke-width="3.5"/><line stroke="'+red+'" stroke-width="1.6"/><circle r="3.4" fill="'+red+'" stroke="white" stroke-width="1.5"/></svg><button type="button"><b></b><span></span></button>';
      const leader=wrap.querySelector('svg'),button=wrap.querySelector('button');
      button.querySelector('b').textContent=step;
      button.querySelector('span').textContent=NAMESET[k] || places[k].name;
      button.setAttribute('aria-label',step+'번 '+places[k].name+' 상세 보기');
      button.title=places[k].name;
      L.DomEvent.disableClickPropagation(button);
      button.addEventListener('click',()=>choose(k));
      const marker=pin(coord(k),wrap,1000);
      const holder=document.createElement('div');holder.className='ky-pin';holder.append(leader);pin(coord(k),holder,-1500);
      return {k,wrap,button,leader,marker,width:button.offsetWidth};
    });
    function layout() {
      if (ended) return;
      const size=map.getSize();
      if (!size.x || !size.y) return;
      const rect=el.getBoundingClientRect();
      const blocked=[control.getContainer(),credit.getContainer()].map(n=>{
        const p=n.getBoundingClientRect();
        return {l:p.left-rect.left,r:p.right-rect.left,t:p.top-rect.top,b:p.bottom-rect.top};
      });
      const project=m=>map.latLngToContainerPoint(m.getLatLng());
      for (const s of stops) {
        s.pos=project(s.marker);
        s.wrap.hidden=false;
        s.button.classList.remove('ky-compact');
      }
      for (const s of stops) s.width=s.button.offsetWidth;
      const occupied=blocked.concat(placeStops(stops,size,blocked));
      const districts=[];
      for (const a of areas) {
        const {x,y}=project(a.marker), half=a.width/2;
        const box={l:x-half,r:x+half,t:y-9,b:y+9};
        const show=box.l>=9 && box.r<=size.x-9 && box.t>=9 && box.b<=size.y-9 &&
          !occupied.some(p=>intersects(p,box,13)) && !districts.some(p=>intersects(p,box,44));
        a.node.hidden=!show;
        if (show) districts.push(box);
      }
    }
    map.on('moveend',layout);
    layout();
    let lastWidth=el.clientWidth,lastHeight=el.clientHeight;
    function resized() {
      if (ended) return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if (ended || (lastWidth===el.clientWidth && lastHeight===el.clientHeight)) return;
        lastWidth=el.clientWidth; lastHeight=el.clientHeight;
        refit(); layout();
      });
    }
    const observer=window.ResizeObserver?new ResizeObserver(resized):null;
    if (observer) observer.observe(el);
    else window.addEventListener('resize',resized);
    if (document.fonts) document.fonts.ready.then(()=>{if (!ended) layout();});
    return {
      refit(){if (!ended) {refit();layout();}},
      destroy(){
        if (ended) return;
        ended=true; cancelAnimationFrame(frame);
        if (observer) observer.disconnect();
        else window.removeEventListener('resize',resized);
        map.off('moveend',layout); map.remove();
        el.classList.remove('kymap');
      }
    };
  };
})();
