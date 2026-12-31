// Scène 3D du site : on est au milieu du mur d'écrans de Navgames, et la caméra suit le défilement de la page.
// Sans WebGL 2, la page garde le mur simple (mur-gl.js, anneau.js). Rien n'est dessiné quand rien ne bouge.
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

const $=s=>document.querySelector(s),V=(x,y,z)=>new THREE.Vector3(x,y,z),borne=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),doux=x=>{x=borne(x);return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
const racine=document.documentElement,mur=window.murNavgames,toile=$('#fond3d');
const renderer=new THREE.WebGLRenderer({canvas:toile,antialias:false}),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(30,1,.1,80);
renderer.toneMapping=THREE.NeutralToneMapping;scene.background=new THREE.Color(0);scene.fog=new THREE.Fog(0,14,34);
const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.35;
const soleil=new THREE.DirectionalLight(0xffffff,1.1);soleil.position.set(3,6,5);scene.add(soleil);
const lueur=new THREE.PointLight(0xffffff,12,0,2);lueur.position.set(0,3.4,-1.5);scene.add(lueur);

// ---------- Le mur : douze écrans en cercle, deux fois les six jeux ----------
const N=12,PAS=Math.PI*2/N,R=6.5,L=3.16,H=L*9/16,SOL=-1.16;
const oklch=(l,c,h)=>new THREE.Color().setRGB(...MurGL.couleur(l,c,h),THREE.SRGBColorSpace);
const lum=oklch(.82,.14,JEUX[mur.i].teinte),but=lum.clone(),uLum={value:lum},uRoute={value:null};
const chargeur=new THREE.TextureLoader(),images=JEUX.map(j=>{const t=chargeur.load(j.affiche,reveiller);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t});
const feuille=new THREE.PlaneGeometry(L,H,28,1);{const p=feuille.attributes.position;for(let i=0;i<p.count;i++){const a=p.getX(i)/R;p.setXYZ(i,Math.sin(a)*R,p.getY(i),-Math.cos(a)*R)}feuille.computeBoundingSphere()}
const matiere=(k,miroir)=>new THREE.ShaderMaterial({transparent:true,side:THREE.DoubleSide,uniforms:{t:{value:images[k%JEUX.length]},route:uRoute,lum:uLum,choix:{value:0},clair:{value:.4},melange:{value:0},op:{value:1},miroir:{value:miroir?1:0}},
 vertexShader:'varying vec2 u;varying float d;void main(){u=uv;vec4 v=modelViewMatrix*vec4(position,1.);d=-v.z;gl_Position=projectionMatrix*v;}',
 fragmentShader:`uniform sampler2D t,route;uniform vec3 lum;uniform float choix,clair,melange,op,miroir;varying vec2 u;varying float d;
 void main(){vec2 T=vec2(${L},${H}),q=abs((u-.5)*T)-T*.5+.05;float s=length(max(q,0.))+min(max(q.x,q.y),0.)-.05,aa=max(fwidth(s),1e-4),plein=clamp(.5-s/aa,0.,1.);
 bool dos=miroir>0.?gl_FrontFacing:!gl_FrontFacing;float bord=clamp(.5+(s+.016)/aa,0.,1.);
 vec3 c=dos?lum*.035:mix(texture2D(t,u).rgb,texture2D(route,u).rgb,melange)*clair;
 c=mix(c,lum*(dos?.5:mix(.25,1.5,choix)),bord);
 float a=plein*op*(miroir>0.?.3*pow(clamp(1.-u.y,0.,1.),1.6):1.);if(a<.004)discard;gl_FragColor=vec4(c,a);}`});
const anneau=new THREE.Group(),reflet=new THREE.Group();reflet.scale.y=-1;reflet.position.y=SOL*2;scene.add(anneau,reflet);
const ecrans=[],reflets=[];
for(let k=0;k<N;k++)for(const [g,l,m] of [[anneau,ecrans,0],[reflet,reflets,1]]){const e=new THREE.Mesh(feuille,matiere(k,m));e.rotation.y=-k*PAS;e.userData.k=k;e.renderOrder=m?0:2;g.add(e);l.push(e)}

// Le sol : sombre, éclairé par la couleur du jeu, laisse voir les reflets
const sol=new THREE.Mesh(new THREE.CircleGeometry(40,64),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{lum:uLum},
 vertexShader:'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
 fragmentShader:`uniform vec3 lum;varying vec3 w;void main(){float r=length(w.xz),a=exp(-pow((r-${R.toFixed(1)})/2.2,2.))*.16+exp(-r*r/9.)*.07;gl_FragColor=vec4(lum*a+vec3(.004,.005,.01),.55);}`}));
sol.rotation.x=-Math.PI/2;sol.position.y=SOL;sol.renderOrder=1;scene.add(sol);
// L'air du fond, teinté lui aussi
const ciel=new THREE.Mesh(new THREE.SphereGeometry(38,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{lum:uLum},vertexShader:'varying vec3 w;void main(){w=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 lum;varying vec3 w;void main(){float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);gl_FragColor=vec4(lum*lum*(.11*exp(-pow(w.y*2.6,2.))+.012)+n*.002,1.);}'}));
ciel.renderOrder=-1;scene.add(ciel);

/** Un objet et son reflet dans le sol. */
const double=o=>{const m=new THREE.Group(),c=o.clone();m.scale.y=-1;m.position.y=SOL*2;m.add(c);scene.add(o,m);return f=>{f(o);f(c)}};
const lisse=(c,r=.35,m=.1)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});

// ---------- La manette de l'icône ----------
const manette=(()=>{
 const g=new THREE.Group(),f=new THREE.Shape();
 f.moveTo(0,.62);f.lineTo(.72,.62);f.bezierCurveTo(1.3,.62,1.5,.3,1.66,-.25);f.bezierCurveTo(1.82,-.8,1.62,-1.05,1.36,-1);f.bezierCurveTo(1.05,-.94,.95,-.42,.6,-.42);f.lineTo(-.6,-.42);
 f.bezierCurveTo(-.95,-.42,-1.05,-.94,-1.36,-1);f.bezierCurveTo(-1.62,-1.05,-1.82,-.8,-1.66,-.25);f.bezierCurveTo(-1.5,.3,-1.3,.62,-.72,.62);f.lineTo(0,.62);
 const corps=new THREE.ExtrudeGeometry(f,{depth:.26,bevelEnabled:true,bevelSize:.12,bevelThickness:.14,bevelSegments:8,curveSegments:24});corps.translate(0,.1,-.13);
 const nuit=lisse('#14161f',.4),ajoute=(geo,m,x,y,z=.27)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y+.1,z);g.add(o);return o};
 g.add(new THREE.Mesh(corps,lisse('#ff9a00',.36)));
 ajoute(new RoundedBoxGeometry(.5,.16,.12,3,.04),nuit,-.86,.2);ajoute(new RoundedBoxGeometry(.16,.5,.12,3,.04),nuit,-.86,.2);
 const rond=new THREE.CylinderGeometry(.092,.092,.12,28).rotateX(Math.PI/2);
 [[0,.19],[.19,0],[0,-.19],[-.19,0]].forEach(([x,y])=>ajoute(rond,nuit,.86+x,.2+y));
 const base=new THREE.CylinderGeometry(.24,.27,.1,36).rotateX(Math.PI/2),tete=new THREE.CylinderGeometry(.19,.13,.2,36).rotateX(Math.PI/2);
 for(const x of [-.4,.4]){ajoute(base,nuit,x,-.14,.26);ajoute(tete,lisse('#2a2e3d',.55),x,-.14,.38)}
 return double(g)})();

// ---------- Les mesures : hauteur proportionnelle aux images par seconde, à partir de zéro ----------
const VALEURS=[[65,65,'65'],[114,114,'114'],[70,85,'70–85'],[59,86,'59–86']],TEINTES=['#7f8796','#ffb21e','#c9ced9','#ffb21e'],ECH=2.7/114;
function etiquette(txt,taille=120,encre='#fff',l=512,h=192){const c=Object.assign(document.createElement('canvas'),{width:l,height:h}),g=c.getContext('2d');g.fillStyle=encre;g.textAlign='center';g.textBaseline='middle';
 do g.font=`850 ${taille}px Archivo,"Segoe UI",sans-serif`;while(g.measureText(txt).width>l*.92&&(taille-=4)>20);g.fillText(txt,l/2,h/2+4);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
const barres=(()=>{const g=new THREE.Group();VALEURS.forEach(([a,b,txt],i)=>{
  const x=(i-1.5)*.98,c=new THREE.Color(TEINTES[i]),m=new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.35,roughness:.4});
  const bas=new THREE.Mesh(new THREE.BoxGeometry(.62,a*ECH,.62).translate(0,a*ECH/2,0),m);bas.position.set(x,SOL,0);g.add(bas);
  if(b>a){const h=new THREE.Mesh(new THREE.BoxGeometry(.62,(b-a)*ECH,.62).translate(0,(b-a)*ECH/2,0),new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.3,transparent:true,opacity:.42,roughness:.4}));h.position.set(x,SOL+a*ECH,0);g.add(h)}
  const e=new THREE.Mesh(new THREE.PlaneGeometry(1.06,.4),new THREE.MeshBasicMaterial({map:etiquette(txt),transparent:true,depthWrite:false}));e.position.set(x,SOL+b*ECH+.27,.05);e.renderOrder=4;g.add(e)});
 return double(g)})();

// ---------- Les touches ----------
const TOUCHES=[[0,1,-1],[1,0,-1],[2,-1,.12],[2,0,.12],[2,1,.12],[3,2,-1]].map(([d,x,z])=>({d,x:(x-(d===2?0:.5))*1.12+(d===2?-.0:-.0),z,h:0}));
const clavier=new THREE.Group(),dts=[...document.querySelectorAll('.keys dt')];let visee=-1;
for(const t of TOUCHES){const o=new THREE.Mesh(new RoundedBoxGeometry(1,.5,1,5,.12),lisse('#1b1f2c',.45));const e=new THREE.Mesh(new THREE.PlaneGeometry(.84,.84).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}));e.position.y=.253;e.renderOrder=3;o.add(e);o.position.set(t.x,0,t.z);t.o=o;t.e=e;clavier.add(o)}
clavier.position.y=SOL+.3;clavier.rotation.y=-.2;scene.add(clavier);
function ecrireTouches(){const vu={};for(const t of TOUCHES){const mots=dts[t.d].textContent.trim().split(/\s+/),n=vu[t.d]=(vu[t.d]??-1)+1;t.e.material.map?.dispose();t.e.material.map=etiquette(mots[n]??'',190,'#f4f6fb',512,512);t.e.material.needsUpdate=true}reveiller()}
dts.forEach((d,i)=>{const p=d.parentNode;p.tabIndex=-1;p.onpointerenter=()=>{visee=i;reveiller()};p.onpointerleave=()=>{visee=-1;reveiller()}});

// ---------- La route de nuit, à la résolution choisie ----------
const route=new THREE.CanvasTexture($('#scene'));route.colorSpace=THREE.SRGBColorSpace;route.generateMipmaps=false;route.minFilter=THREE.LinearFilter;route.magFilter=THREE.NearestFilter;uRoute.value=route;
addEventListener('route',()=>{route.dispose();route.needsUpdate=true;reveiller()});

// ---------- Caméra : une pose par partie de la page ----------
const POSES=[ // position, regard, décalage de l'image (part de l'écran), recul sur téléphone
 [V(0,.12,1.7),V(0,-.06,-R),.205,1.5],
 [V(.8,.1,-.7),V(0,0,-R),-.225,1.75],
 [V(0,8.8,16.6),V(0,-1,0),.2,1.25],
 [V(-1.3,.95,8.3),V(0,.02,0),-.21,2.05],
 [V(.3,4.1,7.6),V(0,-.8,-.4),.22,1.85],
 [V(0,.4,8.4),V(0,-.05,0),-.225,1.6]];
const vues=[...document.querySelectorAll('[data-vue]')];
const etat={p:0,x:mur.i,v:0,tour:0,joue:racine.classList.contains('anime'),W:1,H:1,etroit:false,image:0,avant:0,pret:false,sx:0,sy:0,mx:0,my:0};
const position=()=>{let p=0;for(let i=1;i<vues.length;i++)p+=doux((etat.H*.95-vues[i].getBoundingClientRect().top)/(etat.H*.75));return p};
let cible=mur.i;
addEventListener('choix',()=>{const n=JEUX.length;let d=(mur.i-cible)%n;d-=Math.round(d/n)*n;cible+=d;but.copy(oklch(.82,.14,JEUX[mur.i].teinte));reveiller()});

const comp=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4})),halo=new UnrealBloomPass(new THREE.Vector2(4,4),.42,.7,.92);
comp.addPass(new RenderPass(scene,camera));comp.addPass(halo);comp.addPass(new OutputPass());
let ratio=Math.min(devicePixelRatio||1,1.5),lent=0,compte=0;
function taille(){etat.W=innerWidth;etat.H=toile.clientHeight||innerHeight;etat.etroit=etat.W<=900;const r=Math.min(ratio,Math.sqrt(3.2e6/(etat.W*etat.H)));renderer.setPixelRatio(r);renderer.setSize(etat.W,etat.H,false);comp.setPixelRatio(r);comp.setSize(etat.W,etat.H);camera.aspect=etat.W/etat.H;reveiller()}

const pos=V(0,0,0),regard=V(0,0,0),noir=new THREE.Color(0);
function poser(){
 const p=borne(etat.p,0,POSES.length-1),i=Math.min(POSES.length-2,Math.floor(p)),k=doux(p-i),[a,ra,da,ta]=POSES[i],[b,rb,db,tb]=POSES[i+1],pres=n=>borne(1-Math.abs(p-n)*1.6);
 pos.lerpVectors(a,b,k);regard.lerpVectors(ra,rb,k);
 if(etat.etroit)pos.sub(regard).multiplyScalar(mix(ta,tb,k)).add(regard);
 camera.position.copy(pos).add(V(etat.sx*.35,-etat.sy*.2,0));camera.lookAt(regard);
 const sens=racine.dir==='rtl'?-1:1,dx=etat.etroit?0:mix(da,db,k)*sens,dy=etat.etroit?(p<1?mix(-.155,-.24,doux(p)):-.24):(p<.5?-.03:0);camera.setViewOffset(etat.W,etat.H,-dx*etat.W,-dy*etat.H,etat.W,etat.H);
 // De près, l'anneau est réglé sur le jeu choisi ; vu d'en haut, il tourne.
 const angle=etat.x*PAS+etat.tour*doux(pres(2));anneau.rotation.y=angle;reflet.rotation.y=angle;
 const loin=pres(3)+pres(4)+pres(5),r=pres(1);
 for(let n=0;n<N;n++){let d=n-etat.x;d-=Math.round(d/N)*N;const m=Math.abs(d),c=borne(1-m),haut=pres(2);
  for(const e of [ecrans[n],reflets[n]]){const u=e.material.uniforms;u.choix.value=c*(1-haut)*(1-loin);u.clair.value=mix(mix(mix(.34,1,c),.82,haut),.2,borne(loin));u.melange.value=c*doux(r*1.8);u.op.value=1-borne(loin)*doux(.9-Math.cos(n*PAS-angle)*2.2)}} // les écrans entre la caméra et l'objet s'effacent
 const g=(f,q)=>f(o=>{o.visible=q>.01;o.scale.setScalar(Math.max(.001,q))});
 const h=doux(pres(2)),fin=doux(pres(5)),q=Math.max(h,fin);
 manette(o=>{o.visible=q>.01;o.scale.setScalar(Math.max(.001,fin>h?fin*1.05:h*1.25));o.position.y=fin>h?.12:.15;o.rotation.set(fin>h?-.22:-.5,Math.sin(etat.temps*.6)*.5+(fin>h?-.35+etat.sx*.5:0),0)});
 const bq=doux(pres(3));barres(o=>{o.visible=bq>.01;o.scale.set(1,Math.max(.001,bq),1);o.position.y=SOL*(1-bq);o.rotation.y=.18});
 const cq=doux(pres(4));clavier.visible=cq>.01;clavier.scale.setScalar(Math.max(.001,cq));
 for(const t of TOUCHES){t.o.position.y=-t.h*.2;t.o.material.emissive.copy(lum).multiplyScalar(t.h*.55)}
 lueur.color.copy(lum);
}
etat.temps=0;
function tour(t){
 etat.image=0;if(document.hidden||perdu)return;
 const dt=etat.avant?Math.min(.05,(t-etat.avant)/1000):1/60;etat.avant=t;const j=etat.joue;let bouge=false;
 const va=(v,b,k,e=.0004)=>{if(!j||Math.abs(b-v)<e)return b;bouge=true;return v+(b-v)*(1-Math.exp(-dt*k))};
 etat.p=va(etat.p,position(),6);etat.sx=va(etat.sx,etat.mx,4,.002);etat.sy=va(etat.sy,etat.my,4,.002);
 const w=11,x=etat.x-cible,e=Math.exp(-w*dt),q=etat.v+w*x;if(!j||(Math.abs(x)<5e-4&&Math.abs(etat.v)<5e-3)){etat.x=cible;etat.v=0}else{etat.x=cible+(x+q*dt)*e;etat.v=(etat.v-w*q*dt)*e;bouge=true}
 if(!j)lum.copy(but);else if(Math.abs(lum.r-but.r)+Math.abs(lum.g-but.g)+Math.abs(lum.b-but.b)>.004){lum.lerp(but,1-Math.exp(-dt*7));bouge=true}
 for(const o of TOUCHES)o.h=va(o.h,+(o.d===visee),14,.004);
 const p=etat.p,haut=borne(1-Math.abs(p-2)*1.6);
 if(j&&(haut>0||p>4.4)){etat.temps+=dt;bouge=true}
 if(haut>0){if(j){etat.tour+=dt*.12;if(etat.tour>Math.PI/2)etat.tour-=Math.PI}}else etat.tour=0; // les six jeux se répètent tous les demi-tours
 poser();comp.render(dt);
 if(!etat.pret){etat.pret=true;document.body.classList.add('en3d');window.pret3d=true;dispatchEvent(new Event('en3d'));reveiller()}
 if(bouge&&dt<.05){lent+=dt;if(++compte===50){if(lent/compte>.024){if(ratio>.7){ratio=Math.max(.65,Math.min(ratio,renderer.getPixelRatio())*.75);taille()}else halo.enabled=false}lent=compte=0}}
 if(bouge)etat.image=requestAnimationFrame(tour);else etat.avant=0;
}
let perdu=false;
function reveiller(){if(typeof etat!=='undefined'&&!etat.image)etat.image=requestAnimationFrame(tour)}

// ---------- Souris, clics, réglages ----------
const rayon=new THREE.Raycaster(),point=new THREE.Vector2(),vide=e=>!e.target.closest?.('a,button,select,p,h1,h2,h3,li,dl,table,code,.pre');
const vise=e=>{if(etat.p>1.5)return -1;point.set(e.clientX/etat.W*2-1,1-e.clientY/etat.H*2);rayon.setFromCamera(point,camera);const o=rayon.intersectObjects(ecrans)[0];return o?o.object.userData.k:-1};
addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;etat.mx=e.clientX/etat.W*2-1;etat.my=e.clientY/etat.H*2-1;document.body.style.cursor=vide(e)&&vise(e)>=0?'pointer':'';if(etat.joue)reveiller()},{passive:true});
addEventListener('click',e=>{if(!document.body.classList.contains('en3d')||!vide(e))return;const k=vise(e);if(k<0||etat.p>.6)return;const d=((k-mur.i)%JEUX.length+JEUX.length)%JEUX.length;if(d)mur.pas(d>JEUX.length/2?d-JEUX.length:d);else mur.lancer(mur.jeux[mur.i])});
addEventListener('scroll',reveiller,{passive:true});addEventListener('resize',taille);document.addEventListener('visibilitychange',reveiller);
addEventListener('langue',()=>{ecrireTouches();reveiller()});
const b=$('#anime');b.hidden=false;b.setAttribute('aria-pressed',etat.joue);
b.onclick=()=>{etat.joue=racine.classList.toggle('anime');b.setAttribute('aria-pressed',etat.joue);try{localStorage.setItem('animations',etat.joue?'oui':'non')}catch(e){}reveiller()};
toile.addEventListener('webglcontextlost',e=>{e.preventDefault();perdu=true;document.body.classList.remove('en3d');dispatchEvent(new Event('en3d'))});
toile.addEventListener('webglcontextrestored',()=>{perdu=false;etat.pret=false;reveiller()});
await Promise.all([document.fonts.load('850 80px Archivo'),document.fonts.ready]).catch(()=>{});
ecrireTouches();taille();for(let p=0;p<POSES.length;p++){etat.p=p;poser();comp.render(0)} // tout est préparé d'avance : pas d'à-coup au premier défilement
etat.p=position();reveiller();
