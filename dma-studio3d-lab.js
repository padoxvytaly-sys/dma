import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const mount = document.getElementById("viewport");
const statusEl = document.getElementById("status");
const poseLabel = document.getElementById("poseLabel");
const description = document.getElementById("poseDescription");
const scene = new THREE.Scene();
scene.background = new THREE.Color("#101a2b");
const camera = new THREE.PerspectiveCamera(36, 1, .1, 100);
camera.position.set(0, 2.2, 6.4);
const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xdce9ff, 0x26344a, 2.1));
const key = new THREE.DirectionalLight(0xffffff, 3.0);
key.position.set(3.5, 6, 4); key.castShadow = true; scene.add(key);
const fill = new THREE.DirectionalLight(0x9db7ff, 1.0); fill.position.set(-4, 3, -2); scene.add(fill);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14,14), new THREE.MeshStandardMaterial({color:0x18263a,roughness:.92}));
floor.rotation.x = -Math.PI/2; floor.position.y = -.03; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(14,28,0x7185a4,0x34445d); grid.position.y = -.02; scene.add(grid);

const mat = (color, roughness=.72, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const skin = mat("#c98f70"), topMat = mat("#7356b5"), pantsMat = mat("#29364c"), shoeMat = mat("#171d29",.5), jointMat = mat("#e0b095");
const skeletonMat = new THREE.MeshStandardMaterial({color:"#f6d365",emissive:"#6b4c10",transparent:true,opacity:.8});
const rigRoot = new THREE.Group(); scene.add(rigRoot);
const bones = {}, boneMeshes = [], jointMeshes = [];
const v = (x,y,z=0)=>new THREE.Vector3(x,y,z);
function addBone(name,parent,pos){const b=new THREE.Bone();b.name=name;b.position.copy(pos);(parent||rigRoot).add(b);bones[name]=b;return b;}
function sphere(parent,material,pos,scale){const m=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),material);m.position.copy(pos);m.scale.copy(scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function segment(parent,material,end,radiusA,radiusB=radiusA){
 const len=end.length();const m=new THREE.Mesh(new THREE.CylinderGeometry(radiusB,radiusA,len,16,1),material);
 m.position.copy(end).multiplyScalar(.5);m.quaternion.setFromUnitVectors(v(0,1),end.clone().normalize());m.castShadow=true;m.receiveShadow=true;parent.add(m);
 sphere(parent,material,v(0,0,0),v(radiusA,radiusA,radiusA));
 sphere(parent,material,end,v(radiusB,radiusB,radiusB));
 return m;
}
function capsuleBetween(parent,material,a,b,radius){
 const delta=b.clone().sub(a),len=delta.length();
 const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,Math.max(.001,len-radius*2),5,12),material);
 mesh.position.copy(a).add(b).multiplyScalar(.5);
 mesh.quaternion.setFromUnitVectors(v(0,1),delta.normalize());
 mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function makeLimb(parent,name,offset,lowerName,lowerOffset,material,r1,r2){
 const upper=addBone(name,parent,offset);
 capsuleBetween(parent,material,offset.clone().multiplyScalar(.15),offset,r1);
 const lower=addBone(lowerName,upper,lowerOffset);
 capsuleBetween(upper,material,v(0,0,0),lowerOffset,r2);
 return {upper,lower};
}
function buildMannequin(){
 // Root/Hips and torso
 const hips=addBone("Hips",rigRoot,v(0,1.02,0));
 sphere(hips,pantsMat,v(0,0,0),v(.23,.16,.145));
 const spine=addBone("Spine",hips,v(0,.12,0));capsuleBetween(hips,topMat,v(0,.12,0),v(0,.43,0),.145);
 const chest=addBone("Chest",spine,v(0,.31,0));sphere(chest,topMat,v(0,.04,0),v(.205,.14,.135));
 const neck=addBone("Neck",chest,v(0,.15,0));capsuleBetween(chest,skin,v(0,0,0),v(0,.15,0),.055);
 const head=addBone("Head",neck,v(0,.13,0));sphere(head,skin,v(0,.065,0),v(.145,.19,.14));
 // Face marker makes front orientation unambiguous (front = +Z)
 sphere(head,mat("#f0d7c8"),v(0,.06,.12),v(.085,.045,.025));
 // Arms
 for(const side of [-1,1]){
  const label=side<0?"Left":"Right";
  const shoulder=addBone(label+"Shoulder",chest,v(side*.19,.07,0));sphere(shoulder,topMat,v(0,0,0),v(.085,.085,.085));
  const upper=addBone(label+"UpperArm",shoulder,v(side*.06,-.015,0));
  capsuleBetween(shoulder,topMat,v(0,0,0),v(side*.06,-.015,0),.062);
  capsuleBetween(upper,topMat,v(0,0,0),v(side*.27,0,0),.062);
  const fore=addBone(label+"ForeArm",upper,v(side*.27,0,0));
  capsuleBetween(fore,skin,v(0,0,0),v(side*.24,0,0),.047);
  const hand=addBone(label+"Hand",fore,v(side*.24,0,0));
  sphere(hand,skin,v(side*.055,0,0),v(.075,.04,.027));
 }
 // Legs and feet
 for(const side of [-1,1]){
  const label=side<0?"Left":"Right";
  const thigh=addBone(label+"UpLeg",hips,v(side*.12,-.12,0));
  capsuleBetween(thigh,pantsMat,v(0,0,0),v(0,-.43,0),.085);
  const shin=addBone(label+"Leg",thigh,v(0,-.43,0));
  capsuleBetween(shin,pantsMat,v(0,0,0),v(0,-.42,0),.063);
  const foot=addBone(label+"Foot",shin,v(0,-.42,.015));
  const shoe=new THREE.Mesh(new THREE.BoxGeometry(.13,.075,.27),shoeMat);shoe.position.set(0,-.015,.105);shoe.castShadow=true;shoe.receiveShadow=true;foot.add(shoe);
  bones[label+"Toes"]=addBone(label+"Toes",foot,v(0,-.015,.21));
 }
 // Markers at all major joints
 Object.values(bones).forEach(b=>{const marker=new THREE.Mesh(new THREE.SphereGeometry(.027,12,10),skeletonMat);marker.visible=false;b.add(marker);jointMeshes.push(marker);});
}
buildMannequin();
rigRoot.position.set(0,0,0);
const initial = new Map(Object.entries(bones).map(([name,b])=>[name,{position:b.position.clone(),quaternion:b.quaternion.clone()}]));
const rigLine = new THREE.Group();scene.add(rigLine);rigLine.visible=false;
function refreshSkeleton(){
 rigLine.clear();
 Object.values(bones).forEach(b=>{
  if(!b.parent?.isBone)return;
  const a=b.getWorldPosition(new THREE.Vector3()),p=b.parent.getWorldPosition(new THREE.Vector3());
  const geom=new THREE.BufferGeometry().setFromPoints([p,a]);
  const line=new THREE.Line(geom,new THREE.LineBasicMaterial({color:0xffd166}));
  rigLine.add(line);
 });
}
function resetRig(){for(const [name,b] of Object.entries(bones)){const base=initial.get(name);b.position.copy(base.position);b.quaternion.copy(base.quaternion);}rigRoot.position.set(0,0,0);rigRoot.rotation.set(0,0,0);}
function poseNeutral(){
 resetRig();rigRoot.position.y=0;
 bones.LeftUpperArm.rotation.z=.10;bones.RightUpperArm.rotation.z=-.10;
 bones.LeftForeArm.rotation.z=-.04;bones.RightForeArm.rotation.z=.04;
 poseLabel.textContent="Pose neutre · squelette de référence";
 description.textContent="Pose debout de référence. Les articulations sont nommées et hiérarchisées pour préparer le transfert des animations.";
}
function poseFloor(){
 resetRig();
 // Low seated/kneeling test pose: hips lowered, knees folded and arms forward for support.
 rigRoot.position.y=-.43;
 bones.Hips.rotation.x=-.18;
 bones.LeftUpLeg.rotation.x=-1.05;bones.RightUpLeg.rotation.x=-1.05;
 bones.LeftLeg.rotation.x=1.55;bones.RightLeg.rotation.x=1.55;
 bones.LeftFoot.rotation.x=-.35;bones.RightFoot.rotation.x=-.35;
 bones.LeftUpperArm.rotation.z=-.8;bones.RightUpperArm.rotation.z=.8;
 bones.LeftForeArm.rotation.z=-.65;bones.RightForeArm.rotation.z=.65;
 poseLabel.textContent="Test au sol · flexion des jambes";
 description.textContent="Pose basse de contrôle pour vérifier les articulations des hanches, genoux, chevilles et bras. Ce n'est pas encore une animation de glissade ou de roulade.";
}
function poseInverted(){
 resetRig();
 // Controlled inverted orientation for validating full-body orientation and joint hierarchy.
 rigRoot.position.set(0,1.62,0);
 rigRoot.rotation.z=Math.PI;
 bones.LeftUpLeg.rotation.z=-.22;bones.RightUpLeg.rotation.z=.22;
 bones.LeftUpperArm.rotation.z=-.25;bones.RightUpperArm.rotation.z=.25;
 bones.LeftForeArm.rotation.z=.3;bones.RightForeArm.rotation.z=-.3;
 poseLabel.textContent="Test inversé · tête en bas";
 description.textContent="Orientation inversée de contrôle pour vérifier la hiérarchie du squelette. L'équilibre sur les mains et les transitions acrobatiques nécessiteront des animations dédiées.";
}
const poses={neutral:poseNeutral,floor:poseFloor,inverted:poseInverted};
const motionDescription=document.getElementById("motionDescription");
const motionInfo={
 running:{label:"Running Man",description:"Alternance rythmée des genoux et des bras, avec une légère inclinaison du buste. Version procédurale de travail."},
 toprock:{label:"Top Rock",description:"Transfert latéral du poids, ouverture alternée des jambes et coordination des bras. Version procédurale de travail."},
 vstep:{label:"V-Step",description:"Ouverture des pieds en diagonale puis retour au centre, avec mouvement coordonné des bras. Version procédurale de travail."},
 bart:{label:"Bart Simpson",description:"Déplacement latéral, flexion rythmée et coordination des bras. Version procédurale de travail."},
 cabbage:{label:"Cabbage Patch",description:"Cercles de bras alternés avec transfert du buste et du poids. Version procédurale de travail."},
 dancehall:{label:"Dancehall",description:"Travail rythmique du bassin, des genoux et des épaules. Étude de mouvement générique, pas un pas traditionnel précis."},
 classique:{label:"Classique",description:"Coordination des bras et ouverture contrôlée des jambes. Exercice de port de bras simplifié, pas une figure technique validée."}
};
let selectedMotion="running",motionPlaying=false,motionPaused=false,motionStart=0,motionClock=0;
const motionDuration=8,motionSeek=document.getElementById("motionSeek"),motionTime=document.getElementById("motionTime");
function selectMotion(name){
 selectedMotion=name;motionClock=0;motionSeek.value="0";motionTime.textContent="0,0 s";
 motionDescription.textContent=motionInfo[name].description;
 document.querySelectorAll("[data-step]").forEach(b=>b.classList.toggle("active",b.dataset.step===name));
 setPose("neutral");
}
function applyMotion(t){
 resetRig();
 const phase=t*Math.PI*2, s=Math.sin(phase), c=Math.cos(phase);
 if(selectedMotion==="running"){
  bones.LeftUpLeg.rotation.x=.72*Math.max(0,s)-.18*Math.max(0,-s);
  bones.RightUpLeg.rotation.x=.72*Math.max(0,-s)-.18*Math.max(0,s);
  bones.LeftLeg.rotation.x=-.82*Math.max(0,s);
  bones.RightLeg.rotation.x=-.82*Math.max(0,-s);
  bones.LeftUpperArm.rotation.z=-.42*s-.08;
  bones.RightUpperArm.rotation.z=.42*s+.08;
  bones.LeftForeArm.rotation.z=.22*Math.max(0,s);
  bones.RightForeArm.rotation.z=-.22*Math.max(0,s);
  rigRoot.position.y=.035*(1+Math.sin(phase*2));
 }else if(selectedMotion==="toprock"){
  bones.LeftUpLeg.rotation.z=.22*Math.max(0,s);
  bones.RightUpLeg.rotation.z=-.22*Math.max(0,-s);
  bones.LeftUpLeg.rotation.x=.12*s;
  bones.RightUpLeg.rotation.x=-.12*s;
  bones.LeftUpperArm.rotation.z=-.55*s-.12;
  bones.RightUpperArm.rotation.z=.55*s+.12;
  bones.LeftForeArm.rotation.z=-.25*c;
  bones.RightForeArm.rotation.z=.25*c;
  bones.Hips.rotation.y=.18*s;
  rigRoot.position.y=.018*(1+c);
 }else if(selectedMotion==="bart"){
  bones.LeftUpLeg.rotation.z=.22*s;bones.RightUpLeg.rotation.z=-.22*s;
  bones.LeftUpLeg.rotation.x=.16*Math.max(0,s);bones.RightUpLeg.rotation.x=.16*Math.max(0,-s);
  bones.Hips.rotation.y=.22*s;bones.Chest.rotation.y=-.12*s;
  bones.LeftUpperArm.rotation.z=-.72*c-.12;bones.RightUpperArm.rotation.z=.72*c+.12;
  bones.LeftForeArm.rotation.z=.38*s;bones.RightForeArm.rotation.z=-.38*s;
  rigRoot.position.x=.12*s;rigRoot.position.y=.018*(1+c);
 }else if(selectedMotion==="cabbage"){
  bones.LeftUpperArm.rotation.x=.48*s;bones.RightUpperArm.rotation.x=-.48*s;
  bones.LeftUpperArm.rotation.z=-.65*c-.2;bones.RightUpperArm.rotation.z=.65*c+.2;
  bones.LeftForeArm.rotation.x=-.55*s;bones.RightForeArm.rotation.x=.55*s;
  bones.LeftForeArm.rotation.z=-.28*c;bones.RightForeArm.rotation.z=.28*c;
  bones.Chest.rotation.z=.10*s;bones.Hips.rotation.y=.12*s;
  rigRoot.position.y=.012*(1+c);
 }else if(selectedMotion==="dancehall"){
  bones.LeftUpLeg.rotation.x=.18*Math.max(0,s);
  bones.RightUpLeg.rotation.x=.18*Math.max(0,-s);
  bones.LeftLeg.rotation.x=-.24*Math.max(0,s);
  bones.RightLeg.rotation.x=-.24*Math.max(0,-s);
  bones.Hips.rotation.y=.20*s;
  bones.Chest.rotation.y=-.12*s;
  bones.LeftUpperArm.rotation.z=-.42*s-.15;
  bones.RightUpperArm.rotation.z=.42*s+.15;
  bones.LeftForeArm.rotation.z=.28*c;
  bones.RightForeArm.rotation.z=-.28*c;
  rigRoot.position.y=.025*(1+Math.sin(phase*2));
 }else if(selectedMotion==="classique"){
  bones.LeftUpLeg.rotation.z=.12*Math.max(0,s);
  bones.RightUpLeg.rotation.z=-.12*Math.max(0,-s);
  bones.LeftUpperArm.rotation.z=-.34-.14*s;
  bones.RightUpperArm.rotation.z=.34+.14*s;
  bones.LeftUpperArm.rotation.x=.10*c;
  bones.RightUpperArm.rotation.x=-.10*c;
  bones.LeftForeArm.rotation.z=-.20-.08*c;
  bones.RightForeArm.rotation.z=.20+.08*c;
  bones.Neck.rotation.z=.035*s;
  bones.Chest.rotation.z=.035*s;
 }else{
  bones.LeftUpLeg.rotation.z=.30*Math.max(0,s);
  bones.RightUpLeg.rotation.z=-.30*Math.max(0,-s);
  bones.LeftUpLeg.rotation.x=.08*Math.max(0,s);
  bones.RightUpLeg.rotation.x=.08*Math.max(0,-s);
  bones.LeftUpperArm.rotation.z=-.38*s;
  bones.RightUpperArm.rotation.z=.38*s;
  bones.LeftForeArm.rotation.z=-.12*c;
  bones.RightForeArm.rotation.z=.12*c;
  bones.Hips.rotation.y=.10*s;
 }
 if(rigLine.visible)refreshSkeleton();
}
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>selectMotion(b.dataset.step)));
document.getElementById("playMotion").addEventListener("click",()=>{setPose("neutral");if(motionClock>=motionDuration)motionClock=0;motionPlaying=true;motionPaused=false;motionStart=performance.now()/1000-motionClock;});
document.getElementById("pauseMotion").addEventListener("click",()=>{if(motionPlaying){motionPlaying=false;motionPaused=true;}});
motionSeek.addEventListener("input",()=>{motionClock=Number(motionSeek.value);motionPlaying=false;motionPaused=true;applyMotion(motionClock*.72);motionTime.textContent=motionClock.toFixed(1).replace(".",",")+" s";});
document.getElementById("stopMotion").addEventListener("click",()=>{motionPlaying=false;motionPaused=false;motionClock=0;motionSeek.value="0";motionTime.textContent="0,0 s";setPose("neutral");});

let currentPose="neutral";
function setPose(name){motionPlaying=false;motionPaused=false;currentPose=name;poses[name]();document.querySelectorAll("[data-pose]").forEach(b=>b.classList.toggle("active",b.dataset.pose===name));if(rigLine.visible)refreshSkeleton();}
poseNeutral();
function setView(name){
 const views={front:[0,2.1,6.3],side:[6.3,2.1,0],top:[0,7,.01]};
 camera.position.set(...views[name]);camera.lookAt(0,1,0);
 document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
}
document.querySelectorAll("[data-pose]").forEach(b=>b.addEventListener("click",()=>setPose(b.dataset.pose)));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
document.getElementById("resetPose").addEventListener("click",()=>setPose("neutral"));
document.getElementById("toggleSkeleton").addEventListener("click",e=>{rigLine.visible=!rigLine.visible;jointMeshes.forEach(m=>m.visible=rigLine.visible);e.currentTarget.classList.toggle("active",rigLine.visible);if(rigLine.visible)refreshSkeleton();});
const auditNames=["Hips","Spine","Chest","Neck","Head","LeftShoulder","RightShoulder","LeftUpperArm","RightUpperArm","LeftForeArm","RightForeArm","LeftHand","RightHand","LeftUpLeg","RightUpLeg","LeftLeg","RightLeg","LeftFoot","RightFoot","LeftToes","RightToes"];
const audit=document.getElementById("rigAudit");
auditNames.forEach(name=>{const label=document.createElement("span");label.textContent=name;const ok=document.createElement("span");ok.textContent=bones[name]?"PRÉSENT":"ABSENT";audit.append(label,ok);});
statusEl.textContent="Moteur 3D actif · "+Object.keys(bones).length+" articulations nommées · mannequin de test prêt.";
let dragging=false,lastX=0,lastY=0;
renderer.domElement.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener("pointermove",e=>{if(!dragging)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;const offset=camera.position.clone().sub(v(0,1,0));const spherical=new THREE.Spherical().setFromVector3(offset);spherical.theta-=dx*.008;spherical.phi=THREE.MathUtils.clamp(spherical.phi+dy*.008,.12,Math.PI-.12);offset.setFromSpherical(spherical);camera.position.copy(v(0,1,0).add(offset));camera.lookAt(0,1,0);});
renderer.domElement.addEventListener("pointerup",()=>dragging=false);renderer.domElement.addEventListener("pointercancel",()=>dragging=false);
renderer.domElement.addEventListener("wheel",e=>{e.preventDefault();const dir=camera.position.clone().sub(v(0,1,0)).normalize();const dist=THREE.MathUtils.clamp(camera.position.distanceTo(v(0,1,0))+e.deltaY*.004,2.4,11);camera.position.copy(v(0,1,0).add(dir.multiplyScalar(dist)));camera.lookAt(0,1,0);},{passive:false});
function resize(){const w=Math.max(1,mount.clientWidth),h=Math.max(1,mount.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
const observer=new ResizeObserver(resize);observer.observe(mount);resize();
let previousFrame=performance.now();
function loop(now=previousFrame){
 requestAnimationFrame(loop);
 const dt=Math.min(.05,(now-previousFrame)/1000);previousFrame=now;
 if(motionPlaying){motionClock=now/1000-motionStart;if(motionClock>=motionDuration){motionClock=0;motionStart=now/1000;}motionSeek.value=String(motionClock);motionTime.textContent=motionClock.toFixed(1).replace(".",",")+" s";applyMotion(motionClock*.72);}
 renderer.render(scene,camera);
}
loop();
setView("front");
