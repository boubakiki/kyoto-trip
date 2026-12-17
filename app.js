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
function quickList(){const list=D[day].stops;return '<section class="panel quick"><h3>'+ico('BookmarkCheck',21)+'이날 챙길 일정</h3>'+list.map((s,i)=>s.status.includes('확정')||s.status==='미예약'||s.status==='현장 방문'?btn('stop:'+i,'<time>'+s.start+'</time><b>'+s.title+'</b>'+badge(s.status)+ico('ChevronRight',17)):'').join('')+'</section>'}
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

// Keep the audio bundle intact. This encrypted itinerary revision belongs
// only to the original data bundle and retires on the next full rebuild.
async function applyItineraryRevision(data, aesKey) {
 if (!CIPHER.startsWith('HM9HOfdwc4ye7BCG')) return;
 const encoded=[
  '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',
  'iiTKs='
 ].join('');
 const encrypted=decode64(encoded);
 const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.slice(0,12)},aesKey,encrypted.slice(12));
 const changes=JSON.parse(new TextDecoder().decode(payload));
 for (const group of ['places','names','days','routes']) {
  for (const [id,value] of Object.entries(changes[group])) {
   if (value===null) delete data[group][id];
   else data[group][id]=value;
  }
 }
}
async function unlock(raw,v){
 if(!raw)return gate('');
 if(!window.crypto?.subtle)return gate('Safari 또는 Chrome에서 https로 시작하는 여행 링크를 열어 주세요.');
 let data;
 try{
  const cryptokey=await crypto.subtle.importKey('raw',decode64(raw),'AES-GCM',false,['decrypt']);
  const enc=decode64(CIPHER);
  data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:enc.slice(0,12)},cryptokey,enc.slice(12))));
  await applyItineraryRevision(data,cryptokey);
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
