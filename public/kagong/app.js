// 카공 확장과 같은 소리. 탭 소리 대신 곡 하나를 튼다
const buf={},get=n=>buf[n]??=fetch(`snd/${n}.mp3`).then(r=>r.arrayBuffer()).then(b=>ctx.decodeAudioData(b)).then(b=>buf[n]=b);
const S={play:false,cafe:false,mood:'afternoon',tone:'cafe',cv:'mid',mv:'mid'},subs=[];
const emit=(e,d)=>subs.forEach(f=>f(e,d)),rnd=(a,b)=>a+Math.random()*(b-a);
const TONE={
  cafe:{hp:80,lp:9000,wet:[[.023,0],[.047,0],[.083,0]],room:1,g:.62},
  radio:{hp:380,lp:3600,peak:[1700,7],drive:3,wet:[[.011,.12],[.019,.08],[.031,.05]],g:.78},
  hifi:{hp:35,lp:15000,peak:[90,2.5],stereo:1,wet:[[.017,.16],[.037,.11],[.061,.07]],g:.8},
  nextdoor:{hp:60,lp:650,peak:[160,3],wet:[[.037,.45],[.071,.35],[.127,.25]],g:.75}},MLV={off:0,low:.4,mid:1,high:2},CLV={off:0,low:.3,mid:1,high:2},GAIN=1.35,RAW=1.3;
function roomIR(ctx){
  const fs=ctx.sampleRate,n=Math.floor(fs*1.1),buf=ctx.createBuffer(2,n,fs),gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(2*Math.PI*Math.random());
  for(let c=0;c<2;c++){
    const h=buf.getChannelData(c);let low=0;
    [[.0046,.5],[.0083,.36],[.0121,.28]].forEach(([t,g])=>h[Math.round((t+Math.random()*.0006)*fs)]+=g);
    for(let i=0;i<22;i++){const t=.007+.06*Math.random()**1.3;h[Math.round(t*fs)]+=(Math.random()<.5?-1:1)*.28*Math.exp(-t/.05)}
    for(let i=Math.round(.012*fs);i<n;i++){const t=i/fs,x=gauss();low+=(x-low)*.35;h[i]+=.05*(low*Math.exp(-6.9*t/.6)+(x-low)*.55*Math.exp(-6.9*t/.4))}
    const e=Math.sqrt(h.reduce((s,x)=>s+x*x,0));for(let i=0;i<n;i++)h[i]/=e;
  }
  return buf;
}

const CAFES={quiet:{beds:[['local',.8,-.35]],cup:5,lp:9000,g:.24},afternoon:{beds:[['crowd2',.8,-.45],['bar1',.6,.3]],cup:3.5,lp:10000,g:.28},lunch:{beds:[['crowd2',.9,-.6],['crowd5',.9,.6],['bar1',.6,0]],cup:1.6,lp:11000,g:.3},murmur:{beds:[['crowd2',.8,-.6],['crowd5',.8,.6],['bar1',.7,0]],lp:1700,g:.26}};
const CUPS=['cup4','cup10','cup18','cup22'];
let ctx,raw,wet,mono,hp,lp,peak,shape,room,wets,cafeBus,end,mix=null,src,timer,auto;
async function init(){
  ctx=new AudioContext();if(window.SILENT)await ctx.setSinkId({type:'none'});
  await Promise.all(['song','crowd2','bar1',...CUPS].map(get));['local','crowd5'].forEach(get);  // 나머지는 듣는 동안 받는다
  end=ctx.createDynamicsCompressor();end.threshold.value=-5;end.ratio.value=20;end.attack.value=.002;end.connect(ctx.destination);
  const g=(v,to)=>{const x=ctx.createGain();x.gain.value=v;x.connect(to);return x},bq=t=>{const x=ctx.createBiquadFilter();x.type=t;return x};
  raw=g(0,end);wet=g(0,end);cafeBus=g(0,end);
  mono=ctx.createGain();mono.channelCountMode='explicit';hp=bq('highpass');peak=bq('peaking');shape=ctx.createWaveShaper();lp=bq('lowpass');
  mono.connect(hp).connect(peak).connect(shape).connect(lp).connect(wet);
  const c=ctx.createConvolver();c.normalize=false;c.buffer=roomIR(ctx);room=g(0,wet);lp.connect(c).connect(room);
  wets=[-.7,.7,-.4].map(p=>{const d=ctx.createDelay(.5),x=ctx.createGain(),n=ctx.createStereoPanner();n.pan.value=p;lp.connect(d).connect(x).connect(n).connect(wet);return {d,g:x}});
}
function tune(){
  if(!ctx||!src)return;const f=TONE[S.tone],set=(p,v,k=.25)=>p.setTargetAtTime(v,ctx.currentTime,k),a=S.play&&S.cafe;
  mono.channelCount=f.stereo?2:1;set(hp.frequency,f.hp);set(lp.frequency,f.lp);set(peak.frequency,f.peak?f.peak[0]:1000);set(peak.gain,f.peak?f.peak[1]:0);
  shape.curve=f.drive?Float32Array.from({length:1025},(_,i)=>Math.tanh((i/512-1)*f.drive)/f.drive):null;
  f.wet.forEach(([t,v],i)=>{wets[i].d.delayTime.value=t;set(wets[i].g.gain,v)});set(room.gain,f.room||0);
  set(raw.gain,S.play&&!S.cafe?RAW*MLV[S.mv]:0);set(wet.gain,a?GAIN*f.g*MLV[S.mv]:0);set(cafeBus.gain,a?3*CLV[S.cv]:0,.6);
  if(mix?.name!==S.mood)beds();
}
async function beds(){
  const name=S.mood;await Promise.all(CAFES[name].beds.map(b=>get(b[0])));if(S.mood!==name||mix?.name===name)return;
  const old=mix,f=CAFES[S.mood],o=ctx.createGain(),l=ctx.createBiquadFilter(),now=ctx.currentTime;
  if(old){old.o.gain.setTargetAtTime(0,now,.4);setTimeout(()=>{old.s.forEach(x=>x.stop());old.o.disconnect()},2200)}
  o.gain.value=0;o.gain.setTargetAtTime(f.g,now,.5);l.frequency.value=f.lp;l.connect(o).connect(cafeBus);
  mix={name:S.mood,o,cup:now+1,s:f.beds.map(([n,v,p])=>{const s=ctx.createBufferSource(),g=ctx.createGain(),q=ctx.createStereoPanner();s.buffer=buf[n];s.loop=true;s.playbackRate.value=rnd(.96,1.04);g.gain.value=v;q.pan.value=p;s.connect(g).connect(q).connect(l);s.start(0,rnd(0,40));return s})};
}
function cups(){
  const f=CAFES[S.mood];if(!S.play||!S.cafe||!f.cup||!mix||ctx.currentTime<mix.cup)return;
  const s=ctx.createBufferSource(),g=ctx.createGain(),p=ctx.createStereoPanner(),l=ctx.createBiquadFilter(),pan=rnd(-.9,.9);
  s.buffer=buf[CUPS[Math.floor(Math.random()*4)]];s.playbackRate.value=rnd(.92,1.1);l.frequency.value=rnd(3500,8000);g.gain.value=rnd(.05,.16);p.pan.value=pan;
  s.connect(l).connect(g).connect(p).connect(mix.o);s.start();mix.cup=ctx.currentTime+.6-Math.log(1-Math.random())*f.cup;if(CLV[S.cv])emit('cup',pan);
}
const set=o=>{if('cafe'in o||'mood'in o)clearTimeout(auto);Object.assign(S,o);tune();emit('state')};
let opening;
// 처음 누르면 원래 소리로 3초 들려주고 카페로 넘어간다. 바뀌는 순간을 듣게 하려는 것
async function listen(){
  if(S.play){clearTimeout(auto);set({play:false});return}
  if(opening)return;opening=true;emit('load');
  try{
    if(!ctx)await init();await ctx.resume();
    if(!src){src=ctx.createBufferSource();src.buffer=buf.song;src.loop=true;src.loopEnd=buf.song.duration-.06;src.connect(raw);src.connect(mono);src.start();timer=setInterval(cups,120)}
    const first=!listen.did;listen.did=true;
    set({play:true,...(first?{cafe:false}:{})});if(first)auto=setTimeout(()=>set({cafe:true}),3200);
  }finally{opening=false}
}
const STORE='https://chromewebstore.google.com/detail/jppahmifijhleilmcflabpklilcphfmg';
const PUZ='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 4.500a2 2 0 0 0-4 0V6H6.500A1.500 1.500 0 0 0 5 7.500V11h1.500a2 2 0 0 1 0 4H5v3.500A1.500 1.500 0 0 0 6.500 20H10v-1.500a2 2 0 0 1 4 0V20h3.500a1.500 1.500 0 0 0 1.500-1.500V15h.5a2 2 0 0 0 0-4H19V7.500A1.500 1.500 0 0 0 17.500 6H14z"/></svg>';
const GO='M7.5 4.5v15l13-7.5z',HALT='M6 6h12v12H6z';
const MOOD={quiet:['한산','두세 자리만 차고 잔 소리가 드문드문'],afternoon:['오후','적당히 찬 자리, 잔 소리 가끔'],lunch:['점심','자리가 다 차고 잔 소리가 잦음'],murmur:['웅성','잔 소리 없이 낮게 깔리는 말소리']};
const mark=(bg,c,n)=>`${bg?`<rect width="96" height="96" rx="22" fill="${bg}"/>`:''}<path d="M24 46h40v12a18 18 0 0 1-18 18h-4a18 18 0 0 1-18-18z" fill="${c}"/><path d="M64 50h4a8 8 0 0 1 0 16h-5" fill="none" stroke="${c}" stroke-width="5"/><path d="M39 35V17l15-3.5v18" fill="none" stroke="${n}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="34.5" cy="35" r="5.5" fill="${n}"/><circle cx="49.5" cy="31.5" r="5.5" fill="${n}"/>`;
const cup=(...a)=>`<svg viewBox="0 0 96 96">${mark(...a)}</svg>`;
const head=l=>`<div class="top"><div class="logo">${l}<span>카공</span></div><a class="cta" href="${STORE}" target="_blank" rel="noopener">${PUZ}<span>크롬에 추가</span></a></div>`;
const ACTS=`<div class="acts"><button class="hear"><svg viewBox="0 0 24 24" fill="currentColor"><path/></svg><span></span></button><div class="ab" role="group" aria-label="소리 견주기"><button data-cafe="0">원래 소리</button><button data-cafe="1">카페 소리</button></div></div>`;
// 아래쪽: 쓰는 법 셋, 안 되는 것, 설치
const R=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const ok='<circle cx="178" cy="22" r="17" fill="#F3B562"/><path d="m170 22 6 6 11-12" fill="none" stroke="#2A1B10" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',no='<circle cx="178" cy="22" r="17" fill="#E2452B"/><path d="m172 16 12 12m0-12-12 12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>';
const WHERE=[['크롬에서 연<br>유튜브, 스포티파이',`${R(8,22,170,112,10,'#fff')}<path d="M8 32a10 10 0 0 1 10-10h150a10 10 0 0 1 10 10v12H8z" fill="#D3E3FD"/>${R(18,28,56,16,5,'#fff')+R(20,51,146,11,5.5,'#E9EEF6')+R(8,68,170,56,0,'#15171c')}<path d="M8 124h170a10 10 0 0 1-10 10H18a10 10 0 0 1-10-10z" fill="#15171c"/><circle cx="93" cy="100" r="17" fill="#fff"/><path d="M88 91v18l15-9z" fill="#15171c"/>${ok}`],['컴퓨터에 따로<br>설치한 음악 앱',`<g opacity=".55">${R(8,22,170,112,10,'#15171c')+R(8,22,46,112,10,'#2b2f38')+R(18,36,26,6,3,'#7b818d')+R(18,50,26,6,3,'#7b818d')+R(18,64,26,6,3,'#7b818d')}<circle cx="116" cy="78" r="17" fill="#fff"/><path d="M111 69v18l15-9z" fill="#15171c"/></g>${no}`]];
const li=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const BILL=[['M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.500a2.500 2.500 0 0 1 0 5H16M8 3v2M12 3v2','카공 한 잔','0원'],['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0','회원 가입','없음'],['M4 10v4h3l9 5V5L7 10zM19.500 9.500a4 4 0 0 1 0 5','광고','없음'],['M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21','녹음','안 함'],['M12 15V4m-4 4 4-4 4 4M5 14v5h14v-5','소리 밖으로 보내기','안 함']];
const more=()=>`<section class="use" id="a-use"><div class="wrap"><h2>음악 탭에서 한 번 누르면 끝</h2>${chromeWin()}</div></section>
<section class="end" id="a-end"><div class="awn" aria-hidden="true"></div><div class="wrap"><div class="say"><h2>오늘은 여기가<br>카페예요</h2><a class="cta big" href="${STORE}" target="_blank" rel="noopener">${PUZ}<span>크롬 웹 스토어에서 설치하기</span></a><div class="where">${WHERE.map(([t,p])=>`<figure><svg viewBox="0 0 200 138" aria-hidden="true">${p}</svg><figcaption>${t}</figcaption></figure>`).join('')}</div></div>
<div class="bill"><div class="paper"><div class="shop">${cup('','#2F5D4A','#D98A2B')}<b>카공</b></div><ul>${BILL.map(([d,a,b])=>`<li>${li(d)}<span>${a}</span><i></i><b>${b}</b></li>`).join('')}</ul><div class="sum"><span>합계</span><b>0원</b></div></div></div>
<div class="foot"><a href="/kagong/privacy/">개인정보 안내</a><a href="mailto:kagong@sungd.uk">문의</a><a href="/">다른 프로젝트</a><span>음악은 holizna, 카페 소리는 freesound.org (CC0)</span><span>YouTube, Spotify와 관계없는 개인 프로젝트예요.</span></div></div></section>`;

// 가 — 나는 그대로 있고 방이 카페로 바뀐다
const guy=(x,y,k,body,hair,fl=1)=>`<g transform="translate(${x} ${y}) scale(${k*fl} ${k})"><g class="pop"><path d="M-30 78c0-48 12-64 32-64s32 16 32 64z" fill="${body}"/><path d="M14 36c10 12 22 18 38 16" stroke="${body}" stroke-width="14" stroke-linecap="round" fill="none"/><circle cx="4" cy="-8" r="21" fill="#F2C29B"/><path d="M-18 2c-8-30 8-38 24-37 15 1 21 12 18 18-10-4-18-2-25 2 0 9-3 15-8 21-5-1-8-2-9-4z" fill="${hair}"/></g></g>`;
const tbl=(x,y,k)=>`<g transform="translate(${x} ${y}) scale(${k})">${R(-52,0,104,10,5,'#4A2415')+R(-5,8,10,66,0,'#4A2415')+R(-26,72,52,8,4,'#4A2415')}<path d="M-12-14h22v4a10 10 0 0 1-22 0z" fill="#fff"/><path d="M10-12h4a4 4 0 0 1 0 8h-5" stroke="#fff" stroke-width="3" fill="none"/></g>`;
const lamp=(x,h)=>`${R(x-1.5,-500,3,h+500,0,'#3A1B10')}<path d="M${x-34} ${h+26}h68l70 250h-208z" fill="#FFD98F" opacity=".13"/><path d="M${x-34} ${h+26}q4-28 34-28t34 28z" fill="#FFC766"/>`;
const spk=(x,y)=>`${R(x-22,y,44,60,8,'#2A1B10')}<circle cx="${x}" cy="${y+38}" r="13" fill="#5b4030"/><circle cx="${x}" cy="${y+15}" r="6" fill="#5b4030"/>${[0,.8,1.6].map(d=>`<circle class="wave" style="animation-delay:${d}s" cx="${x}" cy="${y+30}" r="92"/>`).join('')}`;
const books=[70,84,62,78,90,66,74].map((h,i)=>R(270+i*27,290-h,20,h,3,['#4A5F94','#3B4D7C','#5C74AF'][i%3])).join('');
const A=()=>`<section class="v" id="a"><div class="hero" id="a-top">${head(cup('','#fff','#FFC766'))}<div class="txt"><h1>내 방이 카페가 돼요</h1><p class="sub">유튜브나 스포티파이로 듣던 음악을 카페 스피커 소리로 바꿔 주는 무료 크롬 확장이에요.</p>${ACTS}</div>
<svg class="scene" viewBox="0 0 1440 560" preserveAspectRatio="xMidYMax slice" overflow="visible" aria-hidden="true">
<g class="lay home">${R(-600,440,2640,300,0,'#151D31')+R(980,110,210,220,10,'#33456F')}<circle cx="1130" cy="168" r="24" fill="#F4E9C6"/>${R(1081,110,8,220,0,'#1D2740')+R(980,216,210,8,0,'#1D2740')+R(250,290,232,12,4,'#33456F')+books}</g>
<g class="lay in">${R(-600,440,2640,300,0,'#5B2B18')+R(0,250,310,196,8,'#C8693A')+R(-14,238,338,20,6,'#4A2415')+R(24,156,128,82,10,'#E9DCCB')+R(38,196,100,10,4,'#8E7F70')+R(52,172,20,10,4,'#E2452B')}<path d="M72 206v10M104 206v10" stroke="#8E7F70" stroke-width="7"/>${R(250,204,20,34,4,'#fff')+R(276,204,20,34,4,'#fff')+R(1176,70,230,200,10,'#FFE3AE')+R(1287,70,8,200,0,'#8C4628')+lamp(390,60)+lamp(1060,60)+spk(884,110)+spk(556,110)}</g>
<g class="lay in">${guy(198,166,.95,'#2F5D4A','#2A1B10')+guy(398,318,1,'#F3B562','#4A2415')+guy(552,318,1,'#E8E0D2','#2A1B10',-1)+tbl(475,374,1)+guy(890,318,1,'#4C7AA8','#2A1B10')+guy(1044,318,1,'#E2452B','#4A2415',-1)+tbl(967,374,1)+guy(1180,338,1.12,'#8FB59F','#2A1B10')+guy(1352,338,1.12,'#F0D9B8','#4A2415',-1)+tbl(1266,400,1.12)}</g>
<g transform="translate(720 336)">${R(-118,76,236,14,7,'#F0E3D0')}<path d="M-96 88v124M96 88v124" stroke="#F0E3D0" stroke-width="10" stroke-linecap="round"/><path d="M-52 134c0-74 16-104 52-104s52 30 52 104z" fill="#FF7A5C"/><circle cy="-8" r="35" fill="#2A1B10"/><path d="M-40-4a40 40 0 0 1 80 0" stroke="#fff" stroke-width="8" fill="none"/>${R(-49,-16,16,30,8,'#fff')+R(33,-16,16,30,8,'#fff')}<path d="M72 56h24v10a11 11 0 0 1-11 10h-2a11 11 0 0 1-11-10z" fill="#fff"/><path d="M96 59h4a5 5 0 0 1 0 10h-6" stroke="#fff" stroke-width="3" fill="none"/></g></svg><svg class="curve" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0Q720 104 1440 0V81H0z" fill="#F8ECDC"/></svg></div>${more()}</section>`;

// 조절 창 그림. 모두 여기 적힌 도형이다. ART.pic(줄, 값) 은 단추 그림, ART.scene() 은 위쪽 카페, ART.seats 는 분위기마다 앉는 손님
const KART=(()=>{
  const D=d=>`<svg viewBox="0 0 54 42" aria-hidden="true">${d}</svg>`,q=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const who=(x,y,k,b,h)=>`<g transform="translate(${x} ${y}) scale(${k})"><path d="M-9 17c0-12 3-16 9-16s9 4 9 16z" fill="${b}"/><circle cy="-5" r="6.500" fill="#F2C29B"/><path d="M-6.700-3c-2-9 3-11 7-11s8 3 6.500 10c-2-3-5-4-8-4-2 0-3 2-5.500 5z" fill="${h}"/></g>`;
  const mug=(f,s)=>`<path d="M14 14h23v11a9 9 0 0 1-9 9h-5a9 9 0 0 1-9-9z" fill="#fff" stroke="#8A5A3C" stroke-width="2"/><path d="M37 17h2.500a5 5 0 0 1 0 10H37" fill="none" stroke="#8A5A3C" stroke-width="3"/>${f?`<path d="M16 ${33-f}h19v${Math.max(0,f-8)}a7.500 7.500 0 0 1-7.500 7h-4a7.500 7.500 0 0 1-7.500-7z" fill="#8C4628"/>`:''}${s?'<path d="M21 10q-2.500-3 0-6M30 10q-2.500-3 0-6" fill="none" stroke="#8A5A3C" stroke-width="2.400" stroke-linecap="round"/>':''}`;
  const box=`${q(6,9,18,27,4,'#2A1B10')}<circle cx="15" cy="16" r="3" fill="#B98A63"/><circle cx="15" cy="27" r="6" fill="#B98A63"/><circle cx="15" cy="27" r="2.200" fill="#2A1B10"/>`,arc=(n)=>['M29 18a7 7 0 0 1 0 9','M34.500 13.500a14 14 0 0 1 0 18','M40 9a21 21 0 0 1 0 27'].slice(0,n).map(d=>`<path d="${d}" fill="none" stroke="#D9772B" stroke-width="3.200" stroke-linecap="round"/>`).join('');
  const X='<path d="m32 17 10 10m0-10-10 10" stroke="#C8472F" stroke-width="3.400" stroke-linecap="round"/>';
  const PIC={mood:{quiet:who(27,22,1,'#4C7AA8','#2A1B10')+q(12,38,30,3,1.5,'#4A2415'),afternoon:who(16,23,.92,'#E2452B','#4A2415')+who(38,23,.92,'#2F5D4A','#2A1B10')+q(5,38,44,3,1.5,'#4A2415'),lunch:who(18,16,.8,'#8FB59F','#2A1B10')+who(36,16,.8,'#4C7AA8','#4A2415')+who(9,25,.82,'#E2452B','#4A2415')+who(27,25,.82,'#F3B562','#2A1B10')+who(45,25,.82,'#2F5D4A','#2A1B10')+q(0,38,54,3,1.5,'#4A2415'),
    murmur:'<path d="M9 5h23a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5H19l-7 6v-6H9a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5z" fill="#8FB59F"/><path d="M41 15h4a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5v6l-7-6H26a5 5 0 0 1-5-5v-1h12a8 8 0 0 0 8-8z" fill="#F3B562"/><circle cx="13" cy="14.500" r="2" fill="#fff"/><circle cx="20.500" cy="14.500" r="2" fill="#fff"/><circle cx="28" cy="14.500" r="2" fill="#fff"/>'},
   cafe:{off:mug(0)+'<path d="M9 7l36 30" stroke="#C8472F" stroke-width="3.400" stroke-linecap="round"/>',low:mug(8.5),mid:mug(12),high:mug(17,1)},music:{off:box+X,low:box+arc(1),mid:box+arc(2),high:box+arc(3)},
   tone:{cafe:q(26,0,2,8,0,'#4A2415')+'<path d="M11 24C11 12 18 8 27 8s16 4 16 16z" fill="#2F5D4A"/><ellipse cx="27" cy="24" rx="16" ry="4.500" fill="#1F4234"/><path d="M17 33l-3 6M27 34v6M37 33l3 6" stroke="#D9772B" stroke-width="3" stroke-linecap="round"/>',
    radio:'<path d="M14 13 38 3" stroke="#4A2415" stroke-width="2.400" stroke-linecap="round"/>'+q(6,12,42,27,6,'#E2703F')+'<circle cx="18" cy="26" r="8" fill="#FFE3AE"/><circle cx="18" cy="26" r="3.500" fill="#8C4628"/>'+q(30,18,13,6,2,'#FFF9EF')+'<circle cx="33" cy="32" r="2.600" fill="#FFF9EF"/><circle cx="41" cy="32" r="2.600" fill="#FFF9EF"/>',
    hifi:[4,33].map(x=>q(x,4,17,35,3,'#6B3A22')+`<circle cx="${x+8.5}" cy="12" r="3" fill="#FFE3AE"/><circle cx="${x+8.5}" cy="27" r="6.500" fill="#2A1B10"/><circle cx="${x+8.5}" cy="27" r="2.500" fill="#FFE3AE"/>`).join('')+q(23,30,8,9,1,'#B98A63'),
    nextdoor:q(0,4,54,35,3,'#D8C6B0')+q(18,8,20,31,2,'#6B3A22')+q(21,12,14,11,1.5,'#8C5533')+'<circle cx="34" cy="28" r="1.800" fill="#F3B562"/><path d="M42 17a6 6 0 0 1 0 8M46.500 13a12 12 0 0 1 0 16" fill="none" stroke="#B0723F" stroke-width="2.400" stroke-linecap="round"/>'}};
  const CUST=[[36,'#F3B562','#4A2415'],[92,'#E8E0D2','#2A1B10'],[154,'#4C7AA8','#2A1B10'],[210,'#E2452B','#4A2415'],[248,'#8FB59F','#2A1B10']],IN={quiet:[1],afternoon:[0,1,3],lunch:[0,1,2,3,4],murmur:[0,1,2,3,4]};
  const side=()=>`${[64,182,300].map(x=>`${q(x-.8,60,1.6,14,0,'#3A1B10')}<path d="M${x-11} 82q1-9 11-9t11 9z" fill="#FFC766"/><path class="glow" d="M${x-11} 82h22l22 70h-66z" fill="#FFD98F" opacity=".16"/>`).join('')}${q(0,156,360,12,0,'#4A2415')}${CUST.map(([x,b,h],i)=>`<g class="p" data-i="${i}">${who(x,127,1.5,b,h)}</g>`).join('')}${[64,182].map(x=>q(x-24,131,48,5,2.500,'#3A1B10')+q(x-2,136,4,20,0,'#3A1B10')+`<path d="M${x-5} 123h10v3a5 5 0 0 1-10 0z" fill="#fff"/>`).join('')}`;
  return {pic:(k,v)=>D(PIC[k][v]),scene:side,seats:IN};
})();
// 크롬처럼 생긴 창. 음악 틀기, 카공 누르기, 다른 탭 가기를 직접 해 본다
const LV=[['off','끔'],['low','작게'],['mid','보통'],['high','크게']],ROWS={mood:['분위기',Object.entries(MOOD).map(([k,v])=>[k,v[0]])],cv:['카페 소리',LV],mv:['음악',LV],tone:['스피커',[['cafe','카페'],['radio','라디오'],['hifi','하이파이'],['nextdoor','옆방']]]};
const W={tab:'music',pop:false},D={on:false,play:false,cafe:false,k:1,run:0,touched:false},X=()=>D.on?D:S,ic=(d,f)=>`<svg viewBox="0 0 24 24" ${f?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true"><path d="${d}"/></svg>`;
const I={back:'M19 12H5m6-7-7 7 7 7',fwd:'M5 12h14m-6-7 7 7-7 7',load:'M20 12a8 8 0 1 1-2.4-5.7M20 3v5h-5',tune:'M4 8h9m5 0h2M4 16h2m5 0h9M13 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M6 16a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',star:'m12 4 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  puzzle:'M14 4.5a2 2 0 0 0-4 0V6H6.5A1.5 1.5 0 0 0 5 7.5V11h1.5a2 2 0 0 1 0 4H5v3.5A1.5 1.5 0 0 0 6.5 20H10v-1.5a2 2 0 0 1 4 0V20h3.500a1.500 1.500 0 0 0 1.500-1.500V15h.5a2 2 0 0 0 0-4H19V7.500A1.500 1.500 0 0 0 17.500 6H14z',dots:'M12 5.500h.01M12 12h.01M12 18.500h.01',x:'m6 6 12 12M18 6 6 18',plus:'M12 5v14M5 12h14',spk:'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',down:'m6 9 6 6 6-6',pen:'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500'};
const ART=`<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="#F6C9A8"/><circle cx="142" cy="62" r="30" fill="#F2784B"/><path d="M0 138q50-34 100-10t100-12v84H0z" fill="#3B5B8C"/><path d="M0 164q60-24 110-4t90-8v48H0z" fill="#22375C"/></svg>`;
const SONGS=[['Lofi E-Piano Loop','holizna','0:40'],['늦은 오후','샘플 곡','3:12'],['창가 자리','샘플 곡','2:48'],['두 번째 잔','샘플 곡','3:35']];
const cov=(bg,d)=>`<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="${bg}"/>${d}</svg>`;
const LIB=[[ART,'집중할 때 듣는 곡'],[cov('#2E4A6B','<path d="M10 10v9m10-5v9m10-12v9M13 27v6m12-5v6" stroke="#9CC3EC" stroke-width="3" stroke-linecap="round"/>'),'비 오는 날'],[cov('#5A3E7A','<path d="M0 30h40v10H0z" fill="#33224A"/><circle cx="20" cy="30" r="9" fill="#F3A6C0"/>'),'퇴근길'],[cov('#E8C15A','<circle cx="20" cy="20" r="9" fill="#FFF3CF"/>'),'주말 아침']];
const ctl=d=>`<span class="ct2">${ic(d)}</span>`;
const WRITE='카페에서 공부가 잘되는 이유를 정리했다. 너무 조용한 방보다 낮은 말소리가 깔린 곳에서 글이 더 잘 써진다고 느끼는 사람이 많다.';
const krow=(k,[n,o])=>{const thin=o===LV,pk={cv:'cafe',mv:'music'}[k]||k;return `<div class="row${thin?' thin':''}">${thin?`<div class="now" data-n="${k}" data-p="${pk}"></div>`:''}<span>${n}</span><div class="seg" role="group" aria-label="${n}">${o.map(([v,t])=>`<button data-k="${k}" data-v="${v}">${thin?'':KART.pic(k,v)}<span>${t}</span></button>`).join('')}</div></div>`};
const card=()=>`<div class="kg" role="dialog" aria-label="카공 조절 창"><header><svg viewBox="0 0 360 168" aria-hidden="true">${KART.scene()}</svg><div class="cap"><b></b><small></small></div><button class="pw" aria-label="켜고 끄기"><svg viewBox="0 0 24 24" fill="currentColor"><path/></svg></button></header><div class="rows">${Object.entries(ROWS).map(([k,r])=>krow(k,r)).join('')}</div></div>`;
const tabBtn=(k,fav,t)=>`<button class="tb" data-tab="${k}"><span class="fav">${fav}</span><span class="tt">${t}</span><i class="aud">${ic(I.spk)}</i><i class="cl">${ic(I.x)}</i></button>`;
const chromeWin=()=>`<div class="try" role="group" aria-label="쓰는 법"><div class="path"><button data-go="1"><span class="dot">${ic(GO,1)}</span><span>유튜브나 스포티파이를 틀고</span></button><i class="lnk"></i><button data-go="2"><span class="dot">${cup('','#2F5D4A','#D9822B')}</span><span>카공을 누르면</span></button><i class="lnk"></i><button data-go="3"><span class="dot">${ic(I.pen)}</span><span>카페에서 할 일 시작</span></button></div><button class="self">${ic(I.spk)}<span>소리 켜고 직접 해 보기</span></button></div>
<div class="cw"><div class="strip"><span class="dn">${ic(I.down)}</span>${tabBtn('music',ART,'내 플레이리스트')}${tabBtn('doc','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2h10l5 5v15H5z" fill="#4C8DF6"/><path d="M8.500 11h7M8.500 14h7M8.500 17h4.500" stroke="#fff" stroke-width="1.600"/></svg>','기말 리포트')}<span class="pl">${ic(I.plus)}</span><span class="wc">${ic('M6 12h12')}${ic('M7 7h10v10H7z')}${ic(I.x)}</span></div>
<div class="tool"><span class="nv">${ic(I.back)}</span><span class="nv off">${ic(I.fwd)}</span><span class="nv">${ic(I.load)}</span><div class="omni"><span class="site">${ic(I.tune)}</span><span class="u"></span><span class="st">${ic(I.star)}</span></div><button class="kx" aria-label="카공">${cup('#2F5D4A','#fff','#F3B562')}<em>ON</em></button><span class="nv">${ic(I.puzzle)}</span><span class="me">나</span><span class="nv">${ic(I.dots)}</span></div>
<div class="pg"><div class="mus"><aside class="lib"><div class="nvi">${ic('M4 11l8-7 8 7v9h-5v-6H9v6H4z')}<span>홈</span></div><div class="nvi">${ic('M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13M15.500 15.500 20 20')}<span>검색</span></div><div class="lh">내 라이브러리</div>${LIB.map(([c,t],i)=>`<div class="pli${i?'':' cur'}">${c}<div><b>${t}</b><small>플레이리스트</small></div></div>`).join('')}</aside>
<div class="mn"><div class="al">${ART}<div><small>플레이리스트</small><b>집중할 때 듣는 곡</b><span>4곡, 10분</span></div></div><div class="go"><button class="pbig" aria-label="재생"><svg viewBox="0 0 24 24" fill="currentColor"><path/></svg></button>${ctl('M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z')+ctl('M12 4v11m-4.500-4.500L12 15l4.500-4.500M5 20h14')+ctl('M5.500 12h.01M12 12h.01M18.500 12h.01')}</div>
<div class="ls">${SONGS.map(([t,a,d],i)=>`<div${i?'':' class="cur"'}><span class="no">${i?i+1:'<i></i><i></i><i></i>'}</span><span class="sn"><b>${t}</b><small>${a}</small></span><span>${d}</span></div>`).join('')}</div></div>
<div class="pb"><div class="nw">${ART}<div class="nm"><b>Lofi E-Piano Loop</b><small>holizna</small></div></div><div class="mid"><div class="cs">${ctl('M4 7h3l9 10h4m-3-3 3 3-3 3M4 17h3l2.500-2.800M13.500 9.800 16 7h4m-3-3 3 3-3 3')+ctl('M18 6v12l-9-6zM6 6v12')}<button class="pp" aria-label="재생"><svg viewBox="0 0 24 24" fill="currentColor"><path/></svg></button>${ctl('M6 6v12l9-6zM18 6v12')+ctl('M7 8h10a3 3 0 0 1 3 3v1m-3-7 3 3-3 3M17 18H7a3 3 0 0 1-3-3v-1m3 7-3-3 3-3')}</div><div class="bar2"><span class="tm">0:00</span><div class="ln"><i></i></div><span class="t2">0:40</span></div></div><div class="vol">${ic(I.spk)}<div class="vl"><i></i></div></div></div></div>
<div class="doc"><div class="dt"><span>파일</span><span>수정</span><span>보기</span><span>삽입</span></div><div class="sh"><b>카페에서 공부가 잘되는 이유</b><p><span class="wr"></span><i class="ct"></i></p></div></div>${card()}</div>
<span class="tip" aria-hidden="true"></span><button class="veil" aria-label="소리 켜고 직접 해 보기" tabindex="-1"></button><svg class="hand" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="3" r="4"/><path d="M5 3v16l4.200-4 2.700 6 2.800-1.200-2.700-5.900h5.800z" fill="#111" stroke="#fff" stroke-width="1.500" stroke-linejoin="round"/></svg></div>`;

function drawCard(){
  $1('.cap b').textContent={quiet:'한산한 카페',afternoon:'오후의 카페',lunch:'점심의 카페',murmur:'웅성임만'}[S.mood];$1('.cap small').textContent=MOOD[S.mood][1];$1('.pw path').setAttribute('d',X().play&&X().cafe?HALT:GO);$1('.kg').classList.toggle('lit',X().play&&X().cafe);
$$('.kg .p').forEach(g=>g.classList.toggle('in',KART.seats[S.mood].includes(+g.dataset.i)));$$('.kg .now').forEach(x=>x.innerHTML=KART.pic(x.dataset.p,S[x.dataset.n]));
}
// 지금 할 차례: 1 재생, 2 카공, 3 다른 탭, 4 다 해 봄
const stepNow=()=>!S.play?1:!S.cafe?2:W.tab==='doc'?4:3;
function drawWin(){
  const w=$1('.cw');if(!w)return;drawCard();const n=D.on?D.k:stepNow(),on=X().play&&X().cafe;
  w.classList.toggle('demo',D.on);$1('.try').classList.toggle('demo',D.on);
  w.classList.toggle('snd',X().play);w.classList.toggle('kon',on);w.classList.toggle('kopen',W.pop);w.dataset.at=W.tab;w.dataset.n=n;
  $1('.omni .u').textContent=W.tab==='music'?'내 음악 사이트':'docs.example.com/report';
  $$('.pp path,.pbig path').forEach(x=>x.setAttribute('d',X().play?'M7 5h3.500v14H7zM13.500 5H17v14h-3.500z':GO));$1('.pp').setAttribute('aria-label',S.play?'멈추기':'재생');
  $$('.tb').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===W.tab));
  $$('[data-go]').forEach(b=>{const k=+b.dataset.go;b.classList.toggle('on',k===Math.min(n,3));b.classList.toggle('done',k<n&&!(k===3&&n!==4))});
  $$('.lnk').forEach((l,i)=>{l.classList.toggle('full',i+1<n);l.classList.toggle('run',D.on&&i+1===n)});
  if(D.on)$1('.tip').hidden=true;else placeTip(n);
}
function placeTip(n){
  const w=$1('.cw'),t=$1('.tip'),el=n===1?(W.tab==='music'?$1('.pp'):$1('[data-tab=music]')):n===2?$1('.kx'):n===3?$1('[data-tab=doc]'):null;
  t.hidden=!el;if(!el)return;const a=el.getBoundingClientRect(),b=w.getBoundingClientRect(),up=n===1&&W.tab==='music';
  t.textContent=n===1?'재생을 눌러 보세요':n===2?'카공을 눌러 보세요':'다른 탭으로 가 보세요';
  const x=a.left-b.left+(n===3?Math.min(70,a.width/2):a.width/2),half=t.offsetWidth/2,c=Math.min(Math.max(x,half+8),b.width-half-8);
  t.style.left=c+'px';t.style.setProperty('--ar',x-c+'px');t.style.top=(up?a.top-b.top-t.offsetHeight-12:a.bottom-b.top+10)+'px';t.classList.toggle('up',up);
}
async function kagongClick(){  // 실제 확장처럼: 음악이 나오면 열자마자 켜진다
  W.pop=!W.pop;if(W.pop&&S.play&&!S.cafe)set({cafe:true});else draw();
}
let typed=0;
// 화면에 들어오면 손이 저절로 세 단계를 지나간다. 소리는 브라우저가 막으므로 누른 뒤에만 난다
async function demo(){
  const id=++D.run,live=()=>D.on&&id===D.run,nap=t=>new Promise(r=>setTimeout(r,t));D.on=true;
  const go=async(q,dx=0)=>{const a=$1(q).getBoundingClientRect(),b=$1('.cw').getBoundingClientRect(),h=$1('.hand');h.style.transform=`translate(${a.left-b.left+(dx||a.width/2)-5}px,${a.top-b.top+a.height/2-3}px)`;await nap(1000);if(live()){h.classList.remove('tap');void h.getBoundingClientRect();h.classList.add('tap');await nap(220)}};
  while(live()){
    Object.assign(D,{play:S.play,cafe:false,k:1});W.tab='music';W.pop=false;typed=0;drawWin();await nap(700);if(!live())return;
    if(!D.play){await go('.pp');if(!live())return;D.play=true;drawWin()}
    await nap(1700);if(!live())return;
    D.k=2;drawWin();await go('.kx');if(!live())return;D.cafe=true;W.pop=true;drawWin();await nap(3000);if(!live())return;
    D.k=3;drawWin();await go('[data-tab=doc]',64);if(!live())return;W.tab='doc';W.pop=false;drawWin();await nap(5200);
  }
}
const demoEnd=()=>{D.on=false;D.run++};
function bindWin(){
  if(!$1('.cw'))return;
  const play=()=>{listen.did=true;if(!S.play)set({cafe:false});return listen()};
  // 직접 해 보기: 음악을 틀어 주고 카공을 누를 차례부터 넘겨준다
  const take=async()=>{D.touched=true;demoEnd();W.tab='music';W.pop=false;typed=0;if(!S.play)await play();else set({cafe:false});draw()};
  $1('.self').onclick=$1('.veil').onclick=take;
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)new IntersectionObserver(([e])=>{if(D.touched)return;if(e.isIntersecting&&!D.on)demo();else if(!e.isIntersecting&&D.on){demoEnd();drawWin()}},{threshold:.35}).observe($1('.cw'));
  $1('.pp').onclick=$1('.pbig').onclick=play;$1('.kx').onclick=kagongClick;$1('.pw').onclick=()=>S.play?set({cafe:!S.cafe}):listen();
  $$('.tb').forEach(b=>b.onclick=()=>{W.tab=b.dataset.tab;W.pop=false;draw()});
  $1('.pg').addEventListener('click',e=>{if(W.pop&&!e.target.closest('.kg')){W.pop=false;draw()}});
  $$('[data-go]').forEach(b=>b.onclick=async()=>{const k=+b.dataset.go;D.touched=true;demoEnd();
    if(!S.play)await play();W.tab=k===3?'doc':'music';W.pop=k===2;set({cafe:k>1})});
  addEventListener('resize',()=>drawWin());document.fonts.ready.then(drawWin);
}
setInterval(()=>{
  if(!$1('.cw'))return;const s=Math.floor(t0%40);$1('.tm').textContent='0:'+String(s).padStart(2,'0');$1('.ln i').style.width=t0%40/40*100+'%';
  if(W.tab==='doc'){typed=Math.min(typed+1,WRITE.length);$1('.wr').textContent=WRITE.slice(0,typed)}
},110);

const V={a:['가',A]},root=document.getElementById('root');let now='a';
const $$=q=>root.querySelectorAll(q),$1=q=>root.querySelector(q);
function show(k){
  now=k;root.innerHTML=V[k][1]();scrollTo(0,0);
  $$('.hear').forEach(b=>b.onclick=listen);$$('[data-cafe]').forEach(b=>b.onclick=()=>set({cafe:b.dataset.cafe==='1'}));
  // 분위기를 고르면 바로 그 카페로 들린다
  $$('[data-k]').forEach(b=>b.onclick=()=>{set({[b.dataset.k]:b.dataset.v});if(!S.play)listen();else if(!S.cafe)set({cafe:true})});
  bindWin();
  new IntersectionObserver(([e],o)=>{if(e.isIntersecting){e.target.classList.add('out');o.disconnect()}},{threshold:.3}).observe($1('.bill'));
  draw();
}
function draw(){
  const v=$1('.v');v.classList.toggle('play',S.play);v.classList.toggle('cafe',S.cafe);
  $$('.hear').forEach(b=>{b.querySelector('path').setAttribute('d',S.play?HALT:GO);b.lastElementChild.textContent=S.play?'멈추기':'소리 들어 보기'});
  $$('[data-cafe]').forEach(b=>{const o=(b.dataset.cafe==='1')===S.cafe;b.classList.toggle('on',o);b.setAttribute('aria-pressed',o)});
  $$('[data-k]').forEach(b=>{const o=S[b.dataset.k]===b.dataset.v;b.classList.toggle('on',o);b.setAttribute('aria-pressed',o)});
  if(now==='a')$$('.pop').forEach((g,i)=>{g.classList.toggle('on',i<={quiet:1,afternoon:4,lunch:6,murmur:6}[S.mood]);g.style.transitionDelay=i*90+'ms'});
  drawWin();
}
subs.push((e,d)=>{
  if(e==='load')$$('.hear span').forEach(x=>x.textContent='준비 중');
  if(e==='state')draw();
});
let t0=0;setInterval(()=>{if(S.play||D.on&&D.play)t0+=.2},200);
show('a');
