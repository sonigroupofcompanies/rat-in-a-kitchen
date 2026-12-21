/*! Perlevel loading screen | drop-in, no dependencies
 * Usage: <script src="perlevel-loader.js"></script> as the FIRST tag inside <head>.
 * Auto-hides when the page finishes loading. For SPAs add data-manual to the script tag
 * and call window.PerlevelLoader.hide() when your app is ready.
 * Options (attributes on the script tag): data-manual, data-min="1600" (ms), data-bg="#0E0B1F", data-wordmark="false"
 */
(function(){
var D={"levels":[[["M1.000 0.000L1.420 -0.420L1.420 -1.420L1.000 -1.000Z","#2318A0"],["M0.000 0.000L1.000 0.000L1.000 -1.000L0.000 -1.000Z","#3D2FE0"]],[["M1.000 -1.000L1.420 -1.420L1.420 -2.420L1.000 -2.000Z","#430DC5"],["M0.000 -1.000L1.000 -1.000L1.000 -2.000L0.000 -2.000Z","#6E37F2"]],[["M3.000 -2.000L3.420 -2.420L3.420 -3.420L3.000 -3.000Z","#7A13C3"],["M1.000 -3.000L3.000 -3.000L3.420 -3.420L1.420 -3.420Z","#C385EF"],["M0.000 -2.000L3.000 -2.000L3.000 -3.000L0.000 -3.000Z","#A541EC"]],[["M1.000 -3.000L1.420 -3.420L1.420 -4.420L1.000 -4.000Z","#B7209A"],["M4.000 -3.000L4.420 -3.420L4.420 -4.420L4.000 -4.000Z","#B7209A"],["M3.000 -4.000L4.000 -4.000L4.420 -4.420L3.420 -4.420Z","#E78DD6"],["M0.000 -3.000L1.000 -3.000L1.000 -4.000L0.000 -4.000Z","#E04DC4"],["M3.000 -3.000L4.000 -3.000L4.000 -4.000L3.000 -4.000Z","#E04DC4"]],[["M3.000 -4.000L3.420 -4.420L3.420 -5.420L3.000 -5.000Z","#FF183D"],["M0.000 -5.000L3.000 -5.000L3.420 -5.420L0.420 -5.420Z","#FDB8C3"],["M0.000 -4.000L3.000 -4.000L3.000 -5.000L0.000 -5.000Z","#FF6F86"]]],"back":"M1.420 -4.000L3.000 -4.000L3.000 -3.420L1.420 -3.420Z","floor":"M1.000 -3.000L3.000 -3.000L3.000 -3.420L1.420 -3.420Z","floater":[["M0.180 0.440L0.440 0.180L0.440 -0.440L0.180 -0.180Z","#6CC22E"],["M-0.440 -0.180L0.180 -0.180L0.440 -0.440L-0.180 -0.440Z","#E6FFA6"],["M-0.440 0.440L0.180 0.440L0.180 -0.180L-0.440 -0.180Z","#B6FF5C"]],"home":[3.4901999999999997,-5.9902],"portal":[2.21,-3.71],"bbox":[0.0,-6.4304,4.42,0.0],"wm":["M19.7519921875 -30.0Q23.6879833984375 -30.0 26.49997802734375 -28.688001708984373Q29.31197265625 -27.37600341796875 30.795970458984375 -24.98000732421875Q32.27996826171875 -22.58401123046875 32.27996826171875 -19.368017578125002Q32.27996826171875 -16.15202392578125 30.795970458984375 -13.75602783203125Q29.31197265625 -11.36003173828125 26.49997802734375 -10.048033447265626Q23.6879833984375 -8.73603515625 19.7519921875 -8.73603515625H6.911982421875V-16.07999267578125H19.167998046875Q20.9280126953125 -16.07999267578125 21.908021240234376 -16.95199951171875Q22.88802978515625 -17.82400634765625 22.88802978515625 -19.368017578125002Q22.88802978515625 -20.9440283203125 21.908021240234376 -21.800035400390627Q20.9280126953125 -22.656042480468752 19.167998046875 -22.656042480468752H7.719978027343751L11.9039501953125 -26.89601806640625V0.0H2.5920117187500002V-30.0ZM62.5919775390625 -18.2879833984375V-11.7120166015625H40.31999755859375V-18.2879833984375ZM46.67995361328125 -15.0 44.7839501953125 -3.39197265625 41.14396728515625 -7.4399560546875H64.0079736328125V0.0H35.544008789062495L37.78401123046875 -15.0L35.544008789062495 -30.0H63.8079736328125V-22.5600439453125H41.14396728515625L44.7839501953125 -26.60802734375ZM75.7439697265625 -17.02399169921875H86.24799560546874Q87.99200927734375 -17.02399169921875 88.97201782226563 -17.83999755859375Q89.9520263671875 -18.65600341796875 89.9520263671875 -20.16001220703125Q89.9520263671875 -21.672021484375 88.97201782226563 -22.484027099609378Q87.99200927734375 -23.29603271484375 86.24799560546874 -23.29603271484375H74.43997802734376L78.6239501953125 -27.600012207031252V0.0H69.31201171875V-30.0H87.62398193359375Q91.13597656249999 -30.0 93.77197265625 -28.76400146484375Q96.40796875 -27.5280029296875 97.87596679687499 -25.332005615234372Q99.34396484375 -23.13600830078125 99.34396484375 -20.16001220703125Q99.34396484375 -17.26401611328125 97.87596679687499 -15.052019042968752Q96.40796875 -12.84002197265625 93.77197265625 -11.620023193359376Q91.13597656249999 -10.4000244140625 87.62398193359375 -10.4000244140625H75.7439697265625ZM79.7439990234375 -14.040000000000001H90.103935546875L100.45595947265625 0.0H89.7520263671875Z","M11.9039501953125 -30.0V-4.11997314453125L7.719978027343751 -8.2879443359375H30.0959814453125V0.0H2.5920117187500002V-30.0ZM60.4719775390625 -18.2879833984375V-11.7120166015625H38.19999755859375V-18.2879833984375ZM44.55995361328125 -15.0 42.6639501953125 -3.39197265625 39.023967285156246 -7.4399560546875H61.8879736328125V0.0H33.4240087890625L35.66401123046875 -15.0L33.4240087890625 -30.0H61.6879736328125V-22.5600439453125H39.023967285156246L42.6639501953125 -26.60802734375ZM85.68796875 -4.2239697265625H81.799990234375L92.928017578125 -30.0H102.69595458984375L88.91994384765624 0.0H78.33601562499999L64.56000488281249 -30.0H74.527939453125ZM132.23197753906248 -18.2879833984375V-11.7120166015625H109.95999755859374V-18.2879833984375ZM116.31995361328124 -15.0 114.4239501953125 -3.39197265625 110.78396728515625 -7.4399560546875H133.6479736328125V0.0H105.1840087890625L107.42401123046875 -15.0L105.1840087890625 -30.0H133.4479736328125V-22.5600439453125H110.78396728515625L114.4239501953125 -26.60802734375ZM148.26395019531247 -30.0V-4.11997314453125L144.07997802734374 -8.2879443359375H166.4559814453125V0.0H138.95201171875V-30.0Z",101.24000000000001,269.28000000000003]};
var me=document.currentScript||{},A=function(k){return me.getAttribute?me.getAttribute(k):null};
var manual=A('data-manual')!==null, minMs=+(A('data-min')||1600), bg=A('data-bg')||'#0E0B1F', showWm=A('data-wordmark')!=='false';
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var NS='http://www.w3.org/2000/svg';
var b=D.bbox, bw=b[2]-b[0], bh=b[3]-b[1], pad=.25;
var css='#plv-loader{position:fixed;inset:0;z-index:2147483647;background:'+bg+';display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;transition:opacity .5s ease,visibility .5s;}'+
'#plv-loader.plv-out{opacity:0;visibility:hidden;}#plv-loader svg{display:block;overflow:visible}'+
'#plv-loader .plv-icon{width:clamp(84px,14vmin,140px);height:auto}'+
'#plv-loader .plv-wm{width:clamp(150px,26vmin,240px);height:auto;opacity:0;transform:translateY(8px);transition:opacity .5s ease,transform .5s ease}'+
'#plv-loader.plv-built .plv-wm{opacity:1;transform:none}'+
'#plv-loader .plv-bar{width:clamp(90px,14vmin,140px);height:3px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;opacity:0;transition:opacity .4s}'+
'#plv-loader.plv-built .plv-bar{opacity:1}'+
'#plv-loader .plv-bar i{display:block;height:100%;width:40%;border-radius:3px;background:linear-gradient(90deg,#6E37F2,#E04DC4,#B6FF5C);animation:plv-bar 1.1s ease-in-out infinite}'+
'@keyframes plv-bar{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}';
var st=document.createElement('style');st.textContent=css;(document.head||document.documentElement).appendChild(st);
var lv='',i,j;
for(i=0;i<D.levels.length;i++){lv+='<g id="plv-l'+i+'">';for(j=0;j<D.levels[i].length;j++)lv+='<path d="'+D.levels[i][j][0]+'" fill="'+D.levels[i][j][1]+'" stroke="'+D.levels[i][j][1]+'" stroke-width=".02" stroke-linejoin="round"/>';lv+='</g>';
 if(i===2)lv+='<g id="plv-portal" opacity="0"><path d="'+D.back+'" fill="url(#plv-pg)"/><path d="'+D.floor+'" fill="url(#plv-fg)"/></g>';}
var fl='';for(j=0;j<D.floater.length;j++)fl+='<path d="'+D.floater[j][0]+'" fill="'+D.floater[j][1]+'" stroke="'+D.floater[j][1]+'" stroke-width=".015"/>';
var svg='<svg class="plv-icon" xmlns="'+NS+'" viewBox="'+(b[0]-pad)+' '+(b[1]-pad)+' '+(bw+2*pad)+' '+(bh+2*pad)+'" aria-hidden="true"><defs>'+
'<linearGradient id="plv-pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2FFC2"/><stop offset=".55" stop-color="#B6FF5C"/><stop offset="1" stop-color="#4FE3FF"/></linearGradient>'+
'<linearGradient id="plv-fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9FFB8"/><stop offset="1" stop-color="#9BE84A"/></linearGradient>'+
'<linearGradient id="plv-lv" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6E37F2"/><stop offset=".5" stop-color="#C447DA"/><stop offset="1" stop-color="#FF6F86"/></linearGradient></defs>'+
lv+'<g id="plv-fl" opacity="0">'+fl+'</g></svg>';
var wm=showWm?'<svg class="plv-wm" xmlns="'+NS+'" viewBox="0 -32 '+D.wm[3]+' 34" aria-hidden="true"><path d="'+D.wm[0]+'" fill="#fff"/><path transform="translate('+D.wm[2]+' 0)" d="'+D.wm[1]+'" fill="url(#plv-lv)"/></svg>':'';
var el=document.createElement('div');el.id='plv-loader';el.setAttribute('role','progressbar');el.setAttribute('aria-label','Loading');
el.innerHTML=svg+wm+'<div class="plv-bar"><i></i></div>';
(document.body||document.documentElement).appendChild(el);
var $=function(id){return document.getElementById(id)};
var cl=function(v){return v<0?0:v>1?1:v},P=function(t,a,d){return cl((t-a)/d)};
var oc=function(p){return 1-Math.pow(1-p,3)},io=function(p){return p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2};
var ob=function(p){var c1=1.9,c3=c1+1;return 1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2)};
var BUILD=1.75,t0=null,ready=false,exitAt=null,done=false;
function frame(now){
  if(done||!el.isConnected)return;
  if(t0===null)t0=now; var t=reduce?99:(now-t0)/1000;
  for(var z=0;z<5;z++){var s=.1+z*.2,p=P(t,s,.4),g=$('plv-l'+z);
    var bump=t>BUILD?Math.max(0,Math.sin(((t-BUILD)*Math.PI*2/1.2)-z*.55))*.07:0;
    g.setAttribute('opacity',P(t,s,.08));g.setAttribute('transform','translate(0 '+((1-ob(p))*-3.2-bump)+')');}
  var pp=P(t,1.05,.3);$('plv-portal').setAttribute('opacity',pp<1?pp*(.55+.45*Math.abs(Math.sin(t*50))):1);
  var h=D.home,pc=D.portal,x=h[0],y=h[1],sc=1,sx=1,sy=1,f=$('plv-fl');
  if(t<1.3){f.setAttribute('opacity',0)}else{f.setAttribute('opacity',1);
    var jp=P(t,1.3,.42),e=io(jp);x=pc[0]+(h[0]-pc[0])*e;y=pc[1]+(h[1]-pc[1])*e-Math.sin(Math.PI*jp)*1.4;sc=.35+.65*oc(jp);
    if(jp<1){sx=.85;sy=1.18}
    if(t>BUILD){var c=((t-BUILD)%1.2)/1.2,hop=Math.sin(Math.PI*Math.min(1,c/.55));y-=hop*.75;   // idle hop
      if(c>=.55&&c<.75){var q=Math.sin((c-.55)/.2*Math.PI);sx=1+.3*q;sy=1-.25*q}else if(c<.55){sx=.92;sy=1.1}}
  }
  if(exitAt!==null){var xp=P(now,exitAt,450);y-=io(xp)*5;sc*=1-.4*xp;}
  f.setAttribute('transform','translate('+x+' '+y+') scale('+(sc*sx)+' '+(sc*sy)+')');
  if(t>BUILD&&!el.classList.contains('plv-built'))el.classList.add('plv-built');
  if(ready&&exitAt===null&&t*1000>=Math.max(minMs,BUILD*1000)){exitAt=now;setTimeout(function(){el.classList.add('plv-out')},180);
    setTimeout(function(){done=true;el.parentNode&&el.parentNode.removeChild(el);st.parentNode&&st.parentNode.removeChild(st);
      try{window.dispatchEvent(new CustomEvent('perlevel:loaded'))}catch(e){}},750);}
  if(!done)requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.PerlevelLoader={hide:function(){ready=true},el:el};
if(!manual){if(document.readyState==='complete')ready=true;else window.addEventListener('load',function(){ready=true});}
})();
