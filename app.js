import { auth, db, firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, deleteUser, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, getDoc, collection, addDoc, onSnapshot, query, where, orderBy, serverTimestamp, updateDoc, deleteDoc, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

const $ = id => document.getElementById(id);
const loginDialog=$("loginDialog"), loginForm=$("loginForm"), loginButton=$("loginButton"), logoutButton=$("logoutButton"), loginError=$("loginError");
let profilConnecte=null, chargementProfil=false, desabonnements=[], membresCache=[], membresChatCache=[], conversationsCache=[], conversationActive=null, annulerMessagesChat=null;
const storage=getStorage();
// Instance Auth séparée : créer un membre sans déconnecter l’administrateur.
const applicationCompteDMA=initializeApp(firebaseConfig,"dmaAccountCreator");
const authCompteDMA=getAuth(applicationCompteDMA);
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
function clearListeners(){desabonnements.forEach(fn=>fn());desabonnements=[];if(annulerMessagesChat){annulerMessagesChat();annulerMessagesChat=null;}conversationActive=null;conversationsCache=[];}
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
function renderPhotoGallery(items){
 const root=$("photoGallery");if(!root)return;
 const photos=sortNewest(items);
 root.innerHTML=photos.length?'<div class="photo-grid">'+photos.map(p=>'<article class="photo-card"><a href="'+esc(p.url||"#")+'" target="_blank" rel="noopener"><img src="'+esc(p.url||"")+'" alt="'+esc(p.caption||"Photo DMA")+'" loading="lazy"></a><div class="photo-card-info"><p>'+esc(p.caption||"Souvenir DMA")+'</p><small>'+esc(p.uploader||"DMA")+'</small>'+(peutGerer()?'<button type="button" class="secondary-button photo-delete-button" data-delete-photo="'+esc(p.id)+'">Supprimer</button>':'')+'</div></article>').join("")+'</div>':'<p class="status-message">Aucune photo pour le moment. Les photos ajoutées par l’équipe DMA apparaîtront ici.</p>';
}
function renderSchedules(items){const root=$("scheduleList");root.innerHTML=items.length?items.map(s=>'<article class="resource-card schedule-card"><h3>'+esc(s.group||s.title||"Groupe")+'</h3><p><strong>'+esc(s.day||"")+'</strong> · '+esc(s.time||"")+'</p><small>'+esc(s.place||"")+'</small></article>').join(""):'<p class="status-message">Aucun horaire publié pour le moment.</p>';}
function renderChatMessages(items){
 const root=$("messageList");if(!root)return;
 root.innerHTML=items.length?items.map(m=>'<article class="message-bubble '+(m.senderId===profilConnecte?.uid?"own":"")+'"><small>'+esc(m.senderName||"Membre")+' · '+esc(m.createdAt?.toDate?.().toLocaleString("fr-FR")||"à l’instant")+'</small><div>'+esc(m.text||"")+'</div></article>').join(""):'<p class="messenger-empty">Aucun message dans cette discussion. Envoie le premier !</p>';
 root.scrollTop=root.scrollHeight;$("statMessages").textContent=items.length;
}
function nomMembre(u){return u?.displayName||u?.username||u?.name||"Membre";}
function nomConversation(c){
 if(c.type==="group")return c.name||"Groupe DMA";
 const other=(c.participants||[]).find(id=>id!==profilConnecte?.uid);
 const u=membresChatCache.find(x=>x.id===other);
 return c.participantNames?.[other]||nomMembre(u)||"Discussion privée";
}
function renderConversationList(){
 const root=$("conversationList");if(!root)return;
 const items=[...conversationsCache].sort((a,b)=>(b.lastMessageAt?.toMillis?.()||b.createdAt?.toMillis?.()||0)-(a.lastMessageAt?.toMillis?.()||a.createdAt?.toMillis?.()||0));
 root.innerHTML=items.length?items.map(c=>'<button type="button" class="conversation-item '+(conversationActive?.id===c.id?"selected":"")+'" data-open-conversation="'+esc(c.id)+'"><strong>'+esc(nomConversation(c))+'</strong><small>'+(c.type==="group"?"Groupe":"Privé")+' · '+esc(c.lastMessage||"Aucun message pour le moment")+'</small></button>').join(""):'<p class="messenger-empty">Aucune discussion. Crée une conversation pour commencer.</p>';
}
function renderMemberChoices(){
 const root=$("memberChoices");if(!root)return;
 const choices=membresChatCache.filter(u=>u.id!==profilConnecte?.uid);
 root.innerHTML=choices.length?choices.map(u=>'<label class="member-choice"><input type="checkbox" name="chatMembers" value="'+esc(u.id)+'"><span>'+esc(nomMembre(u))+'</span><small>'+esc((u.roles||[u.role||"membre"]).join(", "))+'</small></label>').join(""):'<p class="status-message">Aucun autre membre actif disponible.</p>';
}
function ouvrirConversation(c){
 if(annulerMessagesChat){annulerMessagesChat();annulerMessagesChat=null;}
 conversationActive=c;$("activeChatTitle").textContent=nomConversation(c);
 $("activeChatSubtitle").textContent=c.type==="group"?(c.participants||[]).length+" membres":"Conversation privée";
 $("activeChatPanel").classList.remove("hidden");$("conversationListPanel").classList.add("mobile-chat-open");
 $("messageText").disabled=false;$("sendMessageButton").disabled=false;renderConversationList();
 const q=query(collection(db,"conversations",c.id,"messages"),orderBy("createdAt","asc"));
 annulerMessagesChat=onSnapshot(q,s=>renderChatMessages(s.docs.map(d=>({id:d.id,...d.data()}))),err=>status("messageStatus","Lecture impossible ("+err.code+"). Vérifie les règles Firestore.",true));
}
async function creerConversation(type){
 if(!profilConnecte)return;
 const selected=[...document.querySelectorAll('input[name="chatMembers"]:checked')].map(x=>x.value);
 if(type==="direct"&&selected.length!==1){status("conversationStatus","Sélectionne exactement une personne.",true);return;}
 if(type==="group"&&selected.length<2){status("conversationStatus","Sélectionne au moins deux personnes pour un groupe.",true);return;}
 const participants=[profilConnecte.uid,...selected],noms={[profilConnecte.uid]:profilConnecte.username};
 membresChatCache.forEach(u=>{if(participants.includes(u.id))noms[u.id]=nomMembre(u);});
 if(type==="direct"){
  const existing=conversationsCache.find(c=>c.type==="direct"&&(c.participants||[]).length===2&&participants.every(id=>c.participants.includes(id)));
  if(existing){$("newConversationPanel").classList.add("hidden");ouvrirConversation(existing);return;}
 }
 const name=type==="group"?$("newGroupName").value.trim():"";
 if(type==="group"&&!name){status("conversationStatus","Donne un nom au groupe.",true);return;}
 const buttons=document.querySelectorAll("[data-create-chat]");buttons.forEach(b=>b.disabled=true);
 try{
  const ref=await addDoc(collection(db,"conversations"),{type,name,participants,participantNames:noms,createdBy:profilConnecte.uid,createdAt:serverTimestamp(),lastMessage:"",lastMessageAt:serverTimestamp(),lastSenderId:""});
  const created={id:ref.id,type,name,participants,participantNames:noms,createdBy:profilConnecte.uid};
  $("newConversationPanel").classList.add("hidden");$("newConversationForm").reset();renderMemberChoices();ouvrirConversation(created);
  status("conversationStatus","Discussion créée.");
 }catch(err){console.error(err);status("conversationStatus","Création impossible ("+err.code+"). Vérifie les règles Firestore.",true);}
 finally{buttons.forEach(b=>b.disabled=false);}
}
function renderFiles(items){$("fileList").innerHTML=items.length?sortNewest(items).map(f=>'<article class="resource-card file-card"><div><strong>'+esc(f.name||"Document")+'</strong><small>'+esc(f.uploader||"DMA")+'</small></div><a href="'+esc(f.url||"#")+'" target="_blank" rel="noopener">Ouvrir</a></article>').join(""):'<p class="status-message">Aucun document partagé.</p>';$("statFiles").textContent=items.length;}
function renderUsers(items){membresCache=items;$("userList").innerHTML=items.length?items.map(u=>'<article class="resource-card user-card"><div><strong>'+esc(u.username||u.displayName||"Membre")+'</strong><small>'+esc((u.roles||[u.role||"danseur"]).join(", "))+' · '+(u.active===true?"Actif":"Désactivé")+'</small></div>'+(estAdmin()&&u.id!==profilConnecte.uid?'<button class="secondary-button" data-toggle-user="'+esc(u.id)+'">'+(u.active===true?"Désactiver":"Activer")+'</button>':"")+'</article>').join(""):'<p class="status-message">Aucun compte trouvé.</p>';};
function loadPublicData(){subscribe("news",s=>renderNews(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("newsList").textContent="Lecture des actualités indisponible.";});subscribe("photos",s=>renderPhotoGallery(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("photoGallery").textContent="Lecture des photos indisponible.";});subscribe("schedules",s=>renderSchedules(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("scheduleList").textContent="Lecture des horaires indisponible.";});}
function loadMemberData(){
 const directoryQuery=query(collection(db,"users"),where("active","==",true));
 const stopDirectory=onSnapshot(directoryQuery,s=>{membresChatCache=s.docs.map(d=>({id:d.id,...d.data()}));renderMemberChoices();},e=>status("conversationStatus","Annuaire indisponible ("+e.code+").",true));desabonnements.push(stopDirectory);
 const chatsQuery=query(collection(db,"conversations"),where("participants","array-contains",profilConnecte.uid));
 const stopChats=onSnapshot(chatsQuery,s=>{conversationsCache=s.docs.map(d=>({id:d.id,...d.data()}));renderConversationList();if(conversationActive){const fresh=conversationsCache.find(c=>c.id===conversationActive.id);if(fresh){conversationActive=fresh;$("activeChatTitle").textContent=nomConversation(fresh);}}},e=>status("conversationStatus","Lecture des discussions refusée ("+e.code+").",true));desabonnements.push(stopChats);
 subscribe("files",s=>renderFiles(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("fileStatus","Lecture refusée ("+e.code+").",true));
 subscribe("shows",s=>{$("showList").innerHTML=s.empty?'<p class="status-message">Aucun programme publié.</p>':s.docs.map(d=>'<article class="resource-card"><h3>'+esc(d.data().title||"Programme DMA")+'</h3><p>'+esc(d.data().description||"")+'</p></article>').join("");});
}
function loadAdminData(){if(!peutGerer())return;subscribe("users",s=>renderUsers(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("adminStatus","Lecture des comptes impossible ("+e.code+").",true));}
function applyRoles(r){$("gestionTab").classList.toggle("hidden",!peutGerer());$("adminNewsPanel").classList.toggle("hidden",!peutGerer());$("adminSchedulePanel").classList.toggle("hidden",!peutGerer());$("adminUsersPanel").classList.toggle("hidden",!estAdmin());$("fileForm").classList.toggle("hidden",!peutGerer());$("accountManagement").textContent=estAdmin()?"Administrateur : actualités, horaires, comptes et documents.": "Coach : publication des actualités, horaires et documents. La gestion des comptes reste réservée aux administrateurs.";}

$("createUserForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!estAdmin())return;
  const btn=e.submitter || $("createUserForm").querySelector('[type="submit"]');
  const displayName=$("newUserName").value.trim();
  const username=$("newUserUsername").value.trim().toLowerCase();
  const password=$("newUserPassword").value;
  const roles=[...document.querySelectorAll('input[name="newUserRoles"]:checked')].map(input=>input.value);
  const rolesAutorises=["danseur","coach","admin"];
  if(!displayName || !/^[a-z0-9._-]{3,40}$/.test(username) || password.length<8 || password.length>128 || !roles.length || roles.some(r=>!rolesAutorises.includes(r))){
    status("accountStatus","Vérifie le nom, l’identifiant, le mot de passe (8 caractères minimum) et les rôles.",true);
    return;
  }
  btn.disabled=true;btn.textContent="Création…";
  status("accountStatus","Création du compte sécurisée en cours…");
  let nouvelUtilisateur=null;
  try{
    const credentials=await createUserWithEmailAndPassword(authCompteDMA,identifiantVersEmail(username),password);
    nouvelUtilisateur=credentials.user;
    await setDoc(doc(db,"users",nouvelUtilisateur.uid),{
      displayName,username,roles,active:true,createdAt:serverTimestamp(),createdBy:profilConnecte.uid
    });
    $("createUserForm").reset();
    status("accountStatus","Compte créé : "+username+". Le membre peut maintenant se connecter à DMA.");
  }catch(err){
    console.error("Création du compte DMA :",err);
    if(nouvelUtilisateur){
      try{await deleteUser(nouvelUtilisateur);}catch(cleanupError){console.error("Nettoyage du compte incomplet :",cleanupError);}
    }
    const code=err.code||"";
    const message=code.includes("email-already-in-use")?"Cet identifiant existe déjà. Choisis-en un autre."
      :code.includes("permission-denied")?"Firebase refuse l’enregistrement du profil. Vérifie les règles Firestore publiées."
      :code.includes("weak-password")?"Le mot de passe choisi est trop faible. Utilise au moins 8 caractères."
      :code.includes("network-request-failed")||code.includes("unavailable")?"Connexion à Firebase impossible. Réessaie plus tard."
      :"Création impossible ("+(code||err.message||"erreur inconnue")+").";
    status("accountStatus",message,true);
  }finally{
    try{await signOut(authCompteDMA);}catch(cleanupError){console.warn("Fermeture de la session secondaire :",cleanupError);}
    btn.disabled=false;btn.textContent="Créer le compte";
  }
});

$("newConversationButton")?.addEventListener("click",()=>{$("newConversationPanel").classList.toggle("hidden");renderMemberChoices();});
$("conversationList")?.addEventListener("click",e=>{const b=e.target.closest("[data-open-conversation]");if(!b)return;const c=conversationsCache.find(x=>x.id===b.dataset.openConversation);if(c)ouvrirConversation(c);});
$("newConversationForm")?.addEventListener("submit",e=>{e.preventDefault();creerConversation(e.submitter?.dataset.createChat||"direct");});
$("backToConversations")?.addEventListener("click",()=>{$("conversationListPanel").classList.remove("mobile-chat-open");$("activeChatPanel").classList.add("hidden");if(annulerMessagesChat){annulerMessagesChat();annulerMessagesChat=null;}conversationActive=null;renderConversationList();});
$("messageForm")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!profilConnecte||!conversationActive){status("messageStatus","Choisis d’abord une discussion.",true);return;}
 const text=$("messageText").value.trim();if(!text)return;const btn=$("sendMessageButton");btn.disabled=true;
 try{await addDoc(collection(db,"conversations",conversationActive.id,"messages"),{text,senderId:profilConnecte.uid,senderName:profilConnecte.username,createdAt:serverTimestamp()});await updateDoc(doc(db,"conversations",conversationActive.id),{lastMessage:text.slice(0,160),lastMessageAt:serverTimestamp(),lastSenderId:profilConnecte.uid});$("messageText").value="";status("messageStatus","Message envoyé.");}
 catch(err){console.error(err);status("messageStatus","Envoi impossible ("+err.code+"). Vérifie les règles Firestore.",true);}
 finally{btn.disabled=false;}
});
$("photoForm")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!peutGerer())return;
 const files=[...($("photoFiles").files||[])],caption=$("photoCaption").value.trim(),btn=e.submitter;
 if(!files.length)return;
 if(files.length>10){status("photoStatus","Ajoute au maximum 10 photos à la fois.",true);return;}
 const allowed=["image/jpeg","image/png","image/webp"];
 const invalid=files.find(f=>!allowed.includes(f.type)||f.size>8*1024*1024);
 if(invalid){status("photoStatus","Format non accepté ou photo trop volumineuse : "+invalid.name+". Utilise JPG, PNG ou WebP de 8 Mo maximum.",true);return;}
 btn.disabled=true;status("photoStatus","Envoi des photos…");
 try{
  for(let i=0;i<files.length;i++){
   const file=files[i],safe=file.name.replace(/[^a-zA-Z0-9._() -]/g,"_"),path="public/photos/"+Date.now()+"_"+i+"_"+safe,storageRef=ref(storage,path);
   await uploadBytes(storageRef,file,{contentType:file.type});
   const url=await getDownloadURL(storageRef);
   try{await addDoc(collection(db,"photos"),{name:file.name,caption,uploader:profilConnecte.username,uploadedBy:profilConnecte.uid,storagePath:path,url,type:file.type,size:file.size,createdAt:serverTimestamp()});}
   catch(err){try{await deleteObject(storageRef);}catch(cleanupError){console.warn("Nettoyage photo impossible",cleanupError);}throw err;}
   status("photoStatus","Photo "+(i+1)+"/"+files.length+" ajoutée…");
  }
  $("photoForm").reset();status("photoStatus",files.length+" photo(s) ajoutée(s) à la galerie.");
 }catch(err){console.error("Ajout photo DMA :",err);status("photoStatus","Ajout impossible ("+(err.code||"erreur inconnue")+"). Vérifie les règles Firebase Storage et Firestore.",true);}
 finally{btn.disabled=false;}
});
$("photoGallery")?.addEventListener("click",async e=>{
 const btn=e.target.closest("[data-delete-photo]");if(!btn||!peutGerer())return;
 const photoId=btn.dataset.deletePhoto;
 if(!confirm("Supprimer cette photo de la galerie ?"))return;
 btn.disabled=true;
 try{
  const snap=await getDoc(doc(db,"photos",photoId));
  if(!snap.exists())throw new Error("Photo introuvable.");
  const photo=snap.data();
  if(photo.storagePath)await deleteObject(ref(storage,photo.storagePath));
  await deleteDoc(doc(db,"photos",photoId));
 }catch(err){console.error("Suppression photo DMA :",err);alert("Suppression impossible ("+(err.code||err.message||"erreur inconnue")+").");}
 finally{btn.disabled=false;}
});
$("fileForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;const file=$("cloudFile").files[0];if(!file)return;if(file.size>20*1024*1024){status("fileStatus","Fichier trop volumineux (maximum 20 Mo).",true);return;}const btn=e.submitter;btn.disabled=true;status("fileStatus","Envoi en cours…");try{const safe=file.name.replace(/[^\w.\-() ]/g,"_"),path="membres/"+Date.now()+"_"+safe,storageRef=ref(storage,path);await uploadBytes(storageRef,file);const url=await getDownloadURL(storageRef);await addDoc(collection(db,"files"),{name:file.name,path,url,size:file.size,type:file.type,uploader:profilConnecte.username,uploadedBy:profilConnecte.uid,createdAt:serverTimestamp()});$("fileForm").reset();status("fileStatus","Document ajouté au Cloud DMA.");}catch(err){console.error(err);status("fileStatus","Envoi refusé ("+err.code+"). Vérifie les règles Storage et Firestore.",true);}finally{btn.disabled=false;}});
$("newsForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;try{await addDoc(collection(db,"news"),{title:$("newsTitle").value.trim(),body:$("newsBody").value.trim(),authorName:profilConnecte.username,createdAt:serverTimestamp()});$("newsForm").reset();status("adminStatus","Actualité publiée.");}catch(err){status("adminStatus","Publication impossible ("+err.code+").",true);}});
$("scheduleForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;try{await addDoc(collection(db,"schedules"),{group:$("scheduleGroup").value.trim(),day:$("scheduleDay").value.trim(),time:$("scheduleTime").value.trim(),place:$("schedulePlace").value.trim(),createdAt:serverTimestamp()});$("scheduleForm").reset();status("adminStatus","Horaire ajouté.");}catch(err){status("adminStatus","Ajout impossible ("+err.code+").",true);}});
$("userList")?.addEventListener("click",async e=>{const b=e.target.closest("[data-toggle-user]");if(!b||!estAdmin())return;const u=membresCache.find(x=>x.id===b.dataset.toggleUser);if(!u)return;try{await updateDoc(doc(db,"users",u.id),{active:u.active!==true});status("adminStatus","Statut du compte modifié.");}catch(err){status("adminStatus","Modification refusée ("+err.code+").",true);}});
function setInitialDashboard(){ $("dashboardStatus").textContent="Ton espace est prêt. Les actualités, messages et documents se mettent à jour automatiquement.";}
onAuthStateChanged(auth,async user=>{clearListeners();profilConnecte=null;if(!user){membresChatCache=[];$("conversationList").innerHTML="";$("activeChatPanel").classList.add("hidden");$("conversationListPanel").classList.remove("mobile-chat-open");loginButton.classList.remove("hidden");logoutButton.classList.add("hidden");$("gestionTab").classList.add("hidden");loadPublicData();pagePublique("accueil");return;}if(chargementProfil)return;chargementProfil=true;try{const snap=await getDoc(doc(db,"users",user.uid));if(!snap.exists())throw new Error("Profil DMA introuvable.");const p=snap.data();if(p.active!==true)throw new Error("Ce compte est désactivé.");const r=Array.isArray(p.roles)?p.roles:(p.role?[p.role]:[]);const valid=r.filter(x=>["admin","coach","danseur"].includes(x));if(!valid.length)throw new Error("Aucun rôle valide associé au compte.");profilConnecte={uid:user.uid,username:p.username||"Membre",roles:valid};loginButton.classList.add("hidden");logoutButton.classList.remove("hidden");$("userInfo").textContent="Connecté : "+profilConnecte.username+" — Rôles : "+valid.join(", ");$("dashboardInfo").textContent="Bienvenue "+profilConnecte.username+".";applyRoles(valid);setInitialDashboard();loadPublicData();loadMemberData();loadAdminData();pageMembre("tableauBord");}catch(err){console.error(err);$("userInfo").textContent=err.message||"Profil inaccessible.";await signOut(auth);}finally{chargementProfil=false;}});
if("serviceWorker"in navigator&&location.protocol==="https:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(console.warn));}
