import { auth, db } from "./firebase-config.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";
import { getFirestore, doc, getDoc, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

const $ = id => document.getElementById(id);
const loginDialog=$("loginDialog"), loginForm=$("loginForm"), loginButton=$("loginButton"), logoutButton=$("logoutButton"), loginError=$("loginError");
let profilConnecte=null, chargementProfil=false, desabonnements=[], membresCache=[];
const storage=getStorage();
const functions=getFunctions(auth.app,"europe-west1");
const createDmaAccount=httpsCallable(functions,"createDmaAccount");
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const roles=()=>profilConnecte?.roles||[];
const estAdmin=()=>roles().includes("admin");
const estCoach=()=>roles().includes("coach");
const peutGerer=()=>estAdmin()||estCoach();
function identifiantVersEmail(v){return v.trim().toLowerCase()+"@dma-login.invalid";}
function pagePublique(id){document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));$(id)?.classList.add("active");}
function pageMembre(id){if(!profilConnecte){ouvrirConnexion();return;}pagePublique("espaceMembre");document.querySelectorAll(".memberPage").forEach(p=>p.classList.remove("active"));$(id)?.classList.add("active");}
function ouvrirConnexion(){if(!loginDialog.open){loginError.textContent="";loginDialog.showModal();}}
function status(id,msg,error=false){const e=$(id);if(e){e.textContent=msg;e.classList.toggle("error-message",error);}}
function clearListeners(){desabonnements.forEach(fn=>fn());desabonnements=[];}
function subscribe(path,callback,failed){const unsub=onSnapshot(collection(db,path),callback,err=>{console.error(path,err);failed?.(err);});desabonnements.push(unsub);}
function sortNewest(items){return items.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>pagePublique(b.dataset.page)));
document.querySelectorAll("[data-member-page]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.memberPage==="gestion"&&!peutGerer()){alert("Accès réservé aux administrateurs et coachs.");return;}pageMembre(b.dataset.memberPage);}));
loginButton?.addEventListener("click",ouvrirConnexion);$("homeLoginButton")?.addEventListener("click",ouvrirConnexion);$("memberLoginButton")?.addEventListener("click",ouvrirConnexion);
$("closeLogin")?.addEventListener("click",()=>loginDialog.close());
loginDialog?.addEventListener("click",e=>{if(e.target===loginDialog)loginDialog.close();});
loginForm?.addEventListener("submit",async e=>{e.preventDefault();const id=$("username").value.trim(),pwd=$("password").value,btn=loginForm.querySelector('[type="submit"]');loginError.textContent="";btn.disabled=true;btn.textContent="Connexion…";try{await signInWithEmailAndPassword(auth,identifiantVersEmail(id),pwd);loginDialog.close();loginForm.reset();}catch(err){console.error(err);loginError.textContent=err.code==="auth/invalid-credential"?"Identifiant ou mot de passe incorrect.":err.code==="auth/too-many-requests"?"Trop de tentatives. Réessaie plus tard.":"Connexion impossible ("+(err.code||"erreur inconnue")+").";}finally{btn.disabled=false;btn.textContent="Se connecter";}});
logoutButton?.addEventListener("click",()=>signOut(auth));
function renderNews(items){const root=$("newsList");root.innerHTML=items.length?sortNewest(items).map(n=>'<article class="resource-card"><h3>'+esc(n.title||"Actualité")+'</h3><p>'+esc(n.body||n.content||"")+'</p><small>'+esc(n.authorName||"DMA")+'</small></article>').join(""):'<p class="status-message">Aucune actualité publiée pour le moment.</p>';$("statNews").textContent=items.length;}
function renderSchedules(items){const root=$("scheduleList");root.innerHTML=items.length?items.map(s=>'<article class="resource-card schedule-card"><h3>'+esc(s.group||s.title||"Groupe")+'</h3><p><strong>'+esc(s.day||"")+'</strong> · '+esc(s.time||"")+'</p><small>'+esc(s.place||"")+'</small></article>').join(""):'<p class="status-message">Aucun horaire publié pour le moment.</p>';}
function renderMessages(items){const root=$("messageList");root.innerHTML=items.length?sortNewest(items).map(m=>'<article class="message-bubble '+(m.senderId===profilConnecte?.uid?"own":"")+'"><small>'+esc(m.senderName||"Membre")+' · '+esc(m.createdAt?.toDate?.().toLocaleString("fr-FR")||"à l’instant")+'</small><div>'+esc(m.text||"")+'</div></article>').join(""):'<p class="messenger-empty">Aucun message pour le moment. Lance la conversation !</p>';root.scrollTop=root.scrollHeight;$("statMessages").textContent=items.length;}
function renderFiles(items){$("fileList").innerHTML=items.length?sortNewest(items).map(f=>'<article class="resource-card file-card"><div><strong>'+esc(f.name||"Document")+'</strong><small>'+esc(f.uploader||"DMA")+'</small></div><a href="'+esc(f.url||"#")+'" target="_blank" rel="noopener">Ouvrir</a></article>').join(""):'<p class="status-message">Aucun document partagé.</p>';$("statFiles").textContent=items.length;}
function renderUsers(items){membresCache=items;$("userList").innerHTML=items.length?items.map(u=>'<article class="resource-card user-card"><div><strong>'+esc(u.username||u.displayName||"Membre")+'</strong><small>'+esc((u.roles||[u.role||"danseur"]).join(", "))+' · '+(u.active===true?"Actif":"Désactivé")+'</small></div>'+(estAdmin()&&u.id!==profilConnecte.uid?'<button class="secondary-button" data-toggle-user="'+esc(u.id)+'">'+(u.active===true?"Désactiver":"Activer")+'</button>':"")+'</article>').join(""):'<p class="status-message">Aucun compte trouvé.</p>';};
function loadPublicData(){subscribe("news",s=>renderNews(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("newsList").textContent="Lecture des actualités indisponible.";});subscribe("schedules",s=>renderSchedules(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("scheduleList").textContent="Lecture des horaires indisponible.";});}
function loadMemberData(){subscribe("messages",s=>renderMessages(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("messageStatus","Lecture refusée ("+e.code+").",true));subscribe("files",s=>renderFiles(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("fileStatus","Lecture refusée ("+e.code+").",true));subscribe("shows",s=>{$("showList").innerHTML=s.empty?'<p class="status-message">Aucun programme publié.</p>':s.docs.map(d=>'<article class="resource-card"><h3>'+esc(d.data().title||"Programme DMA")+'</h3><p>'+esc(d.data().description||"")+'</p></article>').join("");});}
function loadAdminData(){if(!peutGerer())return;subscribe("users",s=>renderUsers(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("adminStatus","Lecture des comptes impossible ("+e.code+").",true));}
function applyRoles(r){$("gestionTab").classList.toggle("hidden",!peutGerer());$("adminNewsPanel").classList.toggle("hidden",!peutGerer());$("adminSchedulePanel").classList.toggle("hidden",!peutGerer());$("adminUsersPanel").classList.toggle("hidden",!estAdmin());$("fileForm").classList.toggle("hidden",!peutGerer());$("accountManagement").textContent=estAdmin()?"Administrateur : actualités, horaires, comptes et documents.": "Coach : publication des actualités, horaires et documents. La gestion des comptes reste réservée aux administrateurs.";}

$("createUserForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!estAdmin())return;
  const btn=e.submitter;
  const payload={
    displayName:$("newUserName").value.trim(),
    username:$("newUserUsername").value.trim().toLowerCase(),
    password:$("newUserPassword").value,
    roles:[...document.querySelectorAll('input[name="newUserRoles"]:checked')].map(input=>input.value)
  };
  if(!payload.displayName||!payload.username||!payload.password)return;
  if(!payload.roles.length){status("accountStatus","Sélectionne au moins un rôle.",true);return;}
  btn.disabled=true;btn.textContent="Création…";
  status("accountStatus","Création du compte sécurisée en cours…");
  try{
    const result=await createDmaAccount(payload);
    $("createUserForm").reset();
    status("accountStatus","Compte créé : "+result.data.username+". Le membre peut maintenant se connecter à DMA.");
  }catch(err){
    console.error(err);
    const messages={
      "functions/unauthenticated":"Ta session a expiré. Reconnecte-toi.",
      "functions/permission-denied":"Seuls les administrateurs peuvent créer des comptes.",
      "functions/already-exists":"Cet identifiant existe déjà.",
      "functions/invalid-argument":"Vérifie le nom, l’identifiant et le mot de passe (8 caractères minimum).",
      "functions/not-found":"La fonction de création n’est pas encore déployée sur le serveur."
    };
    status("accountStatus",messages[err.code]||("Création impossible ("+(err.code||"erreur inconnue")+")."),true);
  }finally{btn.disabled=false;btn.textContent="Créer le compte";}
});

$("messageForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!profilConnecte)return;const text=$("messageText").value.trim();if(!text)return;const btn=e.submitter;btn.disabled=true;try{await addDoc(collection(db,"messages"),{text,senderId:profilConnecte.uid,senderName:profilConnecte.username,createdAt:serverTimestamp()});$("messageText").value="";status("messageStatus","Message envoyé.");}catch(err){console.error(err);status("messageStatus","Envoi impossible ("+err.code+"). Vérifie les règles Firestore.",true);}finally{btn.disabled=false;}});
$("fileForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;const file=$("cloudFile").files[0];if(!file)return;if(file.size>20*1024*1024){status("fileStatus","Fichier trop volumineux (maximum 20 Mo).",true);return;}const btn=e.submitter;btn.disabled=true;status("fileStatus","Envoi en cours…");try{const safe=file.name.replace(/[^\w.\-() ]/g,"_"),path="membres/"+Date.now()+"_"+safe,storageRef=ref(storage,path);await uploadBytes(storageRef,file);const url=await getDownloadURL(storageRef);await addDoc(collection(db,"files"),{name:file.name,path,url,size:file.size,type:file.type,uploader:profilConnecte.username,uploadedBy:profilConnecte.uid,createdAt:serverTimestamp()});$("fileForm").reset();status("fileStatus","Document ajouté au Cloud DMA.");}catch(err){console.error(err);status("fileStatus","Envoi refusé ("+err.code+"). Vérifie les règles Storage et Firestore.",true);}finally{btn.disabled=false;}});
$("newsForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;try{await addDoc(collection(db,"news"),{title:$("newsTitle").value.trim(),body:$("newsBody").value.trim(),authorName:profilConnecte.username,createdAt:serverTimestamp()});$("newsForm").reset();status("adminStatus","Actualité publiée.");}catch(err){status("adminStatus","Publication impossible ("+err.code+").",true);}});
$("scheduleForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;try{await addDoc(collection(db,"schedules"),{group:$("scheduleGroup").value.trim(),day:$("scheduleDay").value.trim(),time:$("scheduleTime").value.trim(),place:$("schedulePlace").value.trim(),createdAt:serverTimestamp()});$("scheduleForm").reset();status("adminStatus","Horaire ajouté.");}catch(err){status("adminStatus","Ajout impossible ("+err.code+").",true);}});
$("userList")?.addEventListener("click",async e=>{const b=e.target.closest("[data-toggle-user]");if(!b||!estAdmin())return;const u=membresCache.find(x=>x.id===b.dataset.toggleUser);if(!u)return;try{await updateDoc(doc(db,"users",u.id),{active:u.active!==true});status("adminStatus","Statut du compte modifié.");}catch(err){status("adminStatus","Modification refusée ("+err.code+").",true);}});
function setInitialDashboard(){ $("dashboardStatus").textContent="Ton espace est prêt. Les actualités, messages et documents se mettent à jour automatiquement.";}
onAuthStateChanged(auth,async user=>{clearListeners();profilConnecte=null;if(!user){loginButton.classList.remove("hidden");logoutButton.classList.add("hidden");$("gestionTab").classList.add("hidden");loadPublicData();pagePublique("accueil");return;}if(chargementProfil)return;chargementProfil=true;try{const snap=await getDoc(doc(db,"users",user.uid));if(!snap.exists())throw new Error("Profil DMA introuvable.");const p=snap.data();if(p.active!==true)throw new Error("Ce compte est désactivé.");const r=Array.isArray(p.roles)?p.roles:(p.role?[p.role]:[]);const valid=r.filter(x=>["admin","coach","danseur"].includes(x));if(!valid.length)throw new Error("Aucun rôle valide associé au compte.");profilConnecte={uid:user.uid,username:p.username||"Membre",roles:valid};loginButton.classList.add("hidden");logoutButton.classList.remove("hidden");$("userInfo").textContent="Connecté : "+profilConnecte.username+" — Rôles : "+valid.join(", ");$("dashboardInfo").textContent="Bienvenue "+profilConnecte.username+".";applyRoles(valid);setInitialDashboard();loadPublicData();loadMemberData();loadAdminData();pageMembre("tableauBord");}catch(err){console.error(err);$("userInfo").textContent=err.message||"Profil inaccessible.";await signOut(auth);}finally{chargementProfil=false;}});
if("serviceWorker"in navigator&&location.protocol==="https:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(console.warn));}
