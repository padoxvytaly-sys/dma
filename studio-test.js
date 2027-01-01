import { auth, db } from "./firebase-config.js";
import { CLOUD_API_URL } from "./cloud-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { collection, addDoc, getDocs, doc, getDoc, updateDoc, deleteDoc, serverTimestamp, query, where } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
let THREE=null,GLTFLoaderClass=null,SkeletonUtils=null;

const $=id=>document.getElementById(id);
const state={user:null,profile:null,editable:false,view:"2d",projectId:null,title:"",published:false,dancers:[],frames:[],steps:[],previewing:false,previewStartedAt:0,previewStartTime:0,recording:false,recordStart:0,recordTimer:null,scene:null,camera:null,renderer:null,avatarGroups:[],avatarParts:[],animation:null,videoUrl:null,musicUrl:null,videoCloudPath:null,characterTemplate:null,characterAnimations:[],characterModelUrl:null,mixers:[],avatarAnimationControllers:[],init3DPromise:null,renderLoop:null,webglLost:false,last3DWidth:0,last3DHeight:0,selectedDanceIndex:0,makeupPreset:"",makeupColor:"#c85a78",makeupOriginalMaterials:new WeakMap()};
const escapeHTML=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const timeLabel=s=>{s=Math.max(0,Number(s)||0);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0");};
const status=(msg,bad=false)=>{const el=$("studioStatus");if(el){el.textContent=msg;el.style.color=bad?"#fca5a5":"";}};
function setEditable(v){state.editable=!!v;["studioCoachTools","studioSave","studioPublish","studioNew"].forEach(id=>$(id)?.classList.toggle("hidden",!state.editable));const role=$("studioRole");if(role)role.textContent=state.editable?"Création admin / coach":"Consultation danseur";document.querySelectorAll("#studioTitle,#studioMusic,#studioDancerCount,#studioApplyDancerCount,#studioManualDancerName,#studioManualDancerColor,#studioAddManualDancer,#studioAddKeyframe,#studioRecord,#studioStopRecord,#studioPreviewRender").forEach(el=>{if(el)el.disabled=!state.editable;});renderStepLibrary();}
function projectData(){return {title:state.title||"Chorégraphie sans titre",ownerId:state.user.uid,description:"",dancers:state.dancers,frames:state.frames,steps:state.steps,published:state.published,videoCloudPath:state.videoCloudPath||null,updatedAt:serverTimestamp()};}
function drawDancers(){const stage=$("studioStage2D");stage.querySelectorAll(".studio-avatar").forEach(n=>n.remove());$("studioDancers").innerHTML="";state.dancers.forEach((d,i)=>{const el=document.createElement("div");el.className="studio-avatar";el.textContent=d.name.slice(0,2).toUpperCase();el.title=d.name;el.style.background=d.color;el.style.left=(d.x*100)+"%";el.style.top=(d.y*100)+"%";el.style.transform="translate(-50%,-50%)";el.dataset.id=d.id;el.addEventListener("pointerdown",startDrag);stage.appendChild(el);const row=document.createElement("div");row.className="studio-dancer-item";row.innerHTML='<span class="studio-dot" style="background:'+escapeHTML(d.color)+'"></span><span>'+escapeHTML(d.name)+'</span>';if(state.editable){const del=document.createElement("button");del.type="button";del.textContent="×";del.className="secondary-button";del.style.marginLeft="auto";del.addEventListener("click",()=>{state.dancers=state.dancers.filter(x=>x.id!==d.id);drawDancers();render3D();});row.appendChild(del);} $("studioDancers").appendChild(row);});renderClothingTarget();
render3D();}
let drag=null;
function startDrag(e){if(!state.editable||state.view!=="2d")return;e.preventDefault();const node=e.currentTarget,d=state.dancers.find(x=>x.id===node.dataset.id);if(!d)return;drag={node,d};node.setPointerCapture(e.pointerId);node.addEventListener("pointermove",moveDrag);node.addEventListener("pointerup",endDrag,{once:true});}
function moveDrag(e){if(!drag)return;const rect=$("studioStage2D").getBoundingClientRect();drag.d.x=Math.max(.04,Math.min(.96,(e.clientX-rect.left)/rect.width));drag.d.y=Math.max(.08,Math.min(.92,(e.clientY-rect.top)/rect.height));drag.node.style.left=(drag.d.x*100)+"%";drag.node.style.top=(drag.d.y*100)+"%";render3D();}
function endDrag(e){if(drag){drag.node.removeEventListener("pointermove",moveDrag);drag=null;}}
function makeFrame(){return {time:Number($("studioAudio").currentTime)||0,positions:state.dancers.map(d=>({id:d.id,x:d.x,y:d.y}))};}
async function saveFrame(){if(!state.editable)return;const frame=makeFrame();const at=state.frames.findIndex(f=>Math.abs(f.time-frame.time)<.15);if(at>=0)state.frames[at]=frame;else state.frames.push(frame);state.frames.sort((a,b)=>a.time-b.time);renderFrames();status("Position ajoutée à "+timeLabel(frame.time)+" ; sauvegarde de la chorégraphie…");await saveProject(false);}
function renderFrames(){$("studioKeyframes").innerHTML="";state.frames.forEach((f,i)=>{const b=document.createElement("button");b.className="studio-keyframe";b.type="button";b.textContent="Position "+(i+1)+" · "+timeLabel(f.time);b.addEventListener("click",()=>{applyFrame(f);$("studioAudio").currentTime=f.time;});$("studioKeyframes").appendChild(b);});}
function applyFrame(frame){frame.positions.forEach(p=>{const d=state.dancers.find(x=>x.id===p.id);if(d){d.x=p.x;d.y=p.y;}});drawDancers();}
function updateAt(t){if(!state.frames.length)return;let before=state.frames[0],after=state.frames[state.frames.length-1];for(let i=0;i<state.frames.length;i++){if(state.frames[i].time<=t)before=state.frames[i];if(state.frames[i].time>=t){after=state.frames[i];break;}}const span=after.time-before.time,ratio=span>0?Math.max(0,Math.min(1,(t-before.time)/span)):0;state.dancers.forEach(d=>{const a=before.positions.find(p=>p.id===d.id),b=after.positions.find(p=>p.id===d.id);if(a&&b){d.x=a.x+(b.x-a.x)*ratio;d.y=a.y+(b.y-a.y)*ratio;}});document.querySelectorAll(".studio-avatar").forEach(el=>{const d=state.dancers.find(x=>x.id===el.dataset.id);if(d){el.style.left=(d.x*100)+"%";el.style.top=(d.y*100)+"%";}});sync3DPositions();}
function sync3DPositions(){state.avatarGroups.forEach((g,i)=>{const d=state.dancers[i];if(d)g.position.set((d.x-.5)*8,0,(d.y-.5)*5);});}
async function init3D(){
 if(state.renderer)return true;
 if(state.init3DPromise)return state.init3DPromise;
 state.init3DPromise=(async()=>{
  const mount=$("studioThreeMount");
  try{
   if(!THREE){
    THREE=await import("three");
    const loaderModule=await import("three/addons/loaders/GLTFLoader.js");
    const skeletonModule=await import("three/addons/utils/SkeletonUtils.js");
    GLTFLoaderClass=loaderModule.GLTFLoader;
    SkeletonUtils=skeletonModule;
    if(!THREE.WebGLRenderer||!GLTFLoaderClass)throw new Error("Les modules Three.js ou GLTFLoader sont incomplets.");
   }
   if(!mount)throw new Error("La zone d’affichage 3D est introuvable.");
   state.scene=new THREE.Scene();
   state.scene.background=new THREE.Color("#17243a");
   state.camera=new THREE.PerspectiveCamera(36,1,.1,100);
   state.camera.position.set(0,3.7,5.6);
   state.camera.lookAt(0,0.95,0);
   // Crée un contexte WebGL2 léger, puis le transmet à Three.js.
   // Le test et le rendu partagent le même canvas/contexte : pas de contexte de test perdu.
   const canvas=document.createElement("canvas");
   let gl=null;
   try{
    gl=canvas.getContext("webgl2",{alpha:false,antialias:false,depth:true,stencil:false,powerPreference:"low-power",failIfMajorPerformanceCaveat:false,preserveDrawingBuffer:false});
   }catch(contextError){console.warn("WebGL2 indisponible :",contextError);}
   if(!gl)throw new Error("Ce navigateur ou cet appareil ne fournit pas de contexte WebGL 2. Essaie un navigateur à jour avec l’accélération graphique activée.");
   state.renderer=new THREE.WebGLRenderer({canvas,context:gl,antialias:false,alpha:false,powerPreference:"low-power"});
   state.renderer.setPixelRatio(1);
   state.renderer.outputColorSpace=THREE.SRGBColorSpace;
   state.renderer.toneMapping=THREE.ACESFilmicToneMapping;
   state.renderer.toneMappingExposure=1.05;
   state.renderer.info.autoReset=true;
   canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();state.webglLost=true;if(state.animation)cancelAnimationFrame(state.animation);state.animation=null;status("Le navigateur a momentanément perdu le contexte graphique 3D. Attente de sa restauration…",true);});
   canvas.addEventListener("webglcontextrestored",()=>{state.webglLost=false;state.last3DWidth=0;state.last3DHeight=0;status("Contexte graphique rétabli. Reprise de la vue 3D.");if(state.view==="3d")state.renderLoop?.();});
   mount.replaceChildren(state.renderer.domElement);
   state.scene.add(new THREE.HemisphereLight(0xffffff,0x405070,2));
   const light=new THREE.DirectionalLight(0xffffff,2);
   light.position.set(4,8,5);
   state.scene.add(light);
   const floor=new THREE.Mesh(new THREE.PlaneGeometry(10,7),new THREE.MeshStandardMaterial({color:0x263954,roughness:.9}));
   floor.rotation.x=-Math.PI/2;
   floor.position.y=-.04;
   state.scene.add(floor);
   const grid=new THREE.GridHelper(10,20,0x91a6c4,0x526783);
   grid.position.y=-.02;
   state.scene.add(grid);
   const loop=()=>{
    if(!state.renderer||!state.scene||!state.camera||state.webglLost||state.view!=="3d"){state.animation=null;return;}
    state.animation=requestAnimationFrame(loop);
    const w=Math.min(720,Math.max(1,Math.floor(mount.clientWidth||640))),h=Math.min(480,Math.max(1,Math.floor(mount.clientHeight||400)));
    // Ne redimensionne le canvas que si sa taille change : setSize à chaque frame
    // provoquait des réallocations répétées et des blocages sur certains téléphones.
    if(state.last3DWidth!==w||state.last3DHeight!==h){
     state.last3DWidth=w;state.last3DHeight=h;
     state.camera.aspect=w/h;
     state.camera.updateProjectionMatrix();
     state.renderer.setSize(w,h,false);
    }
    const playbackTime=studioPlaybackTime();
    updateAt(playbackTime);
    update3DPose(playbackTime);
    state.renderer.render(state.scene,state.camera);
   };
   state.renderLoop=loop;
   loop();
   render3D();
   status("Moteur 3D démarré. Chargement du personnage humain riggé…");
   loadBuiltInCharacter($("studioBuiltInCharacter")?.value||"woman-average");
   return true;
  }catch(e){
   console.error("Démarrage du moteur 3D impossible",e);
   if(state.animation)cancelAnimationFrame(state.animation);
   state.animation=null;
   if(state.renderer){state.renderer.dispose();state.renderer=null;}
   if(mount)mount.replaceChildren();
   state.scene=null;state.camera=null;state.avatarGroups=[];state.avatarParts=[];state.mixers=[];state.last3DWidth=0;state.last3DHeight=0;
   state.init3DPromise=null;
   status("La 3D ne démarre pas : "+(e?.message||String(e))+". Vérifie la compatibilité WebGL du navigateur. La vue 2D reste disponible.",true);
   return false;
  }
 })();
 return state.init3DPromise;
}
function makeMat(color,roughness=.72,metalness=0){return new THREE.MeshStandardMaterial({color,roughness,metalness});}
function addEllipsoid(parent,material,pos,scale,segments=24){const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,segments,Math.max(14,Math.floor(segments*.72))),material);mesh.position.set(...pos);mesh.scale.set(...scale);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function addBone(parent,name,x=0,y=0,z=0,bones=[]){const b=new THREE.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);bones.push(b);return b;}
function addSegment(parent,material,length,radiusTop,radiusBottom,offset=0){
 const group=new THREE.Group();group.position.y=offset;parent.add(group);
 const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,length,32,3),material);
 mesh.position.y=-length/2;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
 const topCap=new THREE.Mesh(new THREE.SphereGeometry(radiusTop,20,14),material);
 topCap.position.set(0,-.008,0);topCap.scale.y=.82;topCap.castShadow=true;topCap.receiveShadow=true;group.add(topCap);
 const bottomCap=new THREE.Mesh(new THREE.SphereGeometry(radiusBottom,20,14),material);
 bottomCap.position.set(0,-length+.008,0);bottomCap.scale.y=.82;bottomCap.castShadow=true;bottomCap.receiveShadow=true;group.add(bottomCap);
 return group;
}
function addTorsoShape(parent,material){const profile=[[.115,0],[.15,.045],[.18,.13],[.195,.24],[.235,.34],[.205,.405],[.12,.435],[0,.435]].map(p=>new THREE.Vector2(p[0],p[1]));const mesh=new THREE.Mesh(new THREE.LatheGeometry(profile,32),material);mesh.position.set(0,.015,0);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function addJoint(parent,material,r){return addEllipsoid(parent,material,[0,0,0],[r*1.08,r*.94,r*1.04],24);}
function createSkinnedTube(root,skeleton,boneA,boneB,material,radiusStart,radiusEnd){
 root.updateMatrixWorld(true);
 const start=boneA.getWorldPosition(new THREE.Vector3()),end=boneB.getWorldPosition(new THREE.Vector3());
 root.worldToLocal(start);root.worldToLocal(end);
 const axis=end.clone().sub(start),length=axis.length();if(length<.001)return null;axis.normalize();
 const helper=Math.abs(axis.y)>.92?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);
 const u=new THREE.Vector3().crossVectors(axis,helper).normalize(),v=new THREE.Vector3().crossVectors(axis,u).normalize();
 const radial=20,rings=16,positions=[],normals=[],uvs=[],skinIndices=[],skinWeights=[],indices=[];
 const ia=skeleton.bones.indexOf(boneA),ib=skeleton.bones.indexOf(boneB);
 for(let j=0;j<=rings;j++){
  const t=j/rings, eased=t*t*(3-2*t),radius=radiusStart+(radiusEnd-radiusStart)*t;
  const center=start.clone().addScaledVector(axis,length*t);
  const blend=Math.max(0,Math.min(1,(t-.48)/.48));const weightB=blend*blend*(3-2*blend);
  for(let k=0;k<=radial;k++){
   const a=k/radial*Math.PI*2,offset=u.clone().multiplyScalar(Math.cos(a)*radius).addScaledVector(v,Math.sin(a)*radius*.88);
   const p=center.clone().add(offset);positions.push(p.x,p.y,p.z);uvs.push(k/radial,t);
   skinIndices.push(ia,ib,0,0);skinWeights.push(1-weightB,weightB,0,0);
  }
 }
 for(let j=0;j<rings;j++)for(let k=0;k<radial;k++){
  const a=j*(radial+1)+k,b=a+radial+1;indices.push(a,a+1,b,b,a+1,b+1);
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
 geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
 geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const mesh=new THREE.SkinnedMesh(geometry,material);mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
 root.add(mesh);root.updateMatrixWorld(true);mesh.bind(skeleton);return mesh;
}
function createDmaDancer(d){
 const root=new THREE.Group(),index=Math.max(0,state.dancers.indexOf(d));
 const skinPalette=[0xf1c8a8,0xd9a17c,0x9b6248,0x704532,0xe7b99b,0xf0d2b7];
 const skin=makeMat(skinPalette[index%skinPalette.length]),shirt=makeMat(d.color||"#7654b8"),shirtShade=makeMat(0x28243a),trousers=makeMat(index%2?0x252b3b:0x34313c),shoe=makeMat(0x11131b,.5),sole=makeMat(0xe9e9ee),hair=makeMat([0x211711,0x39251c,0x6a4328,0x171820,0x9a6a36][index%5]),hairLight=makeMat([0x35251d,0x563925,0x805638,0x292735,0xb18450][index%5]),white=makeMat(0xfaf8f2),iris=makeMat(0x49352c),pupil=makeMat(0x101018),lip=makeMat(0x98545d);
 const bones=[],skinnedLimbs=[];
 const pelvis=addBone(root,"Hips",0,1.02,0,bones);
 addEllipsoid(pelvis,trousers,[0,-.015,0],[.235,.17,.145],28);
 const spine=addBone(pelvis,"Spine",0,.06,0,bones);
 addTorsoShape(spine,shirt);
 addEllipsoid(spine,shirtShade,[0,-.045,-.005],[.205,.09,.145],24);
 const chest=addBone(spine,"Chest",0,.34,0,bones);
 addEllipsoid(chest,shirt,[0,.025,0],[.205,.115,.14],26);
 addEllipsoid(chest,shirt,[-.205,-.015,0],[.075,.095,.09],20);
 addEllipsoid(chest,shirt,[.205,-.015,0],[.075,.095,.09],20);
 const neck=addBone(chest,"Neck",0,.13,0,bones);
 addSegment(neck,skin,.17,.067,.078);
 const head=addBone(neck,"Head",0,.16,0,bones);
 addEllipsoid(head,skin,[0,.055,0],[.157,.208,.148],36);
 // oreilles, yeux, pupilles, sourcils, nez et bouche
 for(const side of [-1,1]){
  addEllipsoid(head,skin,[side*.151,.045,-.005],[.032,.055,.035],16);
  addEllipsoid(head,white,[side*.059,.085,.126],[.043,.027,.018],20);
  addEllipsoid(head,iris,[side*.059,.085,.143],[.018,.019,.009],16);
  addEllipsoid(head,pupil,[side*.059,.085,.151],[.008,.011,.005],12);
  addEllipsoid(head,hair,[side*.059,.127,.122],[.047,.012,.014],16);
  addEllipsoid(head,skin,[side*.027,-.005,.139],[.018,.026,.018],14);
 }
 addEllipsoid(head,skin,[0,.025,.15],[.022,.042,.027],16);
 addEllipsoid(head,skin,[-.052,-.015,.105],[.045,.055,.025],18);
 addEllipsoid(head,skin,[.052,-.015,.105],[.045,.055,.025],18);
 addEllipsoid(head,lip,[0,-.052,.137],[.043,.012,.012],16);
 addEllipsoid(head,lip,[0,-.063,.132],[.032,.008,.01],14);
 addEllipsoid(head,skin,[-.012,.045,.174],[.009,.008,.008],12);
 addEllipsoid(head,skin,[.012,.045,.174],[.009,.008,.008],12);
 // crâne, mèches frontales et mèches latérales modelées
 addEllipsoid(head,hair,[0,.205,-.005],[.162,.098,.152],32);
 addEllipsoid(head,hair,[-.105,.145,.035],[.055,.115,.115],20);
 addEllipsoid(head,hair,[.105,.145,.035],[.055,.115,.115],20);
 addEllipsoid(head,hairLight,[-.065,.205,.105],[.045,.055,.035],16);
 addEllipsoid(head,hairLight,[.025,.23,.105],[.05,.05,.035],16);
 addEllipsoid(head,hair,[-.09,.19,.105],[.028,.085,.035],16);
 addEllipsoid(head,hair,[.085,.18,.105],[.03,.08,.035],16);
 addEllipsoid(head,hairLight,[0,.255,.085],[.035,.035,.025],14);
 // nuque et cheveux arrière
 addEllipsoid(head,hair,[0,.075,-.115],[.14,.17,.065],22);
 const leftLeg=addBone(pelvis,"LeftUpperLeg",-.115,-.09,0,bones),rightLeg=addBone(pelvis,"RightUpperLeg",.115,-.09,0,bones);
 const legs=[leftLeg,rightLeg];
 legs.forEach((leg,i)=>{
  const knee=addBone(leg,i?"RightLowerLeg":"LeftLowerLeg",0,-.39,0,bones);leg.userData.knee=knee;
  skinnedLimbs.push({a:leg,b:knee,material:trousers,r0:.105,r1:.068});
  const ankle=addBone(knee,i?"RightFoot":"LeftFoot",0,-.38,.015,bones);leg.userData.ankle=ankle;
  skinnedLimbs.push({a:knee,b:ankle,material:trousers,r0:.068,r1:.052});
  addEllipsoid(ankle,shoe,[0,-.015,.075],[.088,.058,.15],24);
  addEllipsoid(ankle,sole,[0,-.055,.078],[.085,.016,.145],18);
 });
 const arms=[];
 for(const side of [-1,1]){
  const arm=addBone(chest,side<0?"LeftUpperArm":"RightUpperArm",side*.27,.065,0,bones);arms.push(arm);
  addEllipsoid(arm,shirt,[0,-.025,0],[.09,.095,.092],24);
  const elbow=addBone(arm,side<0?"LeftForeArm":"RightForeArm",0,-.255,0,bones);arm.userData.elbow=elbow;
  skinnedLimbs.push({a:arm,b:elbow,material:shirt,r0:.075,r1:.054});
  const hand=addBone(elbow,side<0?"LeftHand":"RightHand",0,-.25,.005,bones);arm.userData.hand=hand;
  skinnedLimbs.push({a:elbow,b:hand,material:skin,r0:.054,r1:.039});
  addEllipsoid(hand,skin,[0,-.025,.005],[.052,.065,.034],18);
  for(let f=0;f<4;f++)addEllipsoid(hand,skin,[(f-1.5)*.022,-.085,.012],[.012,.045,.013],12);
  addEllipsoid(hand,skin,[side*.055,-.025,.015],[.018,.045,.018],12);
 }
 addEllipsoid(chest,shirtShade,[0,.105,.135],[.12,.035,.025],18);
 // petit détail de coiffure attaché au crâne : queue de cheval derrière
 const pony=addBone(head,"Ponytail",0,.02,-.14,bones);
 addEllipsoid(pony,hair,[0,-.12,-.025],[.065,.16,.065],18);
 addEllipsoid(pony,hairLight,[0,-.25,-.025],[.045,.09,.045],16);
 root.updateMatrixWorld(true);
 const boneInverses=bones.map(bone=>bone.matrixWorld.clone().invert());
 const skeleton=new THREE.Skeleton(bones,boneInverses);skeleton.update();
 skinnedLimbs.forEach(limb=>createSkinnedTube(root,skeleton,limb.a,limb.b,limb.material,limb.r0,limb.r1));
 const rig={root,pelvis,spine,chest,neck,head,legs,arms,skeleton,bones};
 const clothingMeshes=[]; // Le mannequin de secours ne reçoit pas de primitives présentées comme du textile réaliste.
 return {root,rig,clothingPartCount:clothingMeshes.length,clothingMeshes};
}
function studioPlaybackTime(){const audio=$("studioAudio");if(audio?.src&&!audio.paused)return Number(audio.currentTime)||0;if(state.previewing)return state.previewStartTime+(performance.now()-state.previewStartedAt)/1000;return Number(audio?.currentTime)||0;}
async function toggleStudioPreview(){const button=$("studioPreviewRender"),audio=$("studioAudio");if(state.previewing){state.previewing=false;audio?.pause();if(button)button.textContent="▶ Tester la chorégraphie en 3D";status("Aperçu arrêté.");return;}if(!state.steps.length&&!state.frames.length){status("Ajoute au moins un pas ou enregistre un placement avant de lancer le test.",true);return;}const firstTime=state.steps.length?Math.min(...state.steps.map(step=>Number(step.startTime)||0)):(state.frames.length?Number(state.frames[0].time)||0:0);state.previewing=true;state.previewStartTime=firstTime;state.previewStartedAt=performance.now();if(button)button.textContent="■ Arrêter le test";setView("3d");const ready=await init3D();if(!ready){state.previewing=false;if(button)button.textContent="▶ Tester la chorégraphie en 3D";return;}if(audio?.src){audio.currentTime=firstTime;try{await audio.play();}catch(e){status("Le test 3D est lancé, mais le navigateur a bloqué le son. Appuie sur Lecture dans le lecteur audio.",true);}}status("Test 3D en cours : mouvements et placements suivent la lecture.");}

const CLOTHING_ITEMS={
 tee:{label:"T-shirt",slot:"top",kind:"tee"},hoodie:{label:"Sweat à capuche",slot:"top",kind:"hoodie"},tank:{label:"Débardeur",slot:"top",kind:"tank"},crop:{label:"Crop top",slot:"top",kind:"crop"},jacket:{label:"Veste de scène",slot:"top",kind:"jacket"},
 pants:{label:"Pantalon droit",slot:"bottom",kind:"pants"},joggers:{label:"Jogging",slot:"bottom",kind:"joggers"},leggings:{label:"Legging",slot:"bottom",kind:"leggings"},shorts:{label:"Short",slot:"bottom",kind:"shorts"},skirt:{label:"Jupe fluide",slot:"bottom",kind:"skirt"},sneakers:{label:"Baskets",slot:"shoes",kind:"sneakers"}
};
const DANCE_OUTFITS={
 hiphop:{label:"Hip-hop",top:"hoodie",bottom:"joggers",shoes:"sneakers",color:"#242b3d",topColor:"#252b3b",bottomColor:"#171d2b",accentColor:"#f0a52b"},
 street:{label:"Street dance",top:"jacket",bottom:"shorts",shoes:"sneakers",color:"#27243c",topColor:"#29243d",bottomColor:"#161b29",accentColor:"#9b65ed"},
 kpop:{label:"K-pop",top:"crop",bottom:"joggers",shoes:"sneakers",color:"#b63d85",topColor:"#c34d91",bottomColor:"#272c42",accentColor:"#e9d8f3"},
 contemporary:{label:"Contemporain",top:"tank",bottom:"leggings",shoes:"",color:"#526c83",topColor:"#d9e3eb",bottomColor:"#34485d",accentColor:"#d9e3eb"},
 lyrical:{label:"Lyrical",top:"tank",bottom:"skirt",shoes:"",color:"#8c668d",topColor:"#eadce8",bottomColor:"#9b789d",accentColor:"#e8c9dd"},
 jazz:{label:"Jazz",top:"crop",bottom:"shorts",shoes:"sneakers",color:"#9a315d",topColor:"#9a315d",bottomColor:"#26283c",accentColor:"#e9c35a"},
 ballet:{label:"Classique",top:"tank",bottom:"skirt",shoes:"",color:"#d68cae",topColor:"#e9c5d6",bottomColor:"#d68cae",accentColor:"#f4dce8"},
 afro:{label:"Afro",top:"tee",bottom:"pants",shoes:"sneakers",color:"#bd642d",topColor:"#e0a14b",bottomColor:"#3c2a25",accentColor:"#f0c64d"}
};
function renderClothingTarget(){
 const select=$("studioClothingTarget");if(!select)return;
 const previous=select.value;
 select.innerHTML="";
 state.dancers.forEach((d,i)=>{const option=document.createElement("option");option.value=d.id;option.textContent=d.name||("Danseur "+(i+1));select.appendChild(option);});
 if(state.dancers.some(d=>d.id===previous))select.value=previous;
 else if(state.dancers.length)select.value=state.dancers[0].id;
 const empty=!state.dancers.length;select.disabled=empty;
 const note=$("studioClothingStatus");if(note&&empty)note.textContent="Ajoute d'abord un personnage dans la rubrique Personnages.";
}
function findClothingBones(model){
 const bones=[];model.traverse(n=>{if(n.isBone)bones.push(n);});
 const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const find=keys=>bones.find(b=>keys.some(k=>norm(b.name).includes(k)))||null;
 return {
  hips:find(["hips","pelvis"]),
  spine:find(["spine1","spine","abdomen"]),
  chest:find(["upperchest","chest","spine2","spine03"]),
  neck:find(["neck"]),
  leftUpperArm:find(["leftupperarm","leftarm","upperarml","lupperarm","arml"]),
  leftForearm:find(["leftforearm","leftlowerarm","forearml","lowerarml","lforearm"]),
  leftHand:find(["lefthand","handl","lhand"]),
  rightUpperArm:find(["rightupperarm","rightarm","upperarmr","rupperarm","armr"]),
  rightForearm:find(["rightforearm","rightlowerarm","forearmr","lowerarmr","rforearm"]),
  rightHand:find(["righthand","handr","rhand"]),
  leftThigh:find(["leftupleg","leftthigh","thighl","upperlegl","lupleg"]),
  leftShin:find(["leftleg","leftcalf","shinl","lowerlegl","lcalf"]),
  leftFoot:find(["leftfoot","footl","lfoot"]),
  rightThigh:find(["rightupleg","rightthigh","thighr","upperlegr","rupleg"]),
  rightShin:find(["rightleg","rightcalf","shinr","lowerlegr","rcalf"]),
  rightFoot:find(["rightfoot","footr","rfoot"])
 };
}
function makeAttachedClothing(model,outfit){
 const parts=[];if(!model||!outfit)return parts;
 const bones=findClothingBones(model);
 const topColor=outfit.topColor||outfit.color||"#30384f";
 const bottomColor=outfit.bottomColor||outfit.color||"#30384f";
 const add=(parent,geometry,color,name,pos=[0,0,0],scale=null)=>{
  if(!parent)return null;
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,roughness:.82,side:THREE.DoubleSide}));
  mesh.name="DMA_Clothing_"+name;mesh.position.set(...pos);
  if(scale)mesh.scale.set(...scale);
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.dmaCloth=true;
  parent.add(mesh);parts.push(mesh);return mesh;
 };
 const torso=bones.chest||bones.spine||bones.hips;
 if(["tee","hoodie","tank","crop","jacket"].includes(outfit.top)&&torso){
  const crop=outfit.top==="crop";
  add(torso,new THREE.SphereGeometry(1,28,20),topColor,"top",[0,crop?-.015:.035,0],crop?[.225,.17,.155]:[.235,.255,.16]);
  if(!["tank","crop"].includes(outfit.top)){
   [bones.leftUpperArm,bones.rightUpperArm].forEach((b,i)=>add(b,new THREE.CylinderGeometry(.082,.07,.29,20),outfit.top==="hoodie"||outfit.top==="jacket"?(outfit.accentColor||topColor):topColor,"sleeve",[0,-.12,0]));
  }
 }
 const leg=(upper,lower,color)=>{
  if(upper)add(upper,new THREE.CylinderGeometry(.105,.085,.39,22),color,"leg-upper",[0,-.19,0]);
  if(lower)add(lower,new THREE.CylinderGeometry(.078,.06,.37,22),color,"leg-lower",[0,-.18,0]);
 };
 if(["pants","joggers","leggings"].includes(outfit.bottom)){
  leg(bones.leftThigh,bones.leftShin,bottomColor);leg(bones.rightThigh,bones.rightShin,bottomColor);
 }else if(outfit.bottom==="shorts"){
  [bones.leftThigh,bones.rightThigh].forEach(b=>add(b,new THREE.CylinderGeometry(.11,.085,.19,22),bottomColor,"shorts-leg",[0,-.085,0]));
 }else if(outfit.bottom==="skirt"&&bones.hips){
  add(bones.hips,new THREE.CylinderGeometry(.18,.31,.36,32,1,true),bottomColor,"skirt",[0,-.19,0]);
 }
 return parts;
}
function makeDmaFabricMaterial(color,kind="fabric"){
 const canvas=document.createElement("canvas");canvas.width=128;canvas.height=128;
 const ctx=canvas.getContext("2d");
 ctx.fillStyle=color;ctx.fillRect(0,0,128,128);
 // Trame textile fine et discrète, répétée dans les deux directions.
 ctx.globalAlpha=.12;
 for(let y=0;y<128;y+=4){ctx.fillStyle=y%8?"#ffffff":"#20242b";ctx.fillRect(0,y,128,1);}
 for(let x=0;x<128;x+=4){ctx.fillStyle=x%8?"#ffffff":"#20242b";ctx.fillRect(x,0,1,128);}
 ctx.globalAlpha=1;
 const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(2,2);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const material=new THREE.MeshStandardMaterial({color:0xffffff,map:texture,roughness:kind==="satin"?.48:.88,metalness:0,side:THREE.DoubleSide});
 material.name="DMA_Fabric_"+kind;return material;
}
function makeDmaCropTop(model,color){
 const bones=findClothingBones(model),anchor=bones.chest||bones.spine;
 if(!anchor)return [];
 model.updateMatrixWorld(true);anchor.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 const h=Math.max(.001,size.y),w=Math.max(.001,size.x),d=Math.max(.001,size.z);
 const y0=bounds.min.y+h*.685,y1=bounds.min.y+h*.795;
 const rx=w*.155,rz=Math.max(d*.19,w*.085);
 const rows=7,segments=40,vertices=[],indices=[];
 const toAnchor=(x,y,z)=>{const p=new THREE.Vector3(x,y,z);model.localToWorld(p);anchor.worldToLocal(p);return p;};
 for(let j=0;j<=rows;j++){
  const t=j/rows,y=y0+(y1-y0)*t;
  const taper=1-.035*Math.cos(t*Math.PI);
  for(let i=0;i<=segments;i++){
   const a=i/segments*Math.PI*2;
   const p=toAnchor(Math.cos(a)*rx*taper,y,Math.sin(a)*rz*taper);
   vertices.push(p.x,p.y,p.z);
   if(j<rows&&i<segments){const a0=j*(segments+1)+i,a1=a0+segments+1;indices.push(a0,a1,a0+1,a1,a1+1,a0+1);}
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
 const material=makeDmaFabricMaterial(color,"stretch-knit");material.side=THREE.DoubleSide;
 const top=new THREE.Mesh(geo,material);top.name="DMA_RealCropTop";top.castShadow=true;top.receiveShadow=true;anchor.add(top);
 const strapMat=makeDmaFabricMaterial(color,"stretch-knit");
 const straps=[];
 for(const side of [-1,1]){
  const x=side*rx*.66,half=rx*.105;
  const pts=[
   toAnchor(x-half,y1,rz*.72),toAnchor(x+half,y1,rz*.72),
   toAnchor(x+half,bounds.min.y+h*.865,rz*.34),toAnchor(x-half,bounds.min.y+h*.865,rz*.34)
  ];
  const sg=new THREE.BufferGeometry();sg.setAttribute("position",new THREE.Float32BufferAttribute(pts.flatMap(p=>[p.x,p.y,p.z]),3));sg.setIndex([0,2,1,0,3,2]);sg.computeVertexNormals();
  const strap=new THREE.Mesh(sg,strapMat);strap.name="DMA_CropTop_Straps";strap.castShadow=true;anchor.add(strap);straps.push(strap);
 }
 return [top,...straps];
}
function makeSkinnedClothing(model,outfit){
 const garments=[];if(!model||!outfit)return garments;
 model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 const height=Math.max(.001,size.y),width=Math.max(.001,size.x);
 const topColor=outfit.topColor||outfit.color||"#30384f";
 const bottomColor=outfit.bottomColor||outfit.color||"#30384f";
 const accent=outfit.accentColor||"#d8dce8";
 const addShell=(source,region,color,extra=.016)=>{
  const src=source.geometry,pos=src.getAttribute("position"),idx=src.index;
  if(!pos||!idx||!source.isSkinnedMesh||!source.skeleton)return false;
  const selected=[],point=new THREE.Vector3(),world=new THREE.Vector3();
  const rules={
   torso:p=>p.y>=.615&&p.y<=.865&&Math.abs(p.x)<=width*.225,
   crop:p=>p.y>=.685&&p.y<=.795&&Math.abs(p.x)<=width*.185,
   sleeves:p=>p.y>=.635&&p.y<=.855&&Math.abs(p.x)>width*.205&&Math.abs(p.x)<=width*.46,
   pants:p=>p.y>=.035&&p.y<=.555&&Math.abs(p.x)<=width*.455,
   joggers:p=>p.y>=.035&&p.y<=.555&&Math.abs(p.x)<=width*.455,
   leggings:p=>p.y>=.035&&p.y<=.555&&Math.abs(p.x)<=width*.455,
   shorts:p=>p.y>=.365&&p.y<=.545&&Math.abs(p.x)<=width*.445,
   skirt:p=>p.y>=.365&&p.y<=.605&&Math.abs(p.x)<=width*.49
  };
  const rule=rules[region];if(!rule)return false;
  for(let i=0;i<idx.count;i+=3){
   const center=new THREE.Vector3();
   for(let j=0;j<3;j++){point.fromBufferAttribute(pos,idx.getX(i+j));world.copy(point).applyMatrix4(source.matrixWorld);model.worldToLocal(world);center.add(world);}
   center.multiplyScalar(1/3);center.y=(center.y-bounds.min.y)/height;
   if(rule(center))selected.push(idx.getX(i),idx.getX(i+1),idx.getX(i+2));
  }
  if(selected.length<18)return false;
  const geometry=src.clone();geometry.setIndex(selected);
  const p=geometry.getAttribute("position"),n=geometry.getAttribute("normal");
  if(n)for(let i=0;i<p.count;i++){const normal=new THREE.Vector3().fromBufferAttribute(n,i).normalize(),v=new THREE.Vector3().fromBufferAttribute(p,i).addScaledVector(normal,extra);p.setXYZ(i,v.x,v.y,v.z);}
  p.needsUpdate=true;geometry.computeVertexNormals();
  const flowing=region==="skirt";
  const material=makeDmaFabricMaterial(color,flowing?"flowing":"woven");
  material.onBeforeCompile=shader=>{
   shader.uniforms.uDmaClothTime={value:0};shader.vertexShader="uniform float uDmaClothTime;\n"+shader.vertexShader;
   const sway=flowing?".018":region==="sleeves"?".004":".001";
   shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n#ifdef USE_SKINNING\ntransformed.x += sin(position.y*7.0+uDmaClothTime*2.0)*"+sway+";\ntransformed.z += cos(position.x*6.0+uDmaClothTime*1.7)*"+(flowing?".016":".001")+";\n#endif");
   material.userData.dmaShader=shader;
  };
  material.customProgramCacheKey=()=>"dma-cloth-v5-"+region;
  const garment=new THREE.SkinnedMesh(geometry,material);
  garment.name="DMA_Clothing_"+region;garment.frustumCulled=false;garment.castShadow=true;garment.receiveShadow=true;
  garment.bind(source.skeleton,source.bindMatrix);garment.bindMode=source.bindMode;garment.bindMatrixInverse.copy(source.bindMatrixInverse);
  garment.position.copy(source.position);garment.quaternion.copy(source.quaternion);garment.scale.copy(source.scale);garment.updateMatrix();
  source.parent.add(garment);garment.userData.dmaCloth=true;garment.userData.dmaClothRegion=region;garments.push(garment);return true;
 };
 model.traverse(source=>{
  if(!source.isSkinnedMesh||source.userData.dmaCloth)return;
  if(outfit.top==="crop"){
   garments.push(...makeDmaCropTop(model,topColor));
  }else if(["tee","hoodie","tank","jacket"].includes(outfit.top)){
   addShell(source,"torso",topColor,outfit.top==="hoodie"||outfit.top==="jacket"?.022:.017);
   if(outfit.top!=="tank")addShell(source,"sleeves",outfit.top==="hoodie"||outfit.top==="jacket"?accent:topColor,.019);
  }
  if(["pants","joggers","leggings"].includes(outfit.bottom))addShell(source,outfit.bottom,bottomColor,outfit.bottom==="joggers"?.022:.016);
  if(outfit.bottom==="shorts")addShell(source,"shorts",bottomColor,.018);
  if(outfit.bottom==="skirt")addShell(source,"skirt",bottomColor,.026);
 });
 // Pas de faux vêtements en primitives : si le modèle ne permet pas une pièce skinnée, on le signale.
 return garments;
}
function applyClothingToModel(model,dancer){
 const outfit=dancer?.outfit;if(!outfit)return {count:0,meshes:[]};
 const meshes=makeSkinnedClothing(model,outfit);
 const bones=findClothingBones(model),dark=outfit.detailColor||"#151b2a";
 if(outfit.shoes==="sneakers"){
  if(makeSneaker(bones.leftFoot,dark)){}
  if(makeSneaker(bones.rightFoot,dark)){}
 }
 return {count:meshes.length,meshes};
}
function applyClothingItem(item){
 if(!state.editable)return;
 const definition=CLOTHING_ITEMS[item],dancer=state.dancers.find(d=>d.id===$("studioClothingTarget")?.value);
 if(!definition||!dancer){const s=$("studioClothingStatus");if(s)s.textContent="Ajoute et sélectionne un personnage avant de choisir un vêtement.";return;}
 dancer.outfit=dancer.outfit||{};dancer.outfit[definition.slot]=definition.kind;
 const chosenColor=$("studioClothingColor")?.value||"#30384f";
 dancer.outfit.color=chosenColor;
 if(definition.slot==="top")dancer.outfit.topColor=chosenColor;
 if(definition.slot==="bottom")dancer.outfit.bottomColor=chosenColor;
 dancer.outfit.topColor=dancer.outfit.topColor||"#30384f";
 dancer.outfit.bottomColor=dancer.outfit.bottomColor||"#242b3d";
 dancer.outfit.accentColor=dancer.outfit.accentColor||"#d8dce8";dancer.outfit.detailColor="#151b2a";
 render3D();
 const label=$("studioClothingStatus"),avatar=state.avatarParts[state.dancers.indexOf(dancer)];
 if(label)label.textContent=avatar?.clothingPartCount?definition.label+" appliqué à "+dancer.name+" · "+avatar.clothingPartCount+" éléments textiles déformables.":"Vêtement sélectionné, mais aucun élément textile compatible n'a été généré sur ce modèle.";
 document.querySelectorAll(".studio-clothing-card").forEach(card=>card.classList.toggle("active",card.dataset.clothing===item));
}
function applyDanceOutfit(key){
 if(!state.editable)return;
 const dancer=state.dancers.find(d=>d.id===$("studioClothingTarget")?.value),preset=DANCE_OUTFITS[key];
 if(!dancer||!preset)return;
 dancer.outfit={...preset,detailColor:"#151b2b"};render3D();
 const avatar=state.avatarParts[state.dancers.indexOf(dancer)],label=$("studioClothingStatus");
 if(label)label.textContent=preset.label+" : tenue appliquée à "+dancer.name+" · "+(avatar?.clothingPartCount||0)+" éléments textiles.";
 document.querySelectorAll(".studio-dance-outfit").forEach(card=>card.classList.toggle("active",card.dataset.outfit===key));
}
function resetClothing(){
 if(!state.editable)return;
 const dancer=state.dancers.find(d=>d.id===$("studioClothingTarget")?.value);
 if(!dancer)return;
 delete dancer.outfit;render3D();
 const label=$("studioClothingStatus");if(label)label.textContent="Tenue retirée de "+dancer.name+".";
 document.querySelectorAll(".studio-clothing-card").forEach(b=>b.classList.remove("active"));
}

function render3D(){
 if(!state.scene)return;
 state.avatarGroups.forEach(g=>state.scene.remove(g));
 state.mixers.forEach(m=>m.stopAllAction());
 state.avatarGroups=[];state.avatarParts=[];state.mixers=[];state.avatarAnimationControllers=[];
 state.dancers.forEach(d=>{
  const g=new THREE.Group();g.position.set((d.x-.5)*8,0,(d.y-.5)*5);
  let avatar;
  if(state.characterTemplate&&SkeletonUtils?.clone){
   const model=SkeletonUtils.clone(state.characterTemplate);
   model.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
   const scale=1.65/Math.max(.001,size.y);
   model.scale.multiplyScalar(scale);
   model.position.y-=bounds.min.y*scale;
   model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;if(node.material){const mats=Array.isArray(node.material)?node.material:[node.material];mats.forEach(mat=>{if(mat){mat.needsUpdate=true;}});}}});
   g.add(model);
   g.updateMatrixWorld(true);model.updateMatrixWorld(true);
   // Les vêtements sont générés sur la copie du mannequin après sa mise à l'échelle.
   // Ils réutilisent exactement le squelette du modèle afin de suivre ses articulations.
   const clothing=applyClothingToModel(model,d);
   const mixer=new THREE.AnimationMixer(model);
   const idle=state.characterAnimations.find(clip=>/idle/i.test(clip.name||""))||state.characterAnimations[0];
   if(idle)mixer.clipAction(idle).reset().play();
   avatar={root:model,mixer,activeClipName:idle?.name||"",rig:buildHumanoidRig(model),clothingPartCount:clothing.count,clothingMeshes:clothing.meshes};
   state.mixers.push(mixer);
  }else{
   avatar=createDmaDancer(d);g.add(avatar.root);
  }
  state.avatarParts.push(avatar);state.scene.add(g);state.avatarGroups.push(g);
 });
}const MAKEUP_PRESETS={
 naturel:{lip:"#b96f76",eye:"#b78d83",blush:"#d98c91",liner:"#59464b"},
 glamour:{lip:"#a51f45",eye:"#8d607e",blush:"#c96d83",liner:"#211b2a"},
 artistique:{lip:"#a92c65",eye:"#6243a6",blush:"#d05c8d",liner:"#21152f"},
 paillettes:{lip:"#bd356a",eye:"#b18acb",blush:"#d77c9d",liner:"#38213e"},
 rose:{lip:"#d65b91",eye:"#d69ab6",blush:"#e79aae",liner:"#654456"},
 smoky:{lip:"#87485b",eye:"#514553",blush:"#bd7c83",liner:"#17151d"}
};
function applyMakeup(preset,colorOverride){
 if(!state.avatarParts.length){$("studioMakeupStatus").textContent="Ajoute un danseur puis ouvre la vue 3D pour appliquer le maquillage.";return;}
 const p=MAKEUP_PRESETS[preset]||MAKEUP_PRESETS.naturel;
 const custom=colorOverride||null;let changed=0,matched={lip:false,eye:false,blush:false,liner:false};
 state.characterTemplate?.traverse(node=>{
  if(!node.isMesh||!node.material)return;
  const mats=Array.isArray(node.material)?node.material:[node.material];
  mats.forEach(mat=>{
   const key=(String(node.name||"")+" "+String(mat.name||"")).toLowerCase();
   let tone=null,kind="";
   if(/lip|mouth|levre|l[eè]vre|labial/.test(key)){tone=custom||p.lip;kind="lip";}
   else if(/eyeshadow|eye.?shadow|fard|eyelid|paupi/.test(key)){tone=custom||p.eye;kind="eye";}
   else if(/blush|rouge.?cheek|cheek|joue/.test(key)){tone=custom||p.blush;kind="blush";}
   else if(/eyeliner|eye.?line|lash|eyelash|liner/.test(key)){tone=custom||p.liner;kind="liner";}
   if(!tone)return;
   if(!state.makeupOriginalMaterials.has(mat))state.makeupOriginalMaterials.set(mat,mat.color?.clone?.()||null);
   if(mat.color){mat.color.set(tone);mat.needsUpdate=true;changed++;matched[kind]=true;}
  });
 });
 state.makeupPreset=preset||"personnalisé";state.makeupColor=custom||"";
 document.querySelectorAll(".studio-makeup-card").forEach(b=>b.classList.toggle("active",b.dataset.makeup===preset));
 const parts=Object.keys(matched).filter(k=>matched[k]);
 $("studioMakeupStatus").textContent=changed
  ?"Maquillage appliqué sur "+changed+" matériau(x) : "+(parts.join(", ")||"visage")+"."
  :"Ce modèle ne sépare pas les zones de maquillage dans ses matériaux. Essaie un modèle 3D avec des matériaux nommés lips, eyeshadow, blush ou eyeliner.";
}
function resetMakeup(){
 if(!state.avatarParts.length)return;
 let restored=0;
 state.characterTemplate.traverse(node=>{if(!node.isMesh||!node.material)return;const mats=Array.isArray(node.material)?node.material:[node.material];mats.forEach(mat=>{const original=state.makeupOriginalMaterials.get(mat);if(original&&mat.color){mat.color.copy(original);mat.needsUpdate=true;restored++;}});});
 state.makeupPreset="";document.querySelectorAll(".studio-makeup-card").forEach(b=>b.classList.remove("active"));
 $("studioMakeupStatus").textContent=restored?"Maquillage retiré : "+restored+" matériau(x) restauré(s).":"Aucun maquillage modifiable n’avait été appliqué.";
}
function populateDanceAnimations(){const select=$("studioDanceAnimation");if(!select)return;select.innerHTML="";state.characterAnimations.forEach((clip,index)=>{const option=document.createElement("option");option.value=String(index);option.textContent=clip.name||("Animation "+(index+1));select.appendChild(option);});select.disabled=!state.characterAnimations.length;if(state.characterAnimations.length)select.value=String(state.selectedDanceIndex);if(!state.characterAnimations.length){const option=document.createElement("option");option.value="";option.textContent="Aucune animation intégrée";select.appendChild(option);}$("studioDanceStatus").textContent=state.characterAnimations.length?state.characterAnimations.length+" mouvement(s) détecté(s). Choisis celui que le personnage doit danser.":"Aucun mouvement détecté dans ce fichier.";}
function selectDanceAnimation(index){const n=Number(index);if(!Number.isInteger(n)||!state.characterAnimations[n])return;state.selectedDanceIndex=n;render3D();$("studioDanceStatus").textContent="Mouvement sélectionné : "+(state.characterAnimations[n].name||("Animation "+(n+1)))+". Lance la musique pour le voir danser en rythme.";}
const DMA_MODEL_PROXY="https://dma-model-proxy.padoxvytaly.workers.dev";
const BUILTIN_CHARACTERS={
 "man-average":DMA_MODEL_PROXY+"/man-average.glb",
 "woman-average":DMA_MODEL_PROXY+"/woman-average.glb"
};
const BUILTIN_DANCE_CLIPS=DMA_MODEL_PROXY+"/dance.glb";
async function loadBuiltInCharacter(kind){
 const label=$("studioCharacterStatus");
 if(!GLTFLoaderClass){if(label)label.textContent="Ouvre la vue 3D pour charger le personnage.";return;}
 const url=BUILTIN_CHARACTERS[kind]||BUILTIN_CHARACTERS["woman-average"];
 if(label)label.textContent="Téléchargement du vrai personnage 3D (squelette 65 os)…";
 try{
  const loader=new GLTFLoaderClass();
  const body=await loader.loadAsync(url);
  if(!body.scene)throw new Error("Le modèle ne contient pas de personnage.");
  let boneCount=0,skinnedMeshes=0;
  body.scene.traverse(node=>{if(node.isSkinnedMesh&&node.skeleton){skinnedMeshes++;boneCount=Math.max(boneCount,node.skeleton.bones.length);}});
  if(!skinnedMeshes||boneCount!==65)throw new Error("Le modèle reçu ne possède pas le squelette attendu de 65 os (détecté : "+boneCount+").");
  let clips=Array.isArray(body.animations)?body.animations.slice():[];
  try{
   const dance=await loader.loadAsync(BUILTIN_DANCE_CLIPS);
   clips=clips.concat((dance.animations||[]).filter(clip=>/^Dance/i.test(clip.name||"")));
  }catch(animationError){console.warn("Bibliothèque de danse indisponible",animationError);}
  state.characterTemplate=body.scene;
  state.characterAnimations=clips;
  state.selectedDanceIndex=0;
  state.characterModelUrl=url;
  populateDanceAnimations();
  render3D();
  if(label)label.textContent="Personnage humain 3D chargé · squelette vérifié : 65 os · "+skinnedMeshes+" maillage(s) articulé(s).";
  $("studioDanceStatus").textContent=clips.length?"Personnage prêt : clips disponibles listés, sans remplacement générique des pas.":"Personnage prêt, mais aucun clip dédié disponible ; aucun pas générique ne sera joué.";
 }catch(e){
  console.error("Chargement du personnage DMA impossible",e);
  if(label)label.textContent="Chargement du modèle 65 os impossible : "+e.message;
  if(state.scene)render3D();
  status("Le personnage 65 os n’a pas pu être chargé. Le modèle de secours reste visible.",true);
 }
}
async function loadCharacterModel(file){if(!file)return;if(!/\.(glb|gltf)$/i.test(file.name)){status("Choisis un fichier .glb ou .gltf.",true);return;}if(!GLTFLoaderClass){const ready=await init3D();if(!ready||!GLTFLoaderClass){$("studioCharacterStatus").textContent="Le moteur 3D n’a pas pu démarrer. Ouvre la vue 3D pour lire le détail dans le message du studio.";return;}}const label=$("studioCharacterStatus");label.textContent="Chargement et vérification du personnage…";try{const loader=new GLTFLoaderClass();const data=await file.arrayBuffer();const gltf=await new Promise((resolve,reject)=>loader.parse(data,"",resolve,reject));if(!gltf.scene)throw new Error("Le fichier ne contient pas de scène 3D.");state.characterTemplate=gltf.scene;state.characterAnimations=gltf.animations||[];state.selectedDanceIndex=0;state.characterModelUrl=file.name;populateDanceAnimations();render3D();label.textContent="Personnage chargé : "+file.name+" · "+(state.characterAnimations.length?state.characterAnimations.length+" animation(s) intégrée(s)":"aucun clip d’animation détecté")+". Le modèle reste chargé dans cette session.";if(state.characterAnimations.length){$("studioDanceStatus").textContent="Choisis une animation : elle se répétera en boucle et suivra le temps de la musique.";}else{$("studioDanceStatus").textContent="Ce modèle ne contient aucun mouvement. Importe un modèle riggé avec des animations de danse pour qu’il puisse réellement danser.";}status("Modèle 3D importé. "+(state.characterAnimations.length?"Sélectionne un mouvement de danse.":"Aucune animation de danse intégrée : il faut ajouter un modèle animé."));}catch(e){label.textContent="Import impossible : "+e.message;status("Le modèle 3D n’a pas pu être lu.",true);}}
function buildHumanoidRig(model){
 const bones=[];model.traverse(n=>{if(n.isBone)bones.push(n);});
 const find=(re)=>bones.find(b=>re.test((b.name||"").toLowerCase()))||null;
 const pelvis=find(/^(hips|pelvis|mixamorig:hips|root)$/i)||bones.find(b=>/hips|pelvis/i.test(b.name||""));
 const spine=find(/spine1|spine_1|chest|upper.?spine/i)||find(/spine/i);
 const chest=find(/chest|spine2|upperchest/i)||spine;
 const head=find(/head/i);
 const makeLimb=(side,kind)=>{
  const left=side==="left",s=left?"left":"right",cap=left?"Left":"Right";
  if(kind==="arm"){
   const upper=find(new RegExp("(upperarm|arm).*"+s+"|"+cap+"Arm","i"));
   const lower=find(new RegExp("(forearm|lowerarm).*"+s+"|"+cap+"ForeArm","i"));
   const hand=find(new RegExp("hand.*"+s+"|"+cap+"Hand","i"));
   return upper?Object.assign(upper,{userData:{...(upper.userData||{}),elbow:lower||upper,hand:hand||lower||upper}}):null;
  }
  const upper=find(new RegExp("(upleg|thigh).*"+s+"|"+cap+"UpLeg","i"));
  const lower=find(new RegExp("(leg|calf|shin).*"+s+"|"+cap+"Leg","i"));
  const foot=find(new RegExp("foot.*"+s+"|"+cap+"Foot","i"));
  return upper?Object.assign(upper,{userData:{...(upper.userData||{}),knee:lower||upper,ankle:foot||lower||upper}}):null;
 };
 const arms=[makeLimb("left","arm"),makeLimb("right","arm")];
 const legs=[makeLimb("left","leg"),makeLimb("right","leg")];
 if(!pelvis||!spine||arms.some(x=>!x)||legs.some(x=>!x))return null;
 const root=model;
 return {root,pelvis,spine,chest,head:head||spine,arms,legs,base:new Map(bones.map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]))};
}

function update3DPose(t){
 const activeStep=state.steps
  .filter(s=>t>=Number(s.startTime||0)&&t<Number(s.startTime||0)+Number(s.duration||0))
  .sort((a,b)=>Number(b.startTime||0)-Number(a.startTime||0))[0]||null;
 state.avatarParts.forEach((avatar,index)=>{
  // Anime les faibles ondulations des matières souples à partir du temps de lecture.
  (avatar?.clothingMeshes||[]).forEach(mesh=>{
   const shader=mesh.material?.userData?.dmaShader;
   if(shader?.uniforms?.uDmaClothTime)shader.uniforms.uDmaClothTime.value=t;
  });
  if(avatar?.mixer&&!avatar?.rig){
   // Aucun clip générique ne doit remplacer un pas demandé.
   // Un personnage sans rig pilotable ne joue un pas que si un clip dédié
   // est explicitement fourni avec ce pas (animationName / clipName).
   const isVirtualLift=activeStep?.category==="Portés & figures";
   const participates=!isVirtualLift||index<Math.max(2,Number(activeStep.participantCount)||2);
   const requestedName=activeStep?(activeStep.animationName||activeStep.clipName||""):"Idle";
   const clip=activeStep
    ?(participates&&requestedName
      ?state.characterAnimations.find(c=>(c.name||"").toLowerCase()===String(requestedName).toLowerCase())
      :null)
    :state.characterAnimations.find(c=>/^idle$/i.test(c.name||""));
   if(clip){
    if(avatar.activeClipName!==clip.name){
     avatar.mixer.stopAllAction();
     avatar.mixer.clipAction(clip).reset().play();
     avatar.activeClipName=clip.name;
    }
    const localTime=activeStep?Math.max(0,t-Number(activeStep.startTime||0)):Math.max(0,t);
    avatar.mixer.setTime((localTime+(activeStep?.motionKey==="domino-wave"?index*.28:0))%Math.max(.001,clip.duration));
   }else{
    avatar.mixer.stopAllAction();
    avatar.activeClipName=null;
   }
   return;
  }
  const rig=avatar?.rig;if(!rig)return;
  const duration=Math.max(.5,Number(activeStep?.duration)||4);
  const progress=activeStep?Math.max(0,Math.min(1,(t-Number(activeStep.startTime||0))/duration)):0;
  const dominoOffset=activeStep?.motionKey==="domino-wave"?index*.72:0;
  const beat=progress*Math.PI*4-dominoOffset;
  const wave=Math.sin(beat+index*.18),alt=Math.sin(beat+Math.PI+index*.18);
  const soft=Math.sin(beat*.5+index*.25);
  const id=activeStep?.motionKey||activeStep?.baseId||"idle";
  const left=rig.legs[0],right=rig.legs[1];
  const arms=rig.arms;
  const poseNodes=[rig.root,rig.pelvis,rig.spine,rig.chest,rig.head,...arms,...arms.flatMap(a=>[a.userData.elbow,a.userData.hand]),...rig.legs,...rig.legs.flatMap(l=>[l.userData.knee,l.userData.ankle])];
  const previousPose=poseNodes.map(node=>({position:node.position.clone(),rotation:node.rotation.clone()}));
  rig.base?.forEach((base,node)=>{node.quaternion.copy(base.q);node.position.copy(base.p);node.rotation.setFromQuaternion(base.q);});
  rig.root.position.copy(rig.base?.get(rig.root)?.p||rig.root.position);
  rig.root.rotation.setFromQuaternion(rig.base?.get(rig.root)?.q||rig.root.quaternion);
  rig.pelvis.rotation.setFromQuaternion(rig.base?.get(rig.pelvis)?.q||rig.pelvis.quaternion);
  rig.spine.rotation.setFromQuaternion(rig.base?.get(rig.spine)?.q||rig.spine.quaternion);
  rig.chest.rotation.setFromQuaternion(rig.base?.get(rig.chest)?.q||rig.chest.quaternion);
  rig.head.rotation.setFromQuaternion(rig.base?.get(rig.head)?.q||rig.head.quaternion);
  arms.forEach((arm,i)=>{const side=i===0?-1:1;arm.rotation.setFromQuaternion(rig.base?.get(arm)?.q||arm.quaternion);arm.rotation.z+=side*.12;arm.userData.elbow.rotation.setFromQuaternion(rig.base?.get(arm.userData.elbow)?.q||arm.userData.elbow.quaternion);arm.userData.hand.rotation.setFromQuaternion(rig.base?.get(arm.userData.hand)?.q||arm.userData.hand.quaternion);});
  [left,right].forEach(leg=>{leg.rotation.setFromQuaternion(rig.base?.get(leg)?.q||leg.quaternion);leg.userData.knee.rotation.setFromQuaternion(rig.base?.get(leg.userData.knee)?.q||leg.userData.knee.quaternion);leg.userData.ankle.rotation.setFromQuaternion(rig.base?.get(leg.userData.ankle)?.q||leg.userData.ankle.quaternion);});
  // Petite respiration et équilibre communs à tous les pas.
  rig.spine.rotation.z=wave*.018;
  rig.head.rotation.y=soft*.045;
  switch(id){
   case "step-touch":{
    const side=Math.sin(beat*.5),lift=Math.max(0,Math.sin(beat));
    rig.root.position.x=side*.075;rig.pelvis.rotation.y=side*.12;
    left.rotation.z=.12+lift*.28;right.rotation.z=-.12-Math.max(0,-Math.sin(beat))*.28;
    left.rotation.x=lift*.12;right.rotation.x=Math.max(0,-Math.sin(beat))*.12;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.28+lift*.30);a.userData.elbow.rotation.z=sign*.14;});
    break;
   }
   case "pas-cote":{
    const side=Math.sin(beat*.5);
    rig.root.position.x=side*.12;rig.pelvis.rotation.y=side*.16;rig.spine.rotation.z=-side*.045;
    left.rotation.z=.18+Math.max(0,side)*.16;right.rotation.z=-.18-Math.max(0,-side)*.16;
    left.rotation.x=Math.max(0,side)*.10;right.rotation.x=Math.max(0,-side)*.10;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.42+Math.abs(side)*.12);a.rotation.x=(i===0?1:-1)*side*.08;});
    break;
   }
   case "afro-lateral":{
    const side=Math.sin(beat*.5),pulse=(1-Math.cos(beat*2))*.5;
    rig.root.position.x=side*.10;rig.root.position.y=pulse*.035;
    rig.pelvis.rotation.y=side*.18;rig.chest.rotation.z=-side*.07;
    left.rotation.z=.16+Math.max(0,side)*.18;right.rotation.z=-.16-Math.max(0,-side)*.18;
    left.userData.knee.rotation.x=.12+pulse*.12;right.userData.knee.rotation.x=.12+pulse*.12;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.32+Math.abs(side)*.22);a.userData.elbow.rotation.x=.18+pulse*.12;});
    break;
   }
   case "marche-rythmee":
    left.rotation.x=wave*.38;right.rotation.x=alt*.38;
    left.userData.knee.rotation.x=Math.max(0,-wave)*.42;right.userData.knee.rotation.x=Math.max(0,-alt)*.42;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.18+(i===0?alt:wave)*.38);a.rotation.x=(i===0?1:-1)*.12;});
    rig.root.position.y=Math.abs(wave)*.035;break;
   case "kpop-sync":{
    const beatSlot=(progress*8)%8,hit=Math.floor(beatSlot),u=beatSlot-hit;
    const accent=u<.18?1-u/.18:Math.max(0,(u-.82)/.18);
    left.rotation.x=hit%2===0?.12:-.12;
    right.rotation.x=-left.rotation.x;
    left.userData.knee.rotation.x=.12+Math.max(0,left.rotation.x)*.5;
    right.userData.knee.rotation.x=.12+Math.max(0,right.rotation.x)*.5;
    rig.root.position.y=.018+accent*.025;
    rig.chest.rotation.z=(hit%4<2?1:-1)*.04*accent;
    arms.forEach((a,i)=>{const side=i===0?-1:1;a.rotation.z=side*(.22+(hit%4===i? .62:.12)*accent);a.rotation.x=(i===0?1:-1)*.08;a.userData.elbow.rotation.x=.16+.18*accent;});
    break;
   }
   case "pas-chasse":
    left.rotation.x=Math.max(0,wave)*.28;right.rotation.x=Math.max(0,alt)*.28;
    left.rotation.z=wave*.22;right.rotation.z=alt*.22;
    left.userData.knee.rotation.x=Math.max(0,-wave)*.22;right.userData.knee.rotation.x=Math.max(0,-alt)*.22;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.25+(i===0?wave:alt)*.35);});
    rig.pelvis.rotation.y=wave*.12;break;
   case "v-step":{
    const beatPosition=(progress*8)%4,beatIndex=Math.floor(beatPosition),u=beatPosition-beatIndex;
    const ease=u*u*(3-2*u);
    const poses=[[0,0],[-.34,0],[-.34,.34],[0,.34],[0,0]];
    const from=poses[beatIndex],to=poses[beatIndex+1];
    left.rotation.z=from[0]+(to[0]-from[0])*ease;
    right.rotation.z=from[1]+(to[1]-from[1])*ease;
    left.rotation.x=.07+Math.max(0,Math.sin(beat))*.12;
    right.rotation.x=.07+Math.max(0,Math.sin(beat+Math.PI))*.12;
    left.userData.knee.rotation.x=.08;right.userData.knee.rotation.x=.08;
    rig.pelvis.rotation.y=Math.sin(beatPosition*Math.PI/2)*.08;
    rig.root.position.y=Math.abs(Math.sin(beatPosition*Math.PI))*-.012;
    arms.forEach((a,i)=>{const side=i===0?-1:1;a.rotation.z=side*.38;a.rotation.x=(i===0?1:-1)*.12;});
    break;
   }
   case "bounce":{
    const pulse=(1-Math.cos(beat*2))*.5;
    const squat=.10+pulse*.24;
    rig.root.position.y=.02+pulse*.045;rig.pelvis.rotation.x=.04+pulse*.06;
    left.userData.knee.rotation.x=squat;right.userData.knee.rotation.x=squat;
    left.rotation.x=-.06;right.rotation.x=-.06;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.34+pulse*.10);a.userData.elbow.rotation.z=sign*(.20+pulse*.14);});
    break;
   }
   case "afro-rebond":{
    const pulse=(1-Math.cos(beat*2))*.5,alternate=Math.sin(beat);
    rig.root.position.y=.025+pulse*.055;rig.pelvis.rotation.x=.07+pulse*.08;
    rig.pelvis.rotation.y=alternate*.07;rig.chest.rotation.z=alternate*.055;
    left.userData.knee.rotation.x=.16+pulse*.25+Math.max(0,alternate)*.08;
    right.userData.knee.rotation.x=.16+pulse*.25+Math.max(0,-alternate)*.08;
    left.rotation.x=-.08-pulse*.08;right.rotation.x=-.08-pulse*.08;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.48+pulse*.12);a.rotation.x=alternate*.10;a.userData.elbow.rotation.z=sign*.24;});
    break;
   }
   case "running-man":{
    // Running Man : alternance sur deux demi-temps, genou haut + jambe opposée qui glisse en arrière.
    const count=(progress*8)%2;
    const liftLeft=count<1;
    const lift=Math.sin((count%1)*Math.PI);
    const settle=Math.cos((count%1)*Math.PI);
    const raised=liftLeft?left:right, sliding=liftLeft?right:left;
    const raisedSide=liftLeft?0:1, slidingSide=liftLeft?1:0;
    raised.rotation.x=.02+.78*lift;
    raised.userData.knee.rotation.x=.08+.82*lift;
    raised.userData.ankle.rotation.x=-.08-.24*lift;
    sliding.rotation.x=-.30*(.5+.5*settle);
    sliding.userData.knee.rotation.x=.06+.10*(1-lift);
    sliding.userData.ankle.rotation.x=.06;
    // Le bassin accompagne le transfert sans faire sauter les deux pieds ensemble.
    rig.root.position.y=.012+.025*lift;
    rig.pelvis.rotation.x=.035+.035*lift;
    rig.pelvis.rotation.y=(liftLeft?1:-1)*.035;
    rig.root.position.z=(liftLeft?1:-1)*.018*lift;
    arms.forEach((a,i)=>{
     const opposite=(i===0?1:0)===raisedSide;
     const swing=opposite?1:-1;
     a.rotation.x=swing*(.18+.34*lift);
     a.rotation.z=(i===0?-1:1)*(.18+.08*lift);
     a.userData.elbow.rotation.x=.16+.28*lift;
     a.userData.elbow.rotation.z=(i===0?-1:1)*.08;
     a.userData.hand.rotation.x=-swing*.10;
    });
    break;
   }
   case "top-rock":{
    const beatPosition=(progress*8)%4,beatIndex=Math.floor(beatPosition),u=beatPosition-beatIndex;
    const ease=u*u*(3-2*u);
    const steps=[[0,0,0],[.22,.10,-.18],[0,0,0],[-.10,-.22,.18],[0,0,0]];
    const from=steps[beatIndex],to=steps[beatIndex+1];
    left.rotation.x=from[0]+(to[0]-from[0])*ease;
    right.rotation.x=from[1]+(to[1]-from[1])*ease;
    left.rotation.z=from[2]+(to[2]-from[2])*ease;
    right.rotation.z=-(from[2]+(to[2]-from[2])*ease);
    left.userData.knee.rotation.x=Math.max(0,left.rotation.x)*.55;
    right.userData.knee.rotation.x=Math.max(0,right.rotation.x)*.55;
    rig.pelvis.rotation.y=Math.sin(beatPosition*Math.PI/2)*.16;
    rig.spine.rotation.z=Math.sin(beatPosition*Math.PI/2)*.055;
    rig.root.rotation.y=Math.sin(beatPosition*Math.PI/2)*.10;
    arms.forEach((a,i)=>{
      const side=i===0?-1:1,accent=Math.sin(beatPosition*Math.PI/2+(i?Math.PI:0));
      a.rotation.z=side*(.38+accent*.20);
      a.rotation.x=(i===0?1:-1)*(.16+accent*.08);
      a.userData.elbow.rotation.z=side*.18;
    });
    break;
   }
   case "patty-duck":{
    const groove=Math.sin(beat*.5),dip=(1-Math.cos(beat))*.5;
    rig.root.position.y=.02+dip*.035;rig.pelvis.rotation.y=groove*.18;
    rig.chest.rotation.y=-groove*.22;rig.chest.rotation.z=groove*.07;
    left.rotation.x=.12+dip*.12;right.rotation.x=.12+dip*.12;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.48+groove*.12);a.rotation.x=(i===0?1:-1)*.18;a.userData.elbow.rotation.z=sign*(.42+dip*.12);a.userData.hand.rotation.y=-groove*.18;});
    break;
   }
   case "bart-simpson":{
    // Bart Simpson : pas latéral sur 1, rassemblement sur 2 ; genoux et buste pivotent,
    // les bras balaient en sens opposé au déplacement.
    const beat8=(progress*8)%4;
    const phase=Math.floor(beat8),u=beat8-phase,ease=u*u*(3-2*u);
    const side=phase<2?1:-1;
    const stepOut=phase%2===0;
    const travel=stepOut?ease:1-ease;
    rig.root.position.x=side*.16*travel;
    rig.pelvis.rotation.y=side*.20*travel;
    rig.chest.rotation.y=-side*.16*travel;
    rig.spine.rotation.z=-side*.045*travel;
    left.rotation.y=side*.22*travel;
    right.rotation.y=side*.22*travel;
    left.rotation.x=.04+(stepOut&&side>0?.12:.02)*travel;
    right.rotation.x=.04+(stepOut&&side<0?.12:.02)*travel;
    left.userData.knee.rotation.x=.10+.16*travel;
    right.userData.knee.rotation.x=.10+.16*travel;
    arms.forEach((a,i)=>{
     const armSide=i===0?-1:1;
     a.rotation.y=-side*armSide*(.24+.52*travel);
     a.rotation.z=armSide*(.22+.12*travel);
     a.userData.elbow.rotation.x=.20+.18*travel;
     a.userData.elbow.rotation.z=side*armSide*.14;
     a.userData.hand.rotation.y=side*.12;
    });
    break;
   }
   case "kpop-arms":{
    const slot=(progress*8)%8,hit=Math.floor(slot),accent=Math.pow(Math.max(0,Math.sin((slot-hit)*Math.PI)),2);
    const poses=[[.25,.25],[.85,.15],[.15,.85],[.72,.72],[.25,.25],[.15,.85],[.85,.15],[.25,.25]];
    const pose=poses[hit%poses.length];
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.18+pose[i]*.78*accent);a.rotation.x=(i===0?1:-1)*(.08+pose[1-i]*.18);a.userData.elbow.rotation.x=.18+pose[i]*.42;a.userData.elbow.rotation.z=sign*.12;});
    rig.chest.rotation.z=Math.sin(slot*Math.PI/2)*.045;
    left.rotation.x=.06;right.rotation.x=.06;
    break;
   }
   case "cabbage-patch":{
    // Cabbage Patch : deux poings décrivent des cercles devant le torse ;
    // épaules, buste et appuis suivent le cercle avec un léger rebond.
    const circle=progress*Math.PI*4;
    const c=Math.cos(circle),sn=Math.sin(circle);
    const lean=Math.sin(circle);
    rig.root.position.y=.018+Math.abs(sn)*.022;
    rig.root.position.x=lean*.035;
    rig.pelvis.rotation.y=lean*.13;
    rig.pelvis.rotation.z=sn*.045;
    rig.chest.rotation.y=-lean*.17;
    rig.chest.rotation.z=sn*.055;
    left.rotation.x=.05+Math.max(0,lean)*.10;
    right.rotation.x=.05+Math.max(0,-lean)*.10;
    left.rotation.z=.05+Math.max(0,lean)*.10;
    right.rotation.z=-.05-Math.max(0,-lean)*.10;
    arms.forEach((a,i)=>{
     const side=i===0?-1:1;
     // Les bras restent devant le buste pendant que les avant-bras ferment le cercle.
     a.rotation.x=-.28-.18*sn;
     a.rotation.y=side*(.10+.12*c);
     a.rotation.z=side*(.52+.16*c);
     a.userData.elbow.rotation.x=.52+.28*c;
     a.userData.elbow.rotation.y=side*(.20+.18*sn);
     a.userData.elbow.rotation.z=-side*(.24+.12*c);
     a.userData.hand.rotation.x=-.18*sn;
     a.userData.hand.rotation.y=side*.12;
    });
    break;
   }
   case "heel-toe":
    left.rotation.z=wave*.42;right.rotation.z=alt*.42;
    left.userData.ankle.rotation.y=wave*.55;right.userData.ankle.rotation.y=alt*.55;
    rig.pelvis.rotation.y=wave*.22;rig.spine.rotation.y=-wave*.12;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.38;});break;
   case "body-wave":
   case "ondulation":{
    const flow=(progress*4)%1;
    const pulse=Math.sin(flow*Math.PI*2);
    rig.pelvis.rotation.x=-.10*pulse;
    rig.spine.rotation.x=.22*Math.sin(flow*Math.PI*2-Math.PI*.55);
    rig.chest.rotation.x=.24*Math.sin(flow*Math.PI*2-Math.PI*1.05);
    rig.head.rotation.x=.10*Math.sin(flow*Math.PI*2-Math.PI*1.45);
    arms.forEach((a,i)=>{const side=i===0?-1:1;a.rotation.z=side*.42;a.rotation.x=.08*pulse;a.userData.elbow.rotation.x=.18+.12*pulse;});
    left.rotation.x=.04*pulse;right.rotation.x=-.04*pulse;
    break;
   }
   case "pas-glisse":{
    const glide=Math.sin(progress*Math.PI*2);
    const side=activeStep?.motionDirection||1;
    rig.root.position.x=side*.16*Math.sin(progress*Math.PI);
    rig.pelvis.rotation.y=side*.08;
    left.rotation.z=side*(.10+Math.max(0,glide)*.12);
    right.rotation.z=-side*(.10+Math.max(0,-glide)*.12);
    left.rotation.x=.04+Math.max(0,glide)*.12;
    right.rotation.x=.04+Math.max(0,-glide)*.12;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*.38;a.rotation.x=side*.10;});
    break;
   }
   case "pivot":{
    const turn=Math.PI*(activeStep?.name?.toLowerCase().includes("demi")?1:2);
    const turnProgress=Math.min(1,progress/.72);
    const eased=turnProgress*turnProgress*(3-2*turnProgress);
    rig.root.rotation.y=turn*eased;
    left.rotation.x=.08+Math.max(0,wave)*.16;right.rotation.x=.08+Math.max(0,alt)*.16;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.58;a.userData.elbow.rotation.x=.20;});
    if(progress>.72)rig.root.rotation.y=turn;
    rig.spine.rotation.z=wave*.025;
    break;
   }
   case "tour":{
    const prep=Math.min(1,progress/.18),turnProgress=Math.max(0,Math.min(1,(progress-.18)/.58));
    const finish=Math.max(0,(progress-.76)/.24);
    rig.root.rotation.y=Math.PI*2*(turnProgress*turnProgress*(3-2*turnProgress));
    rig.root.rotation.y+=Math.sin(prep*Math.PI)*.06;
    left.rotation.x=.10+Math.max(0,wave)*.18;
    right.rotation.x=.10+Math.max(0,alt)*.18;
    arms.forEach((a,i)=>{const side=i===0?-1:1;a.rotation.z=side*(.62+finish*.12);a.rotation.x=(i===0?1:-1)*.12;});
    if(progress>.76)rig.root.rotation.y=Math.PI*2;
    rig.spine.rotation.z=wave*.025;
    break;
   }
   case "epaule":
    rig.chest.rotation.z=wave*.13;rig.spine.rotation.z=alt*.09;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.24;a.rotation.x=(i===0?wave:alt)*.18;});
    left.rotation.x=wave*.08;right.rotation.x=alt*.08;break;
   case "ballet-plie":{const bend=(1-Math.cos(beat))*.5;left.rotation.x=.12+bend*.48;right.rotation.x=.12+bend*.48;left.userData.knee.rotation.x=bend*.42;right.userData.knee.rotation.x=bend*.42;rig.root.position.y=-bend*.045;rig.spine.rotation.x=-bend*.025;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.34+bend*.08));break;}
   case "ballet-tendu":{const e=Math.max(0,Math.sin(beat*.5)),f=Math.max(0,-Math.sin(beat*.5));left.rotation.x=-.04-e*.08;right.rotation.x=-.04-f*.08;left.rotation.z=.10+e*.08;right.rotation.z=-.10-f*.08;arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.38;a.rotation.x=(i===0?1:-1)*.08;});break;}
   case "ballet-releve":{const rise=(1-Math.cos(beat))*.5;rig.root.position.y=rise*.045;left.userData.ankle.rotation.x=-rise*.20;right.userData.ankle.rotation.x=-rise*.20;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.42+rise*.10));break;}
   case "ballet-arabesque":{const lift=Math.max(0,Math.sin(beat*.5));right.rotation.x=-lift*.62;rig.spine.rotation.x=-lift*.18;rig.chest.rotation.x=-lift*.08;arms[0].rotation.z=-.72;arms[1].rotation.z=.22;break;}
   case "ballet-pas-de-bourree":{left.rotation.x=wave*.20;right.rotation.x=alt*.20;left.rotation.z=wave*.12;right.rotation.z=alt*.12;rig.root.position.x=Math.sin(beat*1.5)*.045;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.34+(i===0?alt:wave)*.12));break;}
   case "dancehall-skank":{left.rotation.x=wave*.30;right.rotation.x=alt*.30;left.userData.knee.rotation.x=Math.max(0,-wave)*.20;right.userData.knee.rotation.x=Math.max(0,-alt)*.20;rig.pelvis.rotation.y=wave*.12;rig.chest.rotation.z=alt*.08;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.28+(i===0?wave:alt)*.22));break;}
   case "dancehall-dutty":{rig.pelvis.rotation.y=wave*.18;rig.pelvis.rotation.z=alt*.10;rig.chest.rotation.z=-wave*.10;rig.spine.rotation.x=soft*.06;left.rotation.x=wave*.10;right.rotation.x=alt*.10;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.32+(i===0?alt:wave)*.12));break;}
   case "dancehall-bogle":{rig.root.position.x=wave*.045;rig.pelvis.rotation.y=wave*.14;left.rotation.x=wave*.24;right.rotation.x=alt*.24;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.24+(i===0?wave:alt)*.26));break;}
   case "dancehall-wine":{rig.pelvis.rotation.y=wave*.22;rig.pelvis.rotation.z=alt*.12;rig.chest.rotation.z=-wave*.07;left.rotation.x=wave*.08;right.rotation.x=alt*.08;arms.forEach(a=>a.rotation.z=.40);break;}
   case "break-six-step":{const phase=(progress*6)%6,slot=Math.floor(phase),u=phase-slot;rig.root.position.y=-.12;rig.pelvis.rotation.x=.55;rig.spine.rotation.x=.32;arms.forEach(a=>a.rotation.z=.85);left.rotation.x=(slot%2?-.35:.55)+u*.12;right.rotation.x=(slot%2?.55:-.35)-u*.12;left.rotation.z=Math.sin(phase*Math.PI/3)*.35;right.rotation.z=-Math.sin(phase*Math.PI/3)*.35;break;}
   case "break-coffee":{rig.root.position.y=-.10;rig.pelvis.rotation.x=.38;rig.spine.rotation.x=.20;arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.72;a.userData.elbow.rotation.x=.28;});left.rotation.x=wave*.42;right.rotation.x=alt*.42;break;}
   case "jazz-grapevine":{const side=Math.sin(beat*.5);rig.root.position.x=side*.10;rig.pelvis.rotation.y=side*.10;left.rotation.x=wave*.22;right.rotation.x=alt*.22;left.rotation.z=wave*.14;right.rotation.z=alt*.14;arms.forEach((a,i)=>a.rotation.z=(i===0?-1:1)*(.38+Math.abs(side)*.12));break;}
   case "ballet-echappe":{
    const pulse=(1-Math.cos(beat*2))*.5;
    left.rotation.z=-.34*pulse;right.rotation.z=.34*pulse;
    left.rotation.x=.025;right.rotation.x=.025;
    left.userData.knee.rotation.x=.04;right.userData.knee.rotation.x=.04;
    rig.pelvis.rotation.x=.025;rig.root.position.y=.008*Math.sin(beat);
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.30+.12*pulse);a.userData.elbow.rotation.x=.12;});
    break;
   }
   case "ballet-developpe":{
    const raise=(1-Math.cos(beat*.5))*.5;
    left.rotation.x=-.08-.75*raise;left.userData.knee.rotation.x=.10*(1-raise);
    right.rotation.x=.04;rig.pelvis.rotation.x=.025;rig.spine.rotation.x=-.035;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.30+.20*raise);a.userData.elbow.rotation.x=.08;});
    break;
   }
   case "dancehall-rockaway":{
    const sway=Math.sin(beat*.5),pulse=(1-Math.cos(beat*2))*.5;
    rig.root.position.x=sway*.055;rig.root.position.y=.018+pulse*.025;
    rig.pelvis.rotation.y=sway*.20;rig.pelvis.rotation.x=.07+pulse*.05;rig.chest.rotation.z=-sway*.08;
    left.userData.knee.rotation.x=.16+pulse*.12;right.userData.knee.rotation.x=.16+pulse*.12;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.36+Math.abs(sway)*.12);a.userData.elbow.rotation.x=.22;});
    break;
   }
   case "dancehall-gully-creep":{
    const lift=Math.max(0,Math.sin(beat));
    rig.root.position.z=-.08*progress;rig.root.position.y=.012+lift*.025;
    left.rotation.x=.12+.42*lift;left.userData.knee.rotation.x=.12+.25*lift;
    right.rotation.x=-.12;right.userData.knee.rotation.x=.10;
    rig.pelvis.rotation.y=Math.sin(beat*.5)*.09;rig.chest.rotation.z=Math.sin(beat*.5)*.05;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*.38;a.userData.elbow.rotation.x=.24;});
    break;
   }
   case "jazz-square":{
    const q=(progress*4)%4,phase=Math.floor(q),u=q-phase,e=u*u*(3-2*u);
    const poses=[[0,0],[.28,-.22],[-.18,-.22],[-.18,.22],[0,0]];
    const a=poses[phase],b=poses[phase+1];
    left.rotation.x=a[0]+(b[0]-a[0])*e;right.rotation.x=a[1]+(b[1]-a[1])*e;
    rig.pelvis.rotation.y=Math.sin(q*Math.PI/2)*.12;rig.root.rotation.y=Math.sin(q*Math.PI/2)*.06;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*.40;});
    break;
   }
   case "jazz-kick-ball-change":{
    const kick=Math.max(0,Math.sin(beat));
    left.rotation.x=-.08-.62*kick;left.userData.knee.rotation.x=.08+.18*kick;
    right.rotation.x=.06*Math.sin(beat);right.userData.knee.rotation.x=.10;
    rig.root.position.y=.012+.02*kick;rig.pelvis.rotation.y=Math.sin(beat)*.07;
    arms.forEach((a,i)=>{const sign=i===0?-1:1;a.rotation.z=sign*(.34+.16*kick);a.userData.elbow.rotation.x=.18;});
    break;
   }
   default:
    rig.root.position.y=Math.abs(wave)*.025;
    rig.pelvis.rotation.y=soft*.06;
    left.rotation.x=wave*.12;right.rotation.x=alt*.12;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.2+(i===0?wave:alt)*.22);});
  }
  if(id==="freeze"){
   // Freeze graphique bas : le groupe du modèle descend, seuls les os articulés pivotent.
   const hold=Math.max(0,Math.min(1,(progress-.06)/.24));
   const baseRootY=rig.base?.get(rig.root)?.p?.y||0;
   rig.root.position.y=baseRootY-.38*hold;
   rig.pelvis.rotation.x=.42*hold;
   rig.pelvis.rotation.z=-.18*hold;
   rig.spine.rotation.x=.82*hold;
   rig.chest.rotation.x=.34*hold;
   rig.chest.rotation.z=.18*hold;
   rig.head.rotation.x=-.48*hold;
   arms.forEach((a,i)=>{
    const side=i===0?-1:1;
    a.rotation.z=side*(.72+hold*.42);
    a.rotation.x=(i===0?1:-1)*.24*hold;
    a.userData.elbow.rotation.x=.95*hold;
    a.userData.elbow.rotation.z=side*.18*hold;
   });
   left.rotation.x=-.72*hold;right.rotation.x=.58*hold;
   left.rotation.z=-.18*hold;right.rotation.z=.22*hold;
   left.userData.knee.rotation.x=.88*hold;right.userData.knee.rotation.x=.76*hold;
   left.userData.ankle.rotation.x=-.26*hold;right.userData.ankle.rotation.x=.2*hold;
  }else if(id==="headspin"){
   rig.root.rotation.y=progress*Math.PI*6;
   rig.root.position.y=.12+Math.sin(progress*Math.PI*8)*.025;
   rig.chest.rotation.x=.35;rig.head.rotation.z=Math.sin(progress*Math.PI*8)*.12;
   arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.8;a.userData.elbow.rotation.x=.5;});
   left.rotation.x=.5;right.rotation.x=-.5;
  }
  if(activeStep?.category==="Portés & figures"){
   const label=(activeStep.name||"").toLowerCase();
   const partnerCount=Math.max(1,Number(activeStep.participantCount)||2);
   const role=index<partnerCount?index:-1;
   const phase=progress*Math.PI*2+(index%2)*Math.PI;
   if(label.includes("arche")){
    rig.chest.rotation.z=(index%2?-1:1)*(.35+Math.sin(phase)*.08);
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.9+Math.sin(phase)*.08);});
   }else if(label.includes("élévation")||label.includes("envol")||label.includes("suspension")){
    rig.root.position.y=.12+Math.sin(phase)*.09;
    rig.chest.rotation.x=Math.sin(phase)*.18;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.72+Math.sin(phase)*.12);});
   }else if(label.includes("rotation")){
    rig.root.rotation.y=phase*(index%2?-1:1);
    rig.arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.7;});
   }else if(label.includes("contrepoids")){
    rig.root.rotation.z=(index%2?-1:1)*(.22+Math.sin(phase)*.05);
    rig.pelvis.rotation.z=-rig.root.rotation.z*.5;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*.62;});
   }else if(label.includes("tableau")||label.includes("final")||label.includes("statue")){
    const accent=progress>.65?1:Math.sin(phase)*.08;
    rig.chest.rotation.z=(index%2?-1:1)*.22*accent;
    arms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.55+accent*.35);});
   }else if(label.includes("miroir")||label.includes("face à face")||label.includes("duo")){
    rig.root.rotation.y=(index%2?Math.PI:0)+Math.sin(phase)*.12;
    rig.chest.rotation.z=(index%2?-1:1)*Math.sin(phase)*.12;
   }
   if(role<0){rig.root.position.y=0;rig.arms.forEach(a=>a.rotation.z*=.25);}
  }
  const variant=activeStep?.motionVariant||"";
  const direction=Number(activeStep?.motionDirection)||0;
  if(variant==="avec bras ouverts")arms.forEach((a,i)=>{const side=i===0?-1:1;a.rotation.z=side*Math.max(.55,Math.abs(a.rotation.z));});
  if(variant==="avec changement de niveau"){
   const level=Math.max(0,Math.sin(progress*Math.PI*2));
   rig.root.position.y-=level*.055;
   rig.pelvis.rotation.x+=level*.10;
   left.userData.knee.rotation.x+=level*.16;
   right.userData.knee.rotation.x+=level*.16;
  }
  if(variant==="à gauche"||variant==="à droite"){
   rig.root.position.x+=direction*.12*Math.sin(progress*Math.PI);
   rig.pelvis.rotation.y+=direction*.06;
  }
  if(variant==="en déplacement"){
   rig.root.position.z+=-.12*Math.sin(progress*Math.PI);
  }
  const customFootwork=["running-man","top-rock","v-step","bounce","afro-rebond"].includes(id);
  if(!customFootwork)arms.forEach((a,i)=>{const side=i===0?-1:1,phase=i===0?wave:alt;a.rotation.x+=Math.sin(beat+index*.2+i*Math.PI)*.22;a.rotation.y+=Math.cos(beat*.5+i*Math.PI)*.09;a.rotation.z+=side*(.08+phase*.16);a.userData.elbow.rotation.x=.18+Math.max(0,phase)*.62;a.userData.elbow.rotation.z=side*(.045+Math.abs(phase)*.09);a.userData.hand.rotation.x=Math.sin(beat+i*Math.PI)*.16;a.userData.hand.rotation.z=side*Math.sin(beat*.5+i)*.08;});
  // Interpolation douce des articulations : évite les changements brusques entre deux pas.
  const blend=1; // Pose calculée directement depuis le temps musical : lecture déterministe, sans retard cumulatif.
  poseNodes.forEach((node,i)=>{const old=previousPose[i];node.position.lerp(old.position,1-blend);node.rotation.set(old.rotation.x+(node.rotation.x-old.rotation.x)*blend,old.rotation.y+(node.rotation.y-old.rotation.y)*blend,old.rotation.z+(node.rotation.z-old.rotation.z)*blend);});
 });
}
function setView(v){state.view=v;$("studioStage2D").classList.toggle("hidden",v!=="2d");$("studioStage3D").classList.toggle("hidden",v!=="3d");$("studio2D").className=v==="2d"?"primary-button":"secondary-button";$("studio3D").className=v==="3d"?"primary-button":"secondary-button";$("studioViewHelp").textContent=v==="2d"?"Déplace les personnages sur la scène.":"Aperçu 3D des personnages et formations.";if(v==="3d"){state.last3DWidth=0;state.last3DHeight=0;if(state.renderer&&!state.webglLost)state.renderLoop?.();else if(!state.renderer)init3D();}}
const BASE_STEPS=[
{id:"step-touch",name:"Step-touch",category:"Débutants",level:"Débutant",duration:4,description:"Pas de côté puis rassemble le pied.",move:[.08,0],symbol:"↔"},
{id:"marche-rythmee",name:"Marche rythmée",category:"Débutants",level:"Débutant",duration:4,description:"Marche sur place en suivant le rythme.",move:[0,0],symbol:"⇅"},
{id:"pas-chasse",name:"Pas chassé",category:"Débutants",level:"Débutant",duration:4,description:"Un pied chasse l’autre sur le côté.",move:[.12,0],symbol:"⇢"},
{id:"pas-cote",name:"Pas de côté",category:"Débutants",level:"Débutant",duration:4,description:"Déplace le poids du corps d’un côté à l’autre.",move:[.1,0],symbol:"↔"},
{id:"bounce",name:"Bounce",category:"Hip-hop / Street",level:"Débutant",duration:4,description:"Petite flexion et extension des genoux sur le tempo.",move:[0,0],symbol:"↕"},
{id:"running-man",name:"Running man",category:"Hip-hop / Street",level:"Intermédiaire",duration:4,description:"Alterner les jambes avec un mouvement de course sur place.",move:[0,-.04],symbol:"🏃"},
 {id:"v-step",name:"V-Step",category:"Hip-hop / Street",level:"Débutant",duration:4,description:"Déplacement des pieds en dessinant un V au sol.",move:[.08,0],symbol:"V"},
 {id:"top-rock",name:"Top Rock",category:"Hip-hop / Street",level:"Débutant",duration:4,description:"Pas debout de hip-hop avec changements d’appuis et déplacements.",move:[.08,0],symbol:"↔"},
 {id:"patty-duck",name:"Patty Duck",category:"Hip-hop / Street",level:"À préciser",duration:4,description:"Pas ajouté à la bibliothèque ; le mouvement exact sera ajusté avec ta démonstration.",move:[0,0],symbol:"✦"},
 {id:"bart-simpson",name:"Bart Simpson",category:"Hip-hop / Street",level:"Débutant",duration:4,description:"Pas latéral, genoux orientés dans le sens du pas et bras qui balaient en sens opposé.",move:[.04,0],symbol:"↔"},
 {id:"cabbage-patch",name:"Cabbage Patch",category:"Hip-hop / Street",level:"Débutant",duration:4,description:"Poings en cercle devant le torse, inclinaison du buste et petits pas latéraux.",move:[0,0],symbol:"⟳"},
{id:"heel-toe",name:"Heel-toe",category:"Hip-hop / Street",level:"Intermédiaire",duration:4,description:"Jouer avec le talon et la pointe pour pivoter les appuis.",move:[.04,0],symbol:"⟲"},
{id:"body-wave",name:"Body wave",category:"Hip-hop / Street",level:"Intermédiaire",duration:4,description:"Faire circuler une ondulation du haut vers le bas du corps.",move:[0,0],symbol:"〰"},
{id:"pas-glisse",name:"Pas glissé",category:"Moderne / Lyrical",level:"Débutant",duration:4,description:"Glisser un pied et transférer le poids en douceur.",move:[.12,-.03],symbol:"➝"},
{id:"pivot",name:"Pivot",category:"Moderne / Lyrical",level:"Intermédiaire",duration:2,description:"Tourner sur un appui en gardant l’équilibre.",move:[0,0],symbol:"⟳"},
{id:"tour",name:"Tour simple",category:"Moderne / Lyrical",level:"Intermédiaire",duration:4,description:"Préparer, tourner puis stabiliser la réception.",move:[0,0],symbol:"↻"},
{id:"ondulation",name:"Ondulation",category:"Moderne / Lyrical",level:"Débutant",duration:4,description:"Mouvement fluide et continu du buste.",move:[0,0],symbol:"〰"},
{id:"afro-rebond",name:"Rebond afro",category:"Afro",level:"Débutant",duration:4,description:"Rebondir souplement dans les jambes en gardant le rythme.",move:[0,.03],symbol:"⬆"},
{id:"afro-lateral",name:"Déplacement latéral afro",category:"Afro",level:"Intermédiaire",duration:4,description:"Déplacement de côté avec transfert d’appuis.",move:[.12,0],symbol:"⇢"},
{id:"epaule",name:"Jeu d’épaules",category:"Afro",level:"Débutant",duration:4,description:"Alterner les épaules en rythme.",move:[0,0],symbol:"↕"},
{id:"kpop-sync",name:"Pas synchronisé",category:"K-pop",level:"Débutant",duration:4,description:"Répéter une combinaison simple et précise à l’unisson.",move:[0,-.08],symbol:"✦"},
{id:"kpop-arms",name:"Gestes des bras",category:"K-pop",level:"Débutant",duration:4,description:"Enchaîner des positions de bras nettes sur les temps.",move:[0,0],symbol:"✧"},
{id:"ballet-plie",name:"Plié",category:"Classique",level:"Intermédiaire",duration:4,description:"Fléchir les genoux dans l’axe des pieds, buste vertical, puis remonter.",move:[0,0],symbol:"⌄"},
{id:"ballet-tendu",name:"Battement tendu",category:"Classique",level:"Intermédiaire",duration:4,description:"Allonger une jambe au sol jusqu’à la pointe, puis refermer avec contrôle.",move:[0,0],symbol:"➝"},
{id:"ballet-releve",name:"Relevé",category:"Classique",level:"Intermédiaire",duration:4,description:"Monter sur demi-pointes en gardant l’axe et redescendre.",move:[0,0],symbol:"↑"},
{id:"ballet-arabesque",name:"Préparation arabesque",category:"Classique",level:"Intermédiaire",duration:4,description:"Allonger une jambe vers l’arrière et incliner légèrement le buste en opposition.",move:[0,0],symbol:"⌁"},
{id:"ballet-pas-de-bourree",name:"Pas de bourrée",category:"Classique",level:"Intermédiaire",duration:4,description:"Enchaîner trois petits transferts d’appuis avec précision.",move:[0,0],symbol:"⋯"},
{id:"dancehall-skank",name:"Skank",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Alterner les appuis avec une flexion souple et un balancement naturel des bras.",move:[0,0],symbol:"↔"},
{id:"dancehall-dutty",name:"Dutty wine – préparation",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Préparer un groove circulaire du buste et des épaules, amplitude modérée.",move:[0,0],symbol:"⟳"},
{id:"dancehall-bogle",name:"Bogle groove",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Alterner les transferts de poids et les accents du haut du corps.",move:[0,0],symbol:"✦"},
{id:"dancehall-wine",name:"Waistline groove",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Dessiner un mouvement circulaire contrôlé du bassin en gardant les appuis stables.",move:[0,0],symbol:"⟳"},
{id:"break-six-step",name:"Six-step",category:"Breakdance",level:"Intermédiaire",duration:4,description:"Enchaîner six appuis circulaires au sol ; nécessite une animation au sol dédiée.",move:[0,0],symbol:"↻"},
{id:"break-coffee",name:"Coffee grinder – préparation",category:"Breakdance",level:"Intermédiaire",duration:4,description:"Préparer un passage bas avec transfert d’appui ; version sans rotation complète.",move:[0,0],symbol:"↻"},
{id:"jazz-grapevine",name:"Grapevine",category:"Modern jazz",level:"Intermédiaire",duration:4,description:"Pas de côté, croisé derrière, pas de côté puis rassemblement.",move:[0,0],symbol:"⇢"},
{id:"ballet-echappe",name:"Échappé",category:"Classique",level:"Intermédiaire",duration:4,description:"Ouvrir les pieds depuis une position fermée puis refermer en contrôle.",move:[0,0],symbol:"✧"},
{id:"ballet-developpe",name:"Développé",category:"Classique",level:"Avancé",duration:4,description:"Déplier progressivement la jambe en maintenant l’alignement.",move:[0,0],symbol:"⌁"},
{id:"dancehall-rockaway",name:"Rockaway",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Balancer le poids du corps d’un côté à l’autre avec rebond et accent du bassin.",move:[0,0],symbol:"↔"},
{id:"dancehall-gully-creep",name:"Gully creep – base",category:"Dancehall",level:"Intermédiaire",duration:4,description:"Avancer en petits pas contrôlés avec flexion souple et groove du haut du corps.",move:[0,0],symbol:"⇢"},
{id:"jazz-square",name:"Jazz square",category:"Modern jazz",level:"Débutant",duration:4,description:"Croiser devant, reculer, ouvrir sur le côté puis avancer pour retrouver l’axe.",move:[0,0],symbol:"□"},
{id:"jazz-kick-ball-change",name:"Kick-ball-change",category:"Modern jazz",level:"Intermédiaire",duration:4,description:"Petit kick, transfert rapide sur la plante du pied puis changement d’appui.",move:[0,0],symbol:"⌁"}
];

const EXTRA_STYLE_STEPS=(()=>{
 const variants=[
  {label:"à gauche",desc:"Déplacement orienté vers la gauche.",sign:-1},
  {label:"à droite",desc:"Déplacement orienté vers la droite.",sign:1},
  {label:"avec bras ouverts",desc:"Accentue le mouvement avec les bras ouverts.",sign:0},
  {label:"avec changement de niveau",desc:"Ajoute une flexion puis une remontée contrôlée.",sign:0},
  {label:"en déplacement",desc:"Réalise le pas en avançant légèrement.",sign:0}
 ];
 const packs={
 "Débutants":[
  ["step-touch","Step-touch","Rassembler le pied après un pas latéral.",[.08,0],"Débutant"],
  ["marche-rythmee","Marche rythmée","Marcher en alternant les appuis.",[0,0],"Débutant"],
  ["pas-chasse","Pas chassé","Enchaîner deux appuis glissés sur le côté.",[.12,0],"Débutant"],
  ["pas-cote","Pas de côté","Transférer le poids d'un pied vers l'autre.",[.1,0],"Débutant"],
  ["bounce","Rebond doux","Fléchir puis étendre les genoux sur le tempo.",[0,0],"Débutant"],
  ["v-step","V-step","Ouvrir puis refermer les pieds en dessinant un V.",[.08,0],"Débutant"],
  ["heel-toe","Talon-pointe","Alterner talon et pointe pour orienter le pied.",[.04,0],"Débutant"],
  ["pivot","Demi-tour contrôlé","Pivoter sur un appui puis retrouver l'équilibre.",[0,0],"Intermédiaire"],
  ["pas-glisse","Glissé latéral","Faire glisser le pied sans perdre l'axe.",[.1,0],"Débutant"],
  ["ondulation","Ondulation douce","Faire voyager le mouvement dans le buste.",[0,0],"Débutant"],
  ["epaule","Épaules alternées","Marquer le rythme avec les épaules.",[0,0],"Débutant"],
  ["top-rock","Pas croisé","Croiser puis décroiser les appuis.",[.06,0],"Intermédiaire"],
  ["kpop-arms","Bras en diagonale","Placer les bras dans des lignes nettes.",[0,0],"Débutant"],
  ["afro-rebond","Rebond alterné","Marquer le rythme avec un rebond souple.",[0,.02],"Débutant"],
  ["tour","Tour simple","Préparer, tourner puis stabiliser.",[0,0],"Intermédiaire"],
  ["body-wave","Vague du buste","Enchaîner une ondulation du torse.",[0,0],"Intermédiaire"],
  ["marche-rythmee","Marche en diagonale","Marcher en changeant légèrement de direction.",[.05,-.03],"Débutant"],
  ["pas-chasse","Chassé-retour","Faire un chassé puis revenir au point de départ.",[.1,0],"Débutant"],
  ["bounce","Rebond latéral","Combiner rebond et transfert de poids.",[.04,0],"Débutant"],
  ["step-touch","Step-touch croisé","Ajouter un léger croisé au rassemblement.",[.07,0],"Débutant"]
 ],
 "Hip-hop / Street":[
  ["top-rock","Top rock","Pas debout avec changements d'appuis.",[.08,0],"Débutant"],
  ["running-man","Running man","Alterner les jambes comme une course sur place.",[0,-.03],"Intermédiaire"],
  ["cabbage-patch","Cabbage patch","Dessiner des cercles avec les bras.",[0,0],"Débutant"],
  ["bart-simpson","Bart Simpson","Associer un déplacement et un geste des bras.",[.04,0],"Débutant"],
  ["heel-toe","Heel-toe","Pivoter les appuis avec talon et pointe.",[.04,0],"Intermédiaire"],
  ["body-wave","Body wave","Faire circuler une vague dans le corps.",[0,0],"Intermédiaire"],
  ["bounce","Bounce","Marquer le beat avec une flexion rythmique.",[0,0],"Débutant"],
  ["v-step","V-step","Ouvrir et fermer les pieds en V.",[.08,0],"Débutant"],
  ["pas-cote","Brooklyn step","Déplacer le poids avec une attitude relâchée.",[.08,0],"Intermédiaire"],
  ["patty-duck","Party groove","Combiner rebond et accent des épaules.",[0,0],"Débutant"],
  ["running-man","Shuffle step","Alterner glissé et levée de genou.",[.02,0],"Intermédiaire"],
  ["top-rock","Cross step","Croiser et ouvrir les appuis.",[.06,0],"Débutant"],
  ["epaule","Shoulder pop","Marquer des accents rapides d'épaules.",[0,0],"Débutant"],
  ["kpop-arms","Arm wave","Enchaîner une vague des bras.",[0,0],"Intermédiaire"],
  ["pivot","Brooklyn pivot","Ajouter un pivot à un pas debout.",[.02,0],"Intermédiaire"],
  ["pas-chasse","Side groove","Chasser latéralement sur le rythme.",[.1,0],"Débutant"],
  ["bounce","Criss-cross","Croiser et décroiser les pieds avec rebond.",[.04,0],"Intermédiaire"],
  ["body-wave","Chest pop","Marquer une contraction puis relâcher le buste.",[0,0],"Intermédiaire"],
  ["cabbage-patch","Reel arms","Faire tourner les bras avec un rebond.",[0,0],"Débutant"],
  ["heel-toe","Toe pivot","Pivoter sur les pointes puis reposer les talons.",[.03,0],"Intermédiaire"]
 ],
 "Moderne / Lyrical":[
  ["pas-glisse","Glissé","Déplacer le pied en douceur.",[.12,-.02],"Débutant"],
  ["ondulation","Contraction-release","Contracter puis relâcher le buste.",[0,0],"Intermédiaire"],
  ["pivot","Pivot en dedans","Tourner en contrôlant l'axe.",[0,0],"Intermédiaire"],
  ["tour","Tour déboulé","Enchaîner une rotation préparée.",[0,0],"Intermédiaire"],
  ["body-wave","Body wave","Laisser passer une vague du bassin au torse.",[0,0],"Intermédiaire"],
  ["pas-chasse","Chassé fluide","Glisser d'un appui vers l'autre.",[.12,0],"Débutant"],
  ["step-touch","Pas lié","Lier deux appuis sans rupture.",[.08,0],"Débutant"],
  ["marche-rythmee","Marche expressive","Marcher avec une intention et un regard.",[.04,0],"Débutant"],
  ["epaule","Inclinaison du buste","Incliner le haut du corps avec contrôle.",[0,0],"Débutant"],
  ["pivot","Demi-pivot","Effectuer une demi-rotation stable.",[0,0],"Débutant"],
  ["tour","Tour en attitude","Tourner en gardant une jambe en attitude.",[0,0],"Avancé"],
  ["pas-cote","Déplacement courbe","Suivre une trajectoire arrondie.",[.08,.03],"Débutant"],
  ["ondulation","Onde des bras","Faire voyager une ondulation dans les bras.",[0,0],"Intermédiaire"],
  ["body-wave","Vague descendante","Faire descendre une vague dans le torse.",[0,0],"Intermédiaire"],
  ["pas-glisse","Glissé en diagonale","Glisser en diagonale avec fluidité.",[.08,-.05],"Intermédiaire"],
  ["tour","Tour soutenu","Préparer et terminer une rotation en équilibre.",[0,0],"Intermédiaire"],
  ["pas-chasse","Chassé en courbe","Décrire une courbe avec des pas chassés.",[.1,.03],"Intermédiaire"],
  ["pivot","Pivot avec ouverture","Pivoter puis ouvrir les bras.",[0,0],"Intermédiaire"],
  ["ondulation","Vague latérale","Faire voyager l'ondulation d'un côté à l'autre.",[0,0],"Débutant"],
  ["step-touch","Pas suspendu","Marquer une suspension avant de rassembler.",[.06,0],"Débutant"]
 ],
 "Afro":[
  ["afro-rebond","Rebond afro","Rebondir souplement dans les jambes.",[0,.03],"Débutant"],
  ["afro-lateral","Déplacement latéral","Transférer le poids de côté en rythme.",[.12,0],"Débutant"],
  ["epaule","Jeu d'épaules","Alterner les accents d'épaules.",[0,0],"Débutant"],
  ["bounce","Bounce bas","Garder un rebond souple et ancré.",[0,0],"Débutant"],
  ["pas-cote","Pas latéral ancré","Déplacer le bassin avec les appuis.",[.1,0],"Débutant"],
  ["top-rock","Cross step afro","Croiser puis ouvrir les pieds.",[.06,0],"Intermédiaire"],
  ["running-man","Skank step","Alterner les jambes avec un rebond.",[0,.02],"Intermédiaire"],
  ["cabbage-patch","Cercles de bras","Dessiner des cercles avec les bras.",[0,0],"Débutant"],
  ["body-wave","Vague du torse","Faire circuler une vague dans le buste.",[0,0],"Intermédiaire"],
  ["heel-toe","Talon-pointe afro","Alterner les appuis talon-pointe.",[.04,0],"Débutant"],
  ["pas-chasse","Chassé rebondi","Faire un chassé avec un rebond régulier.",[.1,0],"Débutant"],
  ["v-step","Ouverture en V","Ouvrir et refermer les appuis.",[.08,0],"Débutant"],
  ["patty-duck","Pas festif","Associer rebond et mouvement des bras.",[0,0],"Débutant"],
  ["afro-lateral","Pas croisé latéral","Croiser puis déplacer le poids de côté.",[.1,0],"Intermédiaire"],
  ["epaule","Épaule alternée rapide","Alterner des accents courts d'épaules.",[0,0],"Intermédiaire"],
  ["afro-rebond","Rebond en diagonale","Rebondir en avançant légèrement.",[.02,-.04],"Débutant"],
  ["pas-glisse","Glissé afro","Glisser le pied en gardant le rebond.",[.1,0],"Intermédiaire"],
  ["pivot","Pivot ancré","Pivoter sans perdre les appuis.",[0,0],"Intermédiaire"],
  ["marche-rythmee","Marche syncopée","Décaler les accents dans la marche.",[.03,0],"Débutant"],
  ["bounce","Double rebond","Marquer deux rebonds sur la mesure.",[0,0],"Débutant"]
 ],
 "K-pop":[
  ["kpop-sync","Pas synchronisé","Répéter des appuis précis sur les temps.",[0,-.06],"Débutant"],
  ["kpop-arms","Gestes angulaires","Enchaîner des positions de bras nettes.",[0,0],"Débutant"],
  ["step-touch","Step-touch net","Réaliser un pas latéral précis.",[.08,0],"Débutant"],
  ["v-step","V-step synchro","Ouvrir et fermer les pieds ensemble.",[.08,0],"Débutant"],
  ["running-man","Knee lift","Alterner les genoux sur le beat.",[0,-.03],"Intermédiaire"],
  ["pivot","Pivot précis","Tourner puis s'arrêter sur un accent.",[0,0],"Intermédiaire"],
  ["body-wave","Wave isolée","Faire passer une vague dans le torse.",[0,0],"Intermédiaire"],
  ["epaule","Shoulder hit","Marquer un accent d'épaule net.",[0,0],"Débutant"],
  ["top-rock","Cross step synchro","Croiser les appuis sur le temps.",[.06,0],"Débutant"],
  ["pas-chasse","Chassé formation","Déplacer les appuis latéralement.",[.1,0],"Débutant"],
  ["cabbage-patch","Arm circles","Dessiner un cercle précis avec les bras.",[0,0],"Intermédiaire"],
  ["heel-toe","Heel-toe pop","Alterner talon-pointe avec accents.",[.03,0],"Intermédiaire"],
  ["bounce","Bounce synchro","Marquer un rebond commun sur le beat.",[0,0],"Débutant"],
  ["pas-cote","Side hit","Déplacer le poids avec un arrêt net.",[.08,0],"Débutant"],
  ["tour","Turn and pose","Tourner puis finir sur une pose stable.",[0,0],"Intermédiaire"],
  ["ondulation","Body roll","Enchaîner une ondulation contrôlée.",[0,0],"Intermédiaire"],
  ["marche-rythmee","Marches en formation","Avancer avec des pas synchronisés.",[0,-.05],"Débutant"],
  ["bart-simpson","Pointing arms","Placer les bras en diagonale sur les accents.",[.02,0],"Débutant"],
  ["afro-rebond","Bounce accentué","Ajouter un rebond sur les accents musicaux.",[0,0],"Débutant"],
  ["pas-glisse","Slide synchro","Glisser puis bloquer sur le temps.",[.1,0],"Intermédiaire"]
 ]
 };
 const result=[];
 Object.entries(packs).forEach(([category,templates],catIndex)=>{
  const existing=BASE_STEPS.filter(s=>s.category===category).length;
  let needed=Math.max(0,100-existing),made=0;
  templates.forEach((tpl,ti)=>{
   variants.forEach((variant,vi)=>{
    if(made>=needed)return;
    const [motionKey,label,description,move,level]=tpl;
    const id="extra-"+catIndex+"-"+ti+"-"+vi;
    const dir=variant.sign;
    const adjusted=[dir?Math.abs(move[0])*dir:move[0],variant.label==="en déplacement"?(move[1]||-.025):move[1]];
    result.push({id,name:label+" — "+variant.label,category,level,duration:4,description:description+" "+variant.desc,move:adjusted,symbol:["↔","↕","⟳","〰","✦"][vi],motionKey,motionVariant:variant.label,motionDirection:dir});
    made++;
   });
  });
 });
 return result;
})();
BASE_STEPS.push(...EXTRA_STYLE_STEPS);



const DANCE_STYLE_REFERENCES={
 "Débutants":{title:"Bases de danse — pas simples et transferts d’appui",url:"https://www.youtube.com/watch?v=DiVI-T17nL0",note:"Step-touch : transfert latéral, touch sans transfert de poids et rebond souple."},
 "Hip-hop / Street":{title:"Dictionnaire de pas Hip-hop — fondations et grooves",url:"https://dancedeets.com/tutorials/isaacatap-hip-hop-dance-tutorials",note:"Comparer séparément les appuis, rebonds, isolations du buste et trajectoires des bras."},
 "Moderne / Lyrical":{title:"Technique contemporaine et lyrical — fluidité, tours et extensions",url:"https://www.youtube.com/watch?v=QmA4DZC_qwY",note:"Observer la préparation, le transfert d’appui, la continuité du mouvement et la réception des tours."},
 "Afro":{title:"Afro dance — pas de plusieurs styles et travail du corps",url:"https://www.notbroken.io/videos/four-afro-dance-moves-izzy-odigie/",note:"Distinguer les grooves, les rebonds, le jeu des genoux, les déplacements et les mouvements du haut du corps."},
 "K-pop":{title:"K-pop — bases de footwork et précision des bras",url:"https://www.youtube.com/watch?v=Cn3S2qomEcE",note:"Travailler les angles nets, les changements d’appuis, les arrêts précis et la synchronisation."}
};
const DANCE_STEP_REFERENCES={
 "step-touch":{url:"https://www.youtube.com/watch?v=DiVI-T17nL0",note:"Pas latéral puis touch sans transférer le poids sur le pied qui touche."},
 "marche-rythmee":{url:"https://www.youtube.com/results?search_query=beginner+dance+marching+in+place+rhythm+tutorial",note:"Alternance droite-gauche, déroulé du pied et balancement opposé des bras."},
 "pas-chasse":{url:"https://www.youtube.com/watch?v=CGqHTqIGqLI",note:"Séquence côté-rapproche-côté, avec transfert du poids à chaque appui."},
 "pas-cote":{url:"https://www.youtube.com/watch?v=DiVI-T17nL0",note:"Déplacement latéral, fermeture contrôlée et changement d’appui."},
 "bounce":{url:"https://www.youtube.com/watch?v=4BRd2E8vBic",note:"Groove bas du corps : flexion-extension rythmique et rebond continu, sans saut forcé."},
 "running-man":{url:"https://www.youtube.com/watch?v=egOxJWE6c14&t=593s",note:"Alternance genou levé et pied qui recule, avec coordination des bras opposés."},
 "v-step":{url:"https://www.youtube.com/watch?v=nHUpmmHRZr8&t=602s",note:"Ouvrir les pieds en V puis les refermer, en gardant le rythme et l’équilibre."},
 "top-rock":{url:"https://www.youtube.com/results?search_query=breaking+toprock+basic+steps+tutorial",note:"Jeu de pas debout, croisements et changements de direction avant le passage au sol."},
 "patty-duck":{url:"https://www.youtube.com/results?search_query=hip+hop+party+duke+patty+duke+dance+step+tutorial",note:"Nom à confirmer : les références trouvées emploient aussi « Patty Duke » ou « Party Duke »."},
 "bart-simpson":{url:"https://www.youtube.com/results?search_query=Bart+Simpson+hip+hop+dance+step+tutorial",note:"Isoler le motif des bras et le transfert des appuis ; la forme exacte varie selon les versions."},
 "cabbage-patch":{url:"https://www.youtube.com/watch?v=egOxJWE6c14&t=232s",note:"Cercles des bras associés à un transfert de poids et à un rebond régulier."},
 "heel-toe":{url:"https://www.youtube.com/results?search_query=hip+hop+heel+toe+footwork+tutorial",note:"Alterner talon et pointe, pivoter les appuis et coordonner les deux pieds."},
 "body-wave":{url:"https://www.youtube.com/results?search_query=hip+hop+body+wave+isolation+tutorial",note:"Onde séquentielle du torse : poitrine, abdomen, bassin, avec contrôle des articulations."},
 "pas-glisse":{url:"https://www.youtube.com/watch?v=L-2oXNe5Nwc",note:"Glisser un pied pendant que l’autre porte le poids, puis inverser sans à-coup."},
 "pivot":{url:"https://www.youtube.com/watch?v=QmA4DZC_qwY",note:"Préparer l’axe, transférer le poids, tourner sur l’appui puis stabiliser la sortie."},
 "tour":{url:"https://www.youtube.com/watch?v=QmA4DZC_qwY",note:"Préparation, impulsion contrôlée, rotation et réception équilibrée."},
 "ondulation":{url:"https://www.youtube.com/watch?v=uaV1yiy0UAY",note:"Laisser le mouvement circuler du bassin au buste puis aux épaules, avec une continuité fluide."},
 "afro-rebond":{url:"https://www.notbroken.io/videos/four-afro-dance-moves-izzy-odigie/",note:"Observer les rebonds et variations de jambes, en conservant le groove du bassin et du torse."},
 "afro-lateral":{url:"https://www.notbroken.io/videos/four-afro-dance-moves-izzy-odigie/",note:"Déplacements latéraux et diagonaux, transfert de poids et coordination bras-jambes."},
 "epaule":{url:"https://www.notbroken.io/videos/five-easy-afro-dance-moves-beginners/",note:"Isolations des épaules et du thorax, coordonnées avec les pas et le rythme."},
 "kpop-sync":{url:"https://www.youtube.com/watch?v=TZA5ajIjxFk",note:"Observer les comptes, les accents, les arrêts et la précision collective des positions."},
 "kpop-arms":{url:"https://www.youtube.com/watch?v=GV-3luZoyck",note:"Positions à angles nets, mouvements de poignets, bras ondulés et transitions propres."}
};
function renderStepLibrary(){
 const root=$("studioStepLibrary");if(!root)return;
 const filter=$("studioStepCategory")?.value||"Tous";
 root.innerHTML="";
 const counts={};BASE_STEPS.forEach(step=>counts[step.category]=(counts[step.category]||0)+1);
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 const count=document.createElement("p");count.className="status-message";
 count.textContent=(filter==="Tous"?total:counts[filter]||0)+" pas de danse avec animation 3D";
 root.appendChild(count);
 BASE_STEPS.filter(step=>filter==="Tous"||step.category===filter).forEach(step=>{
  const card=document.createElement("article");card.className="studio-step-card";
  const preview=document.createElement("div");preview.className="studio-step-preview";preview.textContent=step.symbol;preview.title="Aperçu du mouvement 3D";
  const info=document.createElement("div");info.className="studio-step-info";
  const name=document.createElement("strong");name.textContent=step.name;
  const meta=document.createElement("small");meta.textContent=step.category+" · "+step.level+" · "+step.duration+" s";
  const desc=document.createElement("p");desc.textContent=step.description;
  const motion=document.createElement("small");motion.className="studio-step-motion-status";motion.textContent="Animation articulée : jambes, bras, buste et appuis";
  info.append(name,meta,desc,motion);
  const actions=document.createElement("div");actions.className="studio-step-actions";
  const demo=document.createElement("button");demo.type="button";demo.className="secondary-button";demo.textContent="Aperçu 3D";
  demo.addEventListener("click",async()=>{await init3D();const audio=$("studioAudio");if(audio)audio.pause();const temporary={id:"preview-"+crypto.randomUUID(),baseId:step.id,motionKey:step.id,name:step.name,category:step.category,startTime:Number(audio?.currentTime)||0,duration:step.duration};state.steps=state.steps.filter(item=>!String(item.id).startsWith("preview-"));state.steps.push(temporary);if(audio)audio.currentTime=temporary.startTime;setView("3d");state.previewing=true;state.previewStartTime=temporary.startTime;state.previewStartedAt=performance.now();status("Aperçu 3D : "+step.name+".");window.setTimeout(()=>{state.steps=state.steps.filter(item=>item.id!==temporary.id);state.previewing=false;},step.duration*1000);});
  const duration=document.createElement("input");duration.type="number";duration.min="1";duration.max="30";duration.step="1";duration.value=step.duration;duration.className="studio-step-duration";duration.setAttribute("aria-label","Durée en secondes pour "+step.name);
  const add=document.createElement("button");add.type="button";add.className="primary-button";add.textContent="Ajouter à la chorégraphie";add.disabled=!state.editable;add.addEventListener("click",()=>addBaseStep(step,duration.value));
  actions.append(demo,duration,add);card.append(preview,info,actions);root.appendChild(card);
 });
 if(!root.children.length)root.textContent="Aucun pas dans cette catégorie.";
}
function addBaseStep(step,durationValue=step.duration,participantCountValue=null){
 if(!state.editable){status("Le mode création n'est pas actif.",true);return;}
 const audio=$("studioAudio");
 const current=Number(audio?.currentTime)||0;
 const previousEnd=state.steps.reduce((end,item)=>Math.max(end,Number(item.startTime||0)+Number(item.duration||0)),0);
 const start=(audio?.paused&&state.steps.length)?Math.max(current,previousEnd):current;
 const duration=Math.max(1,Math.min(30,Number(durationValue)||4));
 const startPositions=state.dancers.map(d=>({id:d.id,x:d.x,y:d.y}));
 const endPositions=state.dancers.map(d=>({id:d.id,x:Math.max(.05,Math.min(.95,d.x+(step.move?.[0]||0))),y:Math.max(.08,Math.min(.92,d.y+(step.move?.[1]||0)))}));
 const participantCount=step.category==="Portés & figures"?Math.max(2,Math.min(state.dancers.length||2,Number(participantCountValue)||2)):null;
 const stepItem={id:crypto.randomUUID(),baseId:step.id,motionKey:step.motionKey||step.id,name:step.name,category:step.category,level:step.level,description:step.description,startTime:start,duration,...(participantCount?{participantCount}: {})};
 state.steps.push(stepItem);
 renderAddedSteps();
 if(state.dancers.length){
  if(step.motionKey==="domino-wave"){
   const sorted=[...state.dancers].sort((a,b)=>a.y-b.y);
   const rows=[];sorted.forEach(d=>{let row=rows.find(r=>Math.abs(r[0].y-d.y)<.13);if(!row){row=[];rows.push(row);}row.push(d);});
   const snapshots=[...startPositions.map(p=>({...p}))];
   state.frames.push({time:start,stepId:stepItem.id,positions:snapshots.map(x=>({...x}))});
   let eventIndex=0;
   rows.forEach((row,rowIndex)=>{
    const ordered=row.slice().sort((a,b)=>rowIndex%2===0?a.x-b.x:b.x-a.x);
    ordered.forEach((d,orderIndex)=>{
     const p=snapshots.find(x=>x.id===d.id);if(!p)return;
     const direction=rowIndex%2===0?1:-1;
     p.x=Math.max(.05,Math.min(.95,p.x+direction*.012));
     const eventTime=start+((++eventIndex)/(Math.max(1,state.dancers.length)))*duration*.8;
     state.frames.push({time:eventTime,stepId:stepItem.id,positions:snapshots.map(x=>({...x}))});
    });
   });
   state.frames.push({time:start+duration,stepId:stepItem.id,positions:snapshots.map(x=>({...x}))});
  }else{
   state.frames.push({time:start,stepId:stepItem.id,positions:startPositions},{time:start+duration,stepId:stepItem.id,positions:endPositions});
  }
  state.frames.sort((a,b)=>a.time-b.time);
  endPositions.forEach(p=>{const d=state.dancers.find(x=>x.id===p.id);if(d){d.x=p.x;d.y=p.y;}});
  drawDancers();renderFrames();
 }
 
 status(step.name+" ajouté à la séquence à "+timeLabel(start)+". "+(state.dancers.length?"Le mouvement sera joué par les personnages.":"Le pas est enregistré : ajoute des danseurs pour le voir exécuté.")+" Pense à enregistrer.");
}
function renderAddedSteps(){
 const root=$("studioAddedSteps");if(!root)return;root.innerHTML="";
 if(!state.steps.length){root.textContent="Aucun pas ajouté pour le moment.";return;}
 state.steps.slice().sort((a,b)=>a.startTime-b.startTime).forEach((step,index)=>{
  const row=document.createElement("div");row.className="studio-added-step";
  const label=document.createElement("button");label.type="button";label.className="studio-added-step-open";label.textContent=(index+1)+". "+step.name+" · "+timeLabel(step.startTime)+" · "+step.duration+" s";label.addEventListener("click",()=>{if($("studioAudio").src)$("studioAudio").currentTime=step.startTime;});
  const remove=document.createElement("button");remove.type="button";remove.className="secondary-button";remove.textContent="Retirer";remove.disabled=!state.editable;remove.addEventListener("click",()=>{state.steps=state.steps.filter(x=>x.id!==step.id);state.frames=state.frames.filter(f=>f.stepId!==step.id);renderAddedSteps();renderFrames();status("Pas retiré de la chorégraphie.");});
  row.append(label,remove);root.appendChild(row);
 });
}
function parseDescription(){if(!state.editable)return;const text=$("studioPrompt").value.trim().toLowerCase();if(!text){$("studioPromptStatus").textContent="Décris les mouvements à créer.";return;}if(!state.dancers.length){$("studioPromptStatus").textContent="Ajoute d'abord des personnages.";return;}const start=Number($("studioAudio").currentTime)||0,selected=state.dancers;const actions=[];if(/avance|avancent|avancer/.test(text))actions.push({x:0,y:-.18});if(/recule|reculent|reculer/.test(text))actions.push({x:0,y:.18});if(/gauche/.test(text))actions.push({x:-.2,y:0});if(/droite/.test(text))actions.push({x:.2,y:0});if(/tourne|tournent|rotation/.test(text))actions.push({x:.12,y:-.12});if(/claque|claquant|doigt/.test(text))actions.push({x:0,y:0});if(/bras lev|lèvent les bras|leve les bras/.test(text))actions.push({x:0,y:0});if(!actions.length){$("studioPromptStatus").textContent="Je n'ai pas reconnu de déplacement simple. Essaie : avance, recule, gauche, droite ou tourne.";return;}let offset=0;actions.forEach((a,index)=>{selected.forEach(d=>{d.x=Math.max(.05,Math.min(.95,d.x+a.x));d.y=Math.max(.08,Math.min(.92,d.y+a.y));});const f=makeFrame();f.time=start+(++offset)*1.5;state.frames.push(f);});state.frames.sort((a,b)=>a.time-b.time);drawDancers();renderFrames();$("studioPromptStatus").textContent="Séquence de déplacements créée. Les gestes comme les claquements de doigts ou les bras levés nécessiteront le moteur d'animation des mouvements.";status("Déplacements simples ajoutés à la timeline.");}
async function loadProjects(){const root=$("studioProjects");root.textContent="Chargement…";try{const q=state.editable?collection(db,"choreographies"):query(collection(db,"choreographies"),where("published","==",true));const snap=await getDocs(q);root.innerHTML="";const docs=snap.docs.sort((a,b)=>(b.data().updatedAt?.seconds||0)-(a.data().updatedAt?.seconds||0));docs.forEach(s=>{const p=s.data();const b=document.createElement("button");b.type="button";b.className="studio-project-button";b.textContent=p.title||"Sans titre";b.addEventListener("click",()=>openProject(s.id,p));root.appendChild(b);});if(!root.children.length)root.textContent="Aucune chorégraphie publiée pour le moment.";}catch(e){root.textContent="Impossible de charger les chorégraphies. Vérifie les règles Firestore.";status("Erreur de lecture ("+(e.code||e.message)+").",true);}}
async function openProject(id,p){state.projectId=id;state.title=p.title||"";state.published=p.published===true;state.videoCloudPath=p.videoCloudPath||null;state.dancers=Array.isArray(p.dancers)?p.dancers:[];state.frames=Array.isArray(p.frames)?p.frames:[];state.steps=Array.isArray(p.steps)?p.steps:[];renderAddedSteps();if($("studioDancerCount"))$("studioDancerCount").value=state.dancers.length||8;$("studioTitle").value=state.title;$("studioProjects").querySelectorAll("button").forEach(b=>b.classList.remove("active"));[...$("studioProjects").children].find(b=>b.textContent===state.title)?.classList.add("active");drawDancers();renderFrames();if(state.videoUrl){URL.revokeObjectURL(state.videoUrl);state.videoUrl=null;}status(p.published?"Chorégraphie publiée — consultation.":"Chorégraphie chargée.");}
function newProject(){state.projectId=null;state.title="";state.published=false;state.videoCloudPath=null;if(state.videoUrl){URL.revokeObjectURL(state.videoUrl);state.videoUrl=null;} state.dancers=[];state.frames=[];state.steps=[];if($("studioDancerCount"))$("studioDancerCount").value=8;$("studioTitle").value="";drawDancers();renderFrames();status("Nouvelle chorégraphie.");}
async function saveProject(publish=false){if(!state.editable)return;state.title=$("studioTitle").value.trim()||"Chorégraphie sans titre";const data=projectData();data.published=publish||state.published;try{state.published=data.published;if(state.projectId){await updateDoc(doc(db,"choreographies",state.projectId),data);}else{const ref=await addDoc(collection(db,"choreographies"),data);state.projectId=ref.id;}status(publish?"Chorégraphie publiée pour les danseurs.":"Chorégraphie enregistrée.");await loadProjects();}catch(e){status("Enregistrement impossible ("+(e.code||e.message)+"). Vérifie les règles Firestore publiées.",true);}}
async function cloudVideoRequest(action,path,options={}){
 if(!CLOUD_API_URL)throw new Error('Cloud DMA non configuré.');
 if(!auth.currentUser)throw new Error('Reconnecte-toi à DMA.');
 const url=new URL(CLOUD_API_URL);url.searchParams.set('action',action);url.searchParams.set('scope','private');url.searchParams.set('path',path);
 const headers={Authorization:'Bearer '+await auth.currentUser.getIdToken()};if(options.contentType)headers['Content-Type']=options.contentType;
 const response=await fetch(url,{method:options.method||'GET',headers,body:options.body||undefined});
 if(!response.ok){let msg='Erreur Cloud ('+response.status+').';try{msg=(await response.json()).error||msg;}catch{}throw new Error(msg);}
 return action==='download'?response:response.json();
}
function beginRecording(){if(!state.editable)return;const audio=$("studioAudio");if(!audio.src){status("Ajoute une musique avant l'enregistrement.",true);return;}state.recording=true;state.recordStart=audio.currentTime;$("studioRecord").disabled=true;$("studioStopRecord").disabled=false;audio.play();state.recordTimer=setInterval(()=>{const t=audio.currentTime;const last=state.frames[state.frames.length-1];if(!last||t-last.time>=.12){state.frames.push(makeFrame());}},120);status("Enregistrement des déplacements en cours…");}
function stopRecording(){if(!state.recording)return;state.recording=false;clearInterval(state.recordTimer);$("studioRecord").disabled=false;$("studioStopRecord").disabled=true;state.frames.sort((a,b)=>a.time-b.time);renderFrames();status("Déplacements enregistrés. Enregistre la chorégraphie pour les conserver.");}
function applyDancerCount(){
 if(!state.editable)return;
 const input=$("studioDancerCount");
 const count=Math.max(1,Math.min(60,Math.floor(Number(input?.value)||1)));
 const current=state.dancers.length;
 if(count<current)state.dancers=state.dancers.slice(0,count);
 while(state.dancers.length<count){
  const i=state.dancers.length;
  state.dancers.push({id:crypto.randomUUID(),name:"Danseur "+(i+1),color:["#8b5cf6","#06b6d4","#f59e0b","#ec4899","#22c55e"][i%5],x:.5,y:.5});
 }
 arrangeDancers();
 state.frames=[];
 drawDancers();renderFrames();
 status(count+" danseur(s) placé(s) sur la scène. Ajuste les positions en les faisant glisser.");
}
function addManualDancer(){
 if(!state.editable)return;
 const nameInput=$("studioManualDancerName"),colorInput=$("studioManualDancerColor");
 const name=(nameInput?.value||"").trim();
 if(!name){status("Saisis le nom du danseur avant de l’ajouter.",true);nameInput?.focus();return;}
 if(state.dancers.length>=60){status("Le studio accepte jusqu’à 60 danseurs.",true);return;}
 const color=colorInput?.value||"#8b5cf6";
 state.dancers.push({id:crypto.randomUUID(),name,color,x:.5,y:.5});
 arrangeDancers();
 if($("studioDancerCount"))$("studioDancerCount").value=state.dancers.length;
 if(nameInput)nameInput.value="";
 drawDancers();status(name+" a été ajouté à la scène.");
}
function placementPoints(type,n){
 const points=[];
 const add=(x,y)=>points.push({x:Math.max(.07,Math.min(.93,x)),y:Math.max(.1,Math.min(.9,y))});
 if(type==="line"){
  for(let i=0;i<n;i++)add(n===1?.5:.12+.76*i/(n-1),.5);
 }else if(type==="v"){
  for(let i=0;i<n;i++){const t=n===1?0:i/(n-1);add(.12+.76*t,.2+.52*Math.abs(2*t-1));}
 }else if(type==="triangle"){
  const rows=Math.ceil((Math.sqrt(8*n+1)-1)/2);let k=0;
  for(let row=0;row<rows&&k<n;row++){const count=Math.min(row+1,n-k);for(let col=0;col<count;col++){add(.5+(col-row/2)*.2,.2+row*.23);k++;}}
 }else if(type==="circle"){
  for(let i=0;i<n;i++){const a=-Math.PI/2+2*Math.PI*i/n;add(.5+.34*Math.cos(a),.5+.34*Math.sin(a));}
 }else if(type==="diagonal"){
  for(let i=0;i<n;i++){const t=n===1?.5:i/(n-1);add(.15+.7*t,.2+.6*t);}
 }else if(type==="two-lines"){
  const first=Math.ceil(n/2);
  for(let i=0;i<n;i++){const row=i<first?0:1,idx=row===0?i:i-first,count=row===0?first:n-first;add(count===1?.5:.18+.64*idx/(count-1),row===0?.34:.66);}
 }else if(type==="diamond"){
  for(let i=0;i<n;i++){const t=i/Math.max(1,n)*4,side=Math.floor(t),u=t-side;let x,y;
   if(side===0){x=.5+.3*u;y=.18+.3*u;}else if(side===1){x=.8-.3*u;y=.48+.3*u;}else if(side===2){x=.5-.3*u;y=.78-.3*u;}else{x=.2+.3*u;y=.48-.3*u;}add(x,y);}
 }else if(type==="arc"){
  for(let i=0;i<n;i++){const a=Math.PI+(n===1?Math.PI/2:i/(n-1)*Math.PI);add(.5+.38*Math.cos(a),.72+.42*Math.sin(a));}
 }
 return points;
}
function applyPlacement(type){
 if(!state.editable)return;
 if(!state.dancers.length){status("Ajoute d’abord les danseurs pour appliquer un placement.",true);return;}
 const points=placementPoints(type,state.dancers.length);
 state.dancers.forEach((d,i)=>{if(points[i]){d.x=points[i].x;d.y=points[i].y;}});
 drawDancers();
 document.querySelectorAll(".studio-placement-card").forEach(card=>card.classList.toggle("active",card.dataset.placement===type));
 const label=document.querySelector('[data-placement="'+type+'"] strong')?.textContent||"Placement";
 status(label+" appliqué à "+state.dancers.length+" danseur(s). Tu peux ajuster les positions.");
}
function arrangeDancers(){
 const n=state.dancers.length;if(!n)return;
 const cols=Math.ceil(Math.sqrt(n*1.55)),rows=Math.ceil(n/cols);
 state.dancers.forEach((d,i)=>{
  const row=Math.floor(i/cols),col=i%cols;
  const rowCount=Math.min(cols,n-row*cols);
  d.x=.12+(rowCount===1?.76:.76*col/(rowCount-1));
  d.y=.2+(rows===1?.6:.6*row/(rows-1));
 });
}
$("studioApplyDancerCount")?.addEventListener("click",applyDancerCount);
$("studioAddManualDancer")?.addEventListener("click",addManualDancer);
$("studioManualDancerName")?.addEventListener("keydown",e=>{if(e.key==="Enter")addManualDancer();});
document.querySelectorAll(".studio-placement-card").forEach(card=>card.addEventListener("click",()=>applyPlacement(card.dataset.placement)));
$("studioAddKeyframe")?.addEventListener("click",saveFrame);$("studioSave")?.addEventListener("click",()=>saveProject(false));$("studioPublish")?.addEventListener("click",()=>saveProject(true));$("studioNew")?.addEventListener("click",newProject);$("studio2D")?.addEventListener("click",()=>setView("2d"));$("studio3D")?.addEventListener("click",()=>setView("3d"));$("studioRecord")?.addEventListener("click",beginRecording);$("studioStopRecord")?.addEventListener("click",stopRecording);
$("studioMusic")?.addEventListener("change",e=>{const f=e.target.files?.[0];if(!f)return;if(state.musicUrl)URL.revokeObjectURL(state.musicUrl);state.musicUrl=URL.createObjectURL(f);$("studioAudio").src=state.musicUrl;$("studioAudio").onloadedmetadata=()=>{$("studioDuration").textContent=timeLabel($("studioAudio").duration);$("studioSeek").max=Math.round($("studioAudio").duration*10);};status("Musique chargée. Elle sera conservée sur cet appareil pendant la session ; ajoute-la au Cloud DMA pour la partager.");});
$("studioAudio")?.addEventListener("timeupdate",()=>{const a=$("studioAudio");$("studioCurrentTime").textContent=timeLabel(a.currentTime);$("studioSeek").value=Math.round(a.currentTime*10);updateAt(a.currentTime);});
$("studioAudio")?.addEventListener("ended",()=>{if(state.previewing){state.previewing=false;const b=$("studioPreviewRender");if(b)b.textContent="▶ Tester la chorégraphie en 3D";status("Fin de la lecture de la chorégraphie.");}});
$("studioPreviewRender")?.addEventListener("click",toggleStudioPreview);

$("studioSeek")?.addEventListener("input",e=>{$("studioAudio").currentTime=Number(e.target.value)/10;});

$("studioBuiltInCharacter")?.addEventListener("change",e=>loadBuiltInCharacter(e.target.value));
 $("studioCharacterModel")?.addEventListener("change",e=>loadCharacterModel(e.target.files?.[0]));
$("studioDanceAnimation")?.addEventListener("change",e=>selectDanceAnimation(e.target.value));
$("studioClothingTarget")?.addEventListener("change",()=>{const d=state.dancers.find(x=>x.id===$("studioClothingTarget").value);document.querySelectorAll(".studio-clothing-card").forEach(b=>b.classList.toggle("active",!!d?.outfit&&Object.values(d.outfit).includes(b.dataset.clothing)));});
$("studioClothingColor")?.addEventListener("change",e=>{const d=state.dancers.find(x=>x.id===$("studioClothingTarget")?.value);if(d?.outfit){d.outfit.color=e.target.value;render3D();}});
$("studioClothingReset")?.addEventListener("click",resetClothing);
document.querySelectorAll(".studio-clothing-card").forEach(button=>button.addEventListener("click",()=>applyClothingItem(button.dataset.clothing)));
document.querySelectorAll(".studio-dance-outfit").forEach(button=>button.addEventListener("click",()=>applyDanceOutfit(button.dataset.outfit)));

renderStepLibrary();
renderAddedSteps();
$("studioStepCategory")?.addEventListener("change",renderStepLibrary);
renderClothingTarget();
document.querySelectorAll(".studio-makeup-card").forEach(button=>button.addEventListener("click",()=>applyMakeup(button.dataset.makeup)));
$("studioMakeupApply")?.addEventListener("click",()=>applyMakeup("personnalisé",$("studioMakeupColor").value));
$("studioMakeupReset")?.addEventListener("click",resetMakeup);

$("studioOutfitPhoto")?.addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;if(state.outfitUrl)URL.revokeObjectURL(state.outfitUrl);state.outfitUrl=URL.createObjectURL(file);$("studioOutfitPreview").src=state.outfitUrl;$("studioOutfitPreview").hidden=false;$("studioOutfitStatus").textContent="Référence chargée : "+file.name+". Elle n’est pas encore transformée en vêtement 3D.";});
onAuthStateChanged(auth,async user=>{state.user=user||null;if(!user){state.profile=null;setEditable(false);status("Connecte-toi pour ouvrir le studio DMA.");return;}try{const snap=await getDoc(doc(db,"users",user.uid));if(!snap.exists())throw new Error("Profil DMA introuvable.");const p=snap.data()||{};state.profile=p;const roleValues=[...(Array.isArray(p.roles)?p.roles:[]),p.role].filter(v=>typeof v==="string").map(v=>v.trim().toLowerCase());const roles=[...new Set(roleValues)];const active=p.active===true;const canEdit=active&&(roles.includes("coach")||roles.includes("admin"));setEditable(canEdit);if(canEdit){status("Mode création activé — rôle : "+roles.filter(r=>r==="admin"||r==="coach").join(", ")+".");}else{status("Accès création non reconnu : compte "+(active?"actif":"inactif")+" ; rôles lus : "+(roles.join(", ")||"aucun")+". Vérifie le profil dans Gestion DMA.");}await loadProjects();}catch(e){setEditable(false);status("Profil inaccessible ("+(e.code||e.message)+").",true);}});
