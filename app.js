import { auth, db, firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, deleteUser, signInWithEmailAndPassword, signOut, onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, getDoc, collection, addDoc, onSnapshot, query, where, orderBy, serverTimestamp, updateDoc, deleteDoc, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

const $ = id => document.getElementById(id);
const loginDialog=$("loginDialog"), loginForm=$("loginForm"), loginButton=$("loginButton"), logoutButton=$("logoutButton"), loginError=$("loginError");
let profilConnecte=null, chargementProfil=false, authStateVersion=0, desabonnements=[], membresCache=[], membresChatCache=[], conversationsCache=[], conversationActive=null, annulerMessagesChat=null;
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
function renderNews(items){
 const root=$("newsList");
 root.innerHTML=items.length?sortNewest(items).map(n=>{
  const images=Array.isArray(n.images)?n.images:(n.imageUrl?[{url:n.imageUrl}]:[]);
  const gallery=images.length?'<div class="news-image-grid">'+images.map((img,i)=>'<a href="'+esc(img.url||"#")+'" target="_blank" rel="noopener"><img src="'+esc(img.url||"")+'" alt="'+esc(n.title||"Photo d’actualité DMA")+' — photo '+(i+1)+'" loading="lazy"></a>').join("")+'</div>':"";
  return '<article class="resource-card news-card"><h3>'+esc(n.title||"Actualité")+'</h3><p>'+esc(n.body||n.content||"")+'</p>'+gallery+'<small>'+esc(n.authorName||"DMA")+'</small></article>';
 }).join(""):'<p class="status-message">Aucune actualité publiée pour le moment.</p>';
 $("statNews").textContent=items.length;
}
function renderPhotoGallery(items){
 const root=$("photoGallery");if(!root)return;
 const photos=sortNewest(items);
 root.innerHTML=photos.length?'<div class="photo-grid">'+photos.map(p=>'<article class="photo-card"><a href="'+esc(p.url||"#")+'" target="_blank" rel="noopener"><img src="'+esc(p.url||"")+'" alt="'+esc(p.caption||"Photo DMA")+'" loading="lazy"></a><div class="photo-card-info"><p>'+esc(p.caption||"Souvenir DMA")+'</p><small>'+esc(p.uploader||"DMA")+'</small>'+(peutGerer()?'<button type="button" class="secondary-button photo-delete-button" data-delete-photo="'+esc(p.id)+'">Supprimer</button>':'')+'</div></article>').join("")+'</div>':'<p class="status-message">Aucune photo pour le moment. Les photos ajoutées par l’équipe DMA apparaîtront ici.</p>';
}
const horairesOfficiels=[["Éveil à la danse · 4–6 ans","Samedi","14h00–15h00","Complexe Paul Doumer, Remiremont","Maïly"],["Éveil à la danse · 4–6 ans","Samedi","15h00–16h00","Complexe Paul Doumer, Remiremont","Maïly"],["Éveil à la danse · 4–6 ans","Samedi","16h00–17h00","Complexe Paul Doumer, Remiremont","Maïly"],["Hip-hop · 6–8 ans","Lundi","18h00–19h00","Gymnase Charlet, Remiremont","Pierre"],["Moderne · 6–8 ans","Mardi","17h00–18h00","Complexe Paul Doumer, Remiremont","Madison"],["Hip-hop · 6–8 ans","Samedi","14h00–15h00","Salle Saint-Joseph, Vittel","Insaf"],["Moderne · 6–8 ans","Vendredi","17h30–18h30","Espace Belvédère, Remiremont","Tessa"],["Moderne · 6–8 ans","Mardi","17h00–18h00","Salle Saint-Joseph, Vittel","Tessa"],["Modern jazz · 6–8 ans","Mercredi","14h00–15h00","L’Orange Bleue, Saint-Nabord","Emma"],["Moderne · 9–11 ans","Jeudi","17h30–18h30","Complexe Paul Doumer, Remiremont","Mélanie"],["Hip-hop · 9–12 ans","Lundi","19h00–20h00","Gymnase Charlet, Remiremont","Pierre"],["Hip-hop · 9–12 ans","Samedi","15h00–16h00","Salle Saint-Joseph, Vittel","Insaf"],["Modern jazz · 9–12 ans","Mercredi","15h00–16h00","L’Orange Bleue, Saint-Nabord","Emma"],["Moderne · 9–12 ans","Vendredi","18h30–19h30","Espace Belvédère, Remiremont","Tessa"],["Moderne · 9–12 ans","Mardi","18h00–19h00","Salle Saint-Joseph, Vittel","Tessa"],["Moderne · 9–12 ans","Jeudi","17h30–18h30","Complexe Paul Doumer, Remiremont","Mélanie"],["Modern jazz · 11–14 ans","Mercredi","15h00–16h00","L’Orange Bleue, Saint-Nabord","Emma"],["Moderne · 11–15 ans","Vendredi","17h30–18h30","Complexe Paul Doumer, Remiremont","Emily"],["Moderne · 13–15 ans","Jeudi","18h30–19h30","Complexe Paul Doumer, Remiremont","Mélanie"],["Street girly · 12–17 ans","Jeudi","18h00–19h00","Espace Belvédère, Remiremont","Tessa"],["K-pop · 12–17 ans","Mardi","18h00–19h00","Complexe Paul Doumer, Remiremont","Luna"],["Hip-hop débutant · 12–17 ans","Samedi","10h00–11h00","Complexe Paul Doumer, Remiremont","Pierre"],["Hip-hop avancé · 12–17 ans","Samedi","11h00–12h00","Complexe Paul Doumer, Remiremont","Pierre"],["Urban lyrical · 12–17 ans","Vendredi","19h30–20h30","Espace Belvédère, Saint-Étienne-lès-Remiremont","Elena"],["Afro house · 12–17 ans","Vendredi","19h30–20h30","L’Orange Bleue, Saint-Nabord","Teka"],["Street dance · 12–17 ans","Mardi","19h00–20h00","Salle Saint-Joseph, Vittel","Tessa"],["Lyrical · 15 ans et +","Mardi","20h00–21h15","L’Orange Bleue, Saint-Nabord","Emily"],["Moderne · 15 ans et +","Mardi","21h15–22h30","L’Orange Bleue, Saint-Nabord","Emily"],["Modern jazz contemporain · 15 ans et +","Mardi","19h00–20h00","Complexe Paul Doumer, Remiremont","Emma"],["Street commercial · 15 ans et +","Mardi","20h00–21h00","Complexe Paul Doumer, Remiremont","Emma"],["Moderne · 16–18 ans","Jeudi","19h30–21h00","Complexe Paul Doumer, Remiremont","Mélanie"],["Lyrical adultes","Mardi","20h00–21h15","L’Orange Bleue, Saint-Nabord","Emily"],["Moderne adultes","Mardi","21h15–22h30","L’Orange Bleue, Saint-Nabord","Emily"],["Urban lyrical adultes","Vendredi","20h30–21h30","Espace Belvédère, Remiremont","Elena"],["Street dance adultes","Mercredi","20h00–21h30","L’Orange Bleue, Saint-Nabord","Pierre"],["Modern jazz contemporain adultes","Mardi","19h00–20h00","Complexe Paul Doumer, Remiremont","Emma"],["Street commercial adultes","Mardi","20h00–21h00","Complexe Paul Doumer, Remiremont","Emma"],["Afro house adultes","Vendredi","20h30–21h30","L’Orange Bleue, Saint-Nabord","Teka"],["Street dance adultes","Mardi","20h00–21h00","Gymnase Saint-Joseph, Vittel","Tessa"],["Hip-hop · 7–12 ans","Lundi","18h00–19h00","Rambervillers","Tessa"],["Danse moderne · 5–9 ans","Mercredi","13h00–14h00","Rambervillers","Tessa"],["Hip-hop · 7–10 ans","Mercredi","16h00–17h00","Saulxures-sur-Moselotte","Tessa"],["Éveil à la danse · 3–5 ans","Samedi","10h00–11h00","Le Val-d’Ajol","Tessa"],["Moderne · 4–6 ans","Samedi","11h00–12h00","Le Val-d’Ajol","Tessa"],["Street dance · 6 ans et +","Samedi","14h00–15h00","Gérardmer","Luna"],["Street dance · 10–17 ans (enfants)","Mercredi","14h00–15h00","Rambervillers","Tessa"],["Street dance · 10–17 ans (enfants)","Mercredi","17h00–18h00","Saulxures-sur-Moselotte","Tessa"],["Street dance · 12–17 ans","Mercredi","18h45–19h45","Golbey","Tessa"],["K-pop · 10 ans et +","Samedi","15h00–16h00","Gérardmer","Luna"],["Street dance · 10–17 ans (ados)","Lundi","19h30–20h30","Gérardmer","Luna"]].map((x,i)=>({group:x[0],day:x[1],time:x[2],place:x[3],coach:x[4],source:"DMA — saison 2026/2027",officialId:"dma-2026-2027-"+String(i+1).padStart(3,"0")}));
function renderSchedules(items){const root=$("scheduleList");const ordered=[...items].sort((a,b)=>["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"].indexOf(a.day)-["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"].indexOf(b.day)||String(a.time||"").localeCompare(String(b.time||"")));root.innerHTML=ordered.length?ordered.map(s=>'<article class="resource-card schedule-card"><h3>'+esc(s.group||s.title||"Groupe")+'</h3><p><strong>'+esc(s.day||"")+'</strong> · '+esc(s.time||"")+'</p><small>'+esc(s.place||"")+(s.coach?' · Avec '+esc(s.coach):"")+'</small></article>').join(""):'<p class="status-message">Aucun horaire publié pour le moment.</p>';renderAdminSchedules(ordered);}
function renderAdminSchedules(items){const root=$("adminScheduleList");if(!root)return;root.innerHTML=items.length?items.map(s=>'<article class="resource-card"><strong>'+esc(s.group||"Groupe")+'</strong><p>'+esc(s.day||"")+' · '+esc(s.time||"")+'</p><small>'+esc(s.place||"")+'</small><div class="schedule-form-actions"><button type="button" class="secondary-button" data-edit-schedule="'+esc(s.id)+'">Modifier</button><button type="button" class="secondary-button" data-delete-schedule="'+esc(s.id)+'">Supprimer</button></div></article>').join(""):'<p class="status-message">Aucun horaire enregistré.</p>';}
async function importerHorairesOfficiels(){for(const h of horairesOfficiels){const {officialId,...data}=h;const ref=doc(db,"schedules",officialId);const existing=await getDoc(ref);if(!existing.exists())await setDoc(ref,{...data,createdAt:serverTimestamp()});}}

const MOTS_INTERDITS_CHAT=/\b(connard|connarde|connards|connardes|conard|conarde|conards|conardes|conar|conare|conars|conares|connar|connare|connars|conn a r d|conne|connes|conasse|conasses|encule|enculee|encules|enculees|fdp|fils de pute|pute|putain|salope|salopes|batard|batarde|batards|batardes|ntm|tg|merdeux|merdeuse|ordure|ordures|dechet|dechets|vermine|sous-merde|trouduc|trou du cul|nique ta mere|nique ta race|ferme ta gueule|ta gueule|va te faire foutre|va crever|suicide-toi|sale (?:noir|arabe|blanc|juif|musulman|chretien|gitan|rom|pd|pede|gouine|handicape))\b|\b(?:je vais|on va) te (?:tuer|crever|tabasser|frapper|defoncer)\b|\b(?:je vais|on va) (?:te faire la peau|te casser la gueule)\b|\b(?:raciste|antisemite|homophobe|transphobe) de merde\b|\btu ne merites pas ta place ici\b|\btu n'as rien a faire ici\b|\btu ne sers a rien\b|\btu sers a rien\b|\btu es nul(?:le)?\b|\bt'es nul(?:le)?\b|\btu es mauvais(?:e)?(?: en danse| comme danseur(?:se)?s?)?\b|\bt'es mauvais(?:e)?(?: en danse| comme danseur(?:se)?s?)?\b|\btu danses comme une? (?:merde|pied)\b|\btu danses mal\b|\bpersonne ne veut de toi\b|\bpersonne veut de toi\b|\bdegag(?:e|es|ez)\b|\btu fais honte\b|\btu es une honte\b|\btu n'as pas le niveau\b|\btu ne vaux rien\b|\btu ne merites rien\b|\bferme-la\b/i;
function messageContientInsulte(value){
 let normalise=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
  .replace(/[0@$]/g,c=>({"0":"o","@":"a","$":"s"}[c]||c))
  .replace(/[1!]/g,"i").replace(/3/g,"e").replace(/4/g,"a").replace(/5/g,"s").replace(/7/g,"t")
  .replace(/[’']/g,"'").replace(/[._*]+/g,"").replace(/(.)\1{2,}/g,"$1$1");
 const compact=normalise.replace(/[^a-z]/g,"");
 return MOTS_INTERDITS_CHAT.test(normalise)||/\b(?:con+n?ard|con+n?ar|connasse|enculee?|salope|batard|pute|fdp)\b/i.test(compact);
}
function renderChatMessages(items){
 const root=$("messageList");if(!root)return;
 root.innerHTML=items.length?items.map(m=>{
  return '<article class="message-bubble '+(m.senderId===profilConnecte?.uid?"own":"")+'" data-chat-message="'+esc(m.id)+'"><small>'+esc(m.senderName||"Membre")+' · '+esc(m.createdAt?.toDate?.().toLocaleString("fr-FR")||"à l’instant")+'</small>'+(m.text?'<div>'+esc(m.text)+'</div>':"")+'</article>';
 }).join(""):'<p class="messenger-empty">Aucun message dans cette discussion. Envoie le premier !</p>';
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
 annulerMessagesChat=onSnapshot(q,s=>{messagesChatCourants=s.docs.map(d=>({id:d.id,...d.data()}));renderChatMessages(messagesChatCourants);},err=>status("messageStatus","Lecture impossible ("+err.code+"). Vérifie les règles Firestore.",true));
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
let usersManagementTab="active";
function renderUsers(items){
 membresCache=items;
 const existingDanceGroups=[...new Set(items.map(u=>(u.danceGroup||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
 const soloGroupSelect=$("newUserDanceGroup");
 if(soloGroupSelect){const current=soloGroupSelect.value;soloGroupSelect.innerHTML='<option value="">Aucun groupe</option>'+existingDanceGroups.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join("");soloGroupSelect.value=existingDanceGroups.includes(current)?current:"";}
 const term=($("userSearch")?.value||"").trim().toLocaleLowerCase("fr");
 const active=items.filter(u=>u.active===true);
 const inactive=items.filter(u=>u.active!==true);
 const selected=usersManagementTab==="inactive"?inactive:active;
 const filtered=selected.filter(u=>[u.username,u.displayName,u.email,u.role,u.danceGroup,...(u.roles||[])].filter(Boolean).join(" ").toLocaleLowerCase("fr").includes(term));
 const tabs='<div class="user-management-tabs" role="tablist" aria-label="Filtrer les comptes"><button type="button" class="secondary-button '+(usersManagementTab==="active"?"active":"")+'" data-user-tab="active" role="tab" aria-selected="'+(usersManagementTab==="active")+'">Comptes actifs ('+active.length+')</button><button type="button" class="secondary-button '+(usersManagementTab==="inactive"?"active":"")+'" data-user-tab="inactive" role="tab" aria-selected="'+(usersManagementTab==="inactive")+'">Comptes désactivés ('+inactive.length+')</button></div>';
 const cards=filtered.length?filtered.map(u=>{
  const memberRoles=Array.isArray(u.roles)&&u.roles.length?u.roles:[u.role||"danseur"];
  const canEdit=estAdmin()&&u.id!==profilConnecte.uid;
  return '<article class="resource-card user-card" data-profile-card="'+esc(u.id)+'"><button type="button" class="profile-open-button" data-open-profile="'+esc(u.id)+'"><strong>'+esc(u.username||u.displayName||"Membre")+'</strong><small>'+esc(memberRoles.join(", "))+(u.danceGroup?" · Groupe : "+esc(u.danceGroup):"")+' · '+(u.active===true?"Actif":"Désactivé")+'</small><span>Ouvrir le profil ▾</span></button><div class="profile-details" id="profile-details-'+esc(u.id)+'" hidden>'+(canEdit?'<fieldset class="role-picker"><legend>Rôles (plusieurs choix possibles)</legend><label><input type="checkbox" data-role-choice="danseur" '+(memberRoles.includes("danseur")?"checked":"")+'> Danseur / danseuse</label><label><input type="checkbox" data-role-choice="coach" '+(memberRoles.includes("coach")?"checked":"")+'> Coach</label><label><input type="checkbox" data-role-choice="admin" '+(memberRoles.includes("admin")?"checked":"")+'> Administrateur</label></fieldset><button type="button" class="secondary-button" data-save-roles="'+esc(u.id)+'">Enregistrer les rôles</button><label>Groupe de danse<select data-dance-group="'+esc(u.id)+'"><option value="">Aucun groupe</option>'+existingDanceGroups.map(g=>'<option value="'+esc(g)+'" '+(u.danceGroup===g?"selected":"")+'>'+esc(g)+'</option>').join("")+'</select></label><button type="button" class="secondary-button" data-save-dance-group="'+esc(u.id)+'">Enregistrer le groupe</button><button type="button" class="secondary-button" data-toggle-user="'+esc(u.id)+'">'+(u.active===true?"Désactiver":"Réactiver")+'</button>':'<p>Identifiant du profil : '+esc(u.id)+'</p>')+'</div></article>';
 }).join(""):'<p class="status-message">'+(selected.length?"Aucun profil correspondant.":"Aucun compte dans cet onglet.")+'</p>';
 $("userList").innerHTML=tabs+cards;
}
function horairesAvecDonneesOfficielles(documents=[]){const enregistres=documents.map(d=>({id:d.id,...d.data()}));const officiels=horairesOfficiels.map(h=>{const existant=enregistres.find(s=>s.id===h.officialId||s.officialId===h.officialId);return existant?{...h,...existant,id:existant.id}:{...h,id:h.officialId};});const ajoutes=enregistres.filter(s=>!horairesOfficiels.some(h=>h.officialId===s.id||h.officialId===s.officialId));return [...officiels,...ajoutes];}
function renderPublicShows(snapshot){const cards=snapshot.empty?'<p class="status-message">Aucun programme publié pour le moment.</p>':snapshot.docs.map(d=>'<article class="resource-card"><h3>'+esc(d.data().title||"Programme DMA")+'</h3><p>'+esc(d.data().description||"")+'</p></article>').join("");const pub=$("publicShowList");if(pub)pub.innerHTML=cards;const member=$("showList");if(member)member.innerHTML=cards;}
function loadPublicData(){subscribe("news",s=>renderNews(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("newsList").textContent="Lecture des actualités indisponible.";});subscribe("photos",s=>renderPhotoGallery(s.docs.map(d=>({id:d.id,...d.data()}))),()=>{$("photoGallery").textContent="Lecture des photos indisponible.";});subscribe("shows",renderPublicShows,()=>{const msg='<p class="status-message">Lecture des programmes indisponible.</p>';if($("publicShowList"))$("publicShowList").innerHTML=msg;if($("showList"))$("showList").innerHTML=msg;});renderSchedules(horairesAvecDonneesOfficielles());subscribe("schedules",s=>renderSchedules(horairesAvecDonneesOfficielles(s.docs)),()=>renderSchedules(horairesAvecDonneesOfficielles()));}
function loadMemberData(){
 const directoryQuery=query(collection(db,"users"),where("active","==",true));
 const stopDirectory=onSnapshot(directoryQuery,s=>{membresChatCache=s.docs.map(d=>({id:d.id,...d.data()}));renderMemberChoices();},e=>status("conversationStatus","Annuaire indisponible ("+e.code+").",true));desabonnements.push(stopDirectory);
 const chatsQuery=query(collection(db,"conversations"),where("participants","array-contains",profilConnecte.uid));
 const stopChats=onSnapshot(chatsQuery,s=>{conversationsCache=s.docs.map(d=>({id:d.id,...d.data()}));renderConversationList();if(conversationActive){const fresh=conversationsCache.find(c=>c.id===conversationActive.id);if(fresh){conversationActive=fresh;$("activeChatTitle").textContent=nomConversation(fresh);}}},e=>status("conversationStatus","Lecture des discussions refusée ("+e.code+").",true));desabonnements.push(stopChats);

 subscribe("shows",s=>{$("showList").innerHTML=s.empty?'<p class="status-message">Aucun programme publié.</p>':s.docs.map(d=>'<article class="resource-card"><h3>'+esc(d.data().title||"Programme DMA")+'</h3><p>'+esc(d.data().description||"")+'</p></article>').join("");});
}
function renderMessageReports(items){
 const root=$("messageReportsList");if(!root)return;
 const pending=items.filter(x=>x.status!=="reviewed");
 root.innerHTML=pending.length?pending.map(x=>'<article class="resource-card"><strong>Signalement · '+esc(x.senderName||"Membre")+'</strong><p>'+esc(x.messageText||"Message non disponible")+'</p><small>Motif : '+esc(x.reason||"Non précisé")+'</small><div class="schedule-form-actions"><button type="button" class="secondary-button" data-review-report="'+esc(x.id)+'">Marquer comme traité</button><button type="button" class="secondary-button" data-remove-reported="'+esc(x.conversationId)+'|'+esc(x.messageId)+'|'+esc(x.id)+'">Supprimer le message</button></div></article>').join(""):'<p class="status-message">Aucun signalement en attente.</p>';
}
function loadAdminData(){if(!peutGerer())return;if(estAdmin())subscribe("messageReports",s=>renderMessageReports(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("adminStatus","Lecture des signalements impossible ("+e.code+").",true));subscribe("users",s=>renderUsers(s.docs.map(d=>({id:d.id,...d.data()}))),e=>status("adminStatus","Lecture des comptes impossible ("+e.code+").",true));importerHorairesOfficiels().then(()=>status("scheduleFormStatus","Horaires enregistrés dans l’application.")).catch(e=>{console.error(e);status("scheduleFormStatus","Import impossible ("+(e.code||"erreur") +"). Vérifie les droits Firestore.",true);});}
function applyRoles(r){$("adminMessageReportsPanel")?.classList.toggle("hidden",!estAdmin());$("gestionTab").classList.toggle("hidden",!peutGerer());$("adminNewsPanel").classList.toggle("hidden",!peutGerer());$("adminSchedulePanel").classList.toggle("hidden",!peutGerer());$("adminUsersPanel").classList.toggle("hidden",!estAdmin());$("cloudControls")?.classList.toggle("hidden",!peutGerer());$("accountManagement").textContent=estAdmin()?"Administrateur : actualités, horaires, comptes et documents.": "Coach : publication des actualités, horaires et documents. La gestion des comptes reste réservée aux administrateurs.";}

const soloCreateForm=$("createUserForm");
soloCreateForm?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!estAdmin()){
    status("accountStatus","Création refusée : reconnecte-toi avec un compte administrateur DMA.",true);
    return;
  }
  const btn=e.submitter || soloCreateForm.querySelector('[type="submit"]');
  const displayName=$("newUserName").value.trim();
  const roles=[...document.querySelectorAll('input[name="newUserRoles"]:checked')].map(input=>input.value);
  const rolesAutorises=["danseur","coach","admin"];
  if(displayName.length<2||displayName.length>80||!roles.length||roles.some(r=>!rolesAutorises.includes(r))){
    status("accountStatus","Indique le nom complet et sélectionne au moins un rôle.",true);
    return;
  }
  btn.disabled=true;btn.textContent="Création…";
  status("accountStatus","Génération de l’identifiant et du mot de passe, puis création du compte…");
  try{
    const danceGroup=$("newUserDanceGroup")?.value||"";
    const credentials=await createOneMemberAccount(displayName,roles,profilConnecte.uid,danceGroup);
    soloCreateForm.reset();
    status("accountStatus","Compte créé avec succès !\\nNom : "+credentials.displayName+"\\nIdentifiant : "+credentials.username+"\\nMot de passe provisoire : "+credentials.password+"\\n\\nNote ces identifiants et transmets-les au membre. Le mot de passe pourra être changé après connexion.");
  }catch(err){
    console.error("Création du compte DMA :",err);
    const code=err.code||"";
    const message=code.includes("permission-denied")?"Firebase refuse l’enregistrement du profil. Vérifie les règles Firestore publiées."
      :code.includes("weak-password")?"Le mot de passe généré a été refusé. Réessaie."
      :code.includes("network-request-failed")||code.includes("unavailable")?"Connexion à Firebase impossible. Réessaie plus tard."
      :"Création impossible ("+(code||err.message||"erreur inconnue")+").";
    status("accountStatus",message+" (détail : "+(err.code||err.message||"inconnu")+")",true);
  }finally{
    try{await signOut(authCompteDMA);}catch(cleanupError){console.warn("Fermeture de la session secondaire :",cleanupError);}
    btn.disabled=false;btn.textContent="Créer le compte";
  }
});


$("changePasswordForm")?.addEventListener("submit",async e=>{e.preventDefault();const current=$("currentAccountPassword").value,next=$("newAccountPassword").value,confirm=$("confirmAccountPassword").value,user=auth.currentUser;if(!user){status("passwordChangeStatus","Reconnecte-toi pour modifier ton mot de passe.",true);return;}if(next.length<8||next.length>128){status("passwordChangeStatus","Le nouveau mot de passe doit contenir entre 8 et 128 caractères.",true);return;}if(next!==confirm){status("passwordChangeStatus","Les deux nouveaux mots de passe ne correspondent pas.",true);return;}if(next===current){status("passwordChangeStatus","Choisis un mot de passe différent de l'ancien.",true);return;}try{const credential=EmailAuthProvider.credential(user.email,current);await reauthenticateWithCredential(user,credential);await updatePassword(user,next);$("changePasswordForm").reset();status("passwordChangeStatus","Mot de passe modifié avec succès.");}catch(err){console.error(err);status("passwordChangeStatus",err.code==="auth/wrong-password"||err.code==="auth/invalid-credential"?"Le mot de passe actuel est incorrect.":err.code==="auth/requires-recent-login"?"Reconnecte-toi puis réessaie.":"Modification impossible ("+(err.code||"erreur inconnue")+").",true);}});
$("recoveryDetailsForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!profilConnecte)return;const email=$("recoveryEmail").value.trim().toLowerCase(),phone=$("recoveryPhone").value.trim();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){status("recoveryDetailsStatus","Adresse e-mail invalide.",true);return;}try{await setDoc(doc(db,"privateAccountData",profilConnecte.uid),{recoveryEmail:email,recoveryPhone:phone,updatedAt:serverTimestamp()},{merge:true});status("recoveryDetailsStatus","Coordonnées enregistrées.");}catch(err){status("recoveryDetailsStatus","Enregistrement impossible ("+err.code+"). Vérifie les règles Firestore.",true);}});
$("forgotPasswordButton")?.addEventListener("click",()=>{$("forgotPasswordInfo").textContent="La connexion DMA utilise un identifiant interne. La réinitialisation automatique par e-mail nécessite encore un service sécurisé d'envoi et de vérification. Pour le moment, contacte un administrateur DMA pour réinitialiser ton accès.";});
$("newConversationButton")?.addEventListener("click",()=>{$("newConversationPanel").classList.toggle("hidden");renderMemberChoices();});
$("conversationList")?.addEventListener("click",e=>{const b=e.target.closest("[data-open-conversation]");if(!b)return;const c=conversationsCache.find(x=>x.id===b.dataset.openConversation);if(c)ouvrirConversation(c);});
$("newConversationForm")?.addEventListener("submit",e=>{e.preventDefault();creerConversation(e.submitter?.dataset.createChat||"direct");});
$("backToConversations")?.addEventListener("click",()=>{$("conversationListPanel").classList.remove("mobile-chat-open");$("activeChatPanel").classList.add("hidden");if(annulerMessagesChat){annulerMessagesChat();annulerMessagesChat=null;}conversationActive=null;renderConversationList();});
$("messageReportsList")?.addEventListener("click",async e=>{
 const review=e.target.closest("[data-review-report]");
 const remove=e.target.closest("[data-remove-reported]");
 try{
  if(review){await updateDoc(doc(db,"messageReports",review.dataset.reviewReport),{status:"reviewed",reviewedAt:serverTimestamp(),reviewedBy:profilConnecte.uid});status("adminStatus","Signalement marqué comme traité.");}
  if(remove){const [conversationId,messageId,reportId]=remove.dataset.removeReported.split("|");await deleteDoc(doc(db,"conversations",conversationId,"messages",messageId));await updateDoc(doc(db,"messageReports",reportId),{status:"reviewed",reviewedAt:serverTimestamp(),reviewedBy:profilConnecte.uid});status("adminStatus","Message supprimé et signalement traité.");}
 }catch(err){console.error(err);status("adminStatus","Action impossible ("+err.code+").",true);}
});
let messageMenuTarget=null,longPressTimer=null,longPressTriggered=false;
function fermerMenuMessage(){const menu=$("chatMessageMenu");if(menu)menu.hidden=true;messageMenuTarget=null;}
async function agirSurMessage(action){
 const m=messageMenuTarget;if(!m||!conversationActive||!profilConnecte)return;
 fermerMenuMessage();
 if(action==="report"){
  const reason=window.prompt("Pourquoi souhaites-tu signaler ce message ? (facultatif)","Message inapproprié");
  if(reason===null)return;
  try{await addDoc(collection(db,"messageReports"),{conversationId:conversationActive.id,messageId:m.id,reporterId:profilConnecte.uid,messageText:m.text||"",senderName:m.senderName||"Membre",reason:reason.trim().slice(0,300),status:"pending",createdAt:serverTimestamp()});status("messageStatus","Signalement transmis aux administrateurs.");}
  catch(err){console.error(err);status("messageStatus","Signalement impossible ("+err.code+").",true);}
  return;
 }
 if(action==="delete"){
  if(!confirm("Supprimer définitivement ce message ?"))return;
  try{
   await deleteDoc(doc(db,"conversations",conversationActive.id,"messages",m.id));
   status("messageStatus","Message supprimé.");
  }catch(err){console.error(err);status("messageStatus","Suppression refusée ("+err.code+").",true);}
 }
}
function ouvrirMenuMessage(messageId,x,y){
 const m=messagesChatCourants.find(item=>item.id===messageId);if(!m)return;
 messageMenuTarget=m;
 const menu=$("chatMessageMenu");if(!menu)return;
 const canDelete=m.senderId===profilConnecte?.uid||estAdmin();
 menu.innerHTML='<button type="button" data-chat-action="report">Signaler</button>'+(canDelete?'<button type="button" data-chat-action="delete">Supprimer</button>':"");
 menu.hidden=false;
 menu.style.left=Math.max(8,Math.min(x,window.innerWidth-menu.offsetWidth-8))+"px";
 menu.style.top=Math.max(8,Math.min(y,window.innerHeight-menu.offsetHeight-8))+"px";
}
let messagesChatCourants=[];
$("messageList")?.addEventListener("contextmenu",e=>{
 const bubble=e.target.closest("[data-chat-message]");if(!bubble)return;
 e.preventDefault();ouvrirMenuMessage(bubble.dataset.chatMessage,e.clientX,e.clientY);
});
$("messageList")?.addEventListener("pointerdown",e=>{
 const bubble=e.target.closest("[data-chat-message]");if(!bubble||e.pointerType!=="touch")return;
 longPressTriggered=false;clearTimeout(longPressTimer);
 longPressTimer=setTimeout(()=>{longPressTriggered=true;ouvrirMenuMessage(bubble.dataset.chatMessage,e.clientX,e.clientY);},550);
});
["pointerup","pointercancel","pointermove"].forEach(type=>$("messageList")?.addEventListener(type,()=>clearTimeout(longPressTimer),{passive:true}));
$("messageList")?.addEventListener("click",e=>{if(longPressTriggered){e.preventDefault();e.stopPropagation();longPressTriggered=false;}});
$("chatMessageMenu")?.addEventListener("click",e=>{const b=e.target.closest("[data-chat-action]");if(b)agirSurMessage(b.dataset.chatAction);});
document.addEventListener("click",e=>{if(!e.target.closest("#chatMessageMenu"))fermerMenuMessage();});
window.addEventListener("scroll",fermerMenuMessage,true);
$("messageForm")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!profilConnecte||!conversationActive){status("messageStatus","Choisis d’abord une discussion.",true);return;}
 const text=$("messageText").value.trim();if(!text)return;
 if(messageContientInsulte(text)){status("messageStatus","Message bloqué : ce terme n’est pas autorisé dans la messagerie DMA.",true);return;}
 const btn=$("sendMessageButton");btn.disabled=true;
 try{
  await addDoc(collection(db,"conversations",conversationActive.id,"messages"),{text,senderId:profilConnecte.uid,senderName:profilConnecte.username,createdAt:serverTimestamp()});
  await updateDoc(doc(db,"conversations",conversationActive.id),{lastMessage:text.slice(0,160),lastMessageAt:serverTimestamp(),lastSenderId:profilConnecte.uid});
  $("messageText").value="";status("messageStatus","Message envoyé.");
 }catch(err){console.error(err);status("messageStatus",err.code==="permission-denied"?"Envoi refusé par les règles de sécurité.":"Envoi impossible ("+err.code+").",true);}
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
$("newsForm")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!peutGerer())return;
 const files=[...($("newsPhotos").files||[])],btn=e.submitter,uploaded=[];
 const allowed=["image/jpeg","image/png","image/webp"];
 if(files.length>10){status("newsPhotoStatus","Ajoute au maximum 10 photos par actualité.",true);return;}
 const invalid=files.find(f=>!allowed.includes(f.type)||f.size>8*1024*1024);
 if(invalid){status("newsPhotoStatus","Format non accepté ou photo trop volumineuse : "+invalid.name+". Utilise JPG, PNG ou WebP de 8 Mo maximum.",true);return;}
 if(btn)btn.disabled=true;status("newsPhotoStatus",files.length?"Envoi des photos…":"Publication…");
 try{
  for(let i=0;i<files.length;i++){
   const file=files[i],safe=file.name.replace(/[^a-zA-Z0-9._() -]/g,"_"),path="public/news/"+Date.now()+"_"+i+"_"+safe,storageRef=ref(storage,path);
   await uploadBytes(storageRef,file,{contentType:file.type});
   const url=await getDownloadURL(storageRef);
   uploaded.push({url,storagePath:path,name:file.name});
   status("newsPhotoStatus","Photo "+(i+1)+"/"+files.length+" envoyée…");
  }
  await addDoc(collection(db,"news"),{title:$("newsTitle").value.trim(),body:$("newsBody").value.trim(),images:uploaded,authorName:profilConnecte.username,createdAt:serverTimestamp()});
  $("newsForm").reset();status("newsPhotoStatus","");status("adminStatus","Actualité publiée"+(uploaded.length?" avec "+uploaded.length+" photo(s).":"."));
 }catch(err){
  await Promise.all(uploaded.map(img=>deleteObject(ref(storage,img.storagePath)).catch(()=>{})));
  console.error("Publication actualité DMA :",err);
  status("adminStatus","Publication impossible ("+(err.code||"erreur inconnue")+").",true);
 }finally{if(btn)btn.disabled=false;}
});
$("scheduleForm")?.addEventListener("submit",async e=>{e.preventDefault();if(!peutGerer())return;const id=$("scheduleEditId").value.trim();const payload={group:$("scheduleGroup").value.trim(),day:$("scheduleDay").value.trim(),time:$("scheduleTime").value.trim(),place:$("schedulePlace").value.trim(),updatedAt:serverTimestamp()};try{if(id){await updateDoc(doc(db,"schedules",id),payload);status("scheduleFormStatus","Horaire modifié.");}else{await addDoc(collection(db,"schedules"),{...payload,createdAt:serverTimestamp()});status("scheduleFormStatus","Horaire ajouté.");}$("scheduleForm").reset();$("scheduleEditId").value="";$("scheduleSubmitButton").textContent="Ajouter l’horaire";$("scheduleCancelEdit").classList.add("hidden");}catch(err){status("scheduleFormStatus","Enregistrement impossible ("+err.code+").",true);}});
$("scheduleCancelEdit")?.addEventListener("click",()=>{$("scheduleForm").reset();$("scheduleEditId").value="";$("scheduleSubmitButton").textContent="Ajouter l’horaire";$("scheduleCancelEdit").classList.add("hidden");});
$("adminScheduleList")?.addEventListener("click",async e=>{const edit=e.target.closest("[data-edit-schedule]");const del=e.target.closest("[data-delete-schedule]");if(edit){const id=edit.dataset.editSchedule;const snap=await getDoc(doc(db,"schedules",id));if(!snap.exists())return;const d=snap.data();$("scheduleEditId").value=id;$("scheduleGroup").value=d.group||"";for(const [field,value] of [["scheduleDay",d.day||""],["scheduleTime",d.time||""]]){const select=$(field);if(value&&!Array.from(select.options).some(o=>o.value===value)){const option=document.createElement("option");option.value=value;option.textContent=value+" (horaire existant)";select.append(option);}select.value=value;}$("schedulePlace").value=d.place||"";$("scheduleSubmitButton").textContent="Enregistrer les modifications";$("scheduleCancelEdit").classList.remove("hidden");$("scheduleGroup").focus();}else if(del&&peutGerer()&&confirm("Supprimer définitivement cet horaire ?")){try{await deleteDoc(doc(db,"schedules",del.dataset.deleteSchedule));status("scheduleFormStatus","Horaire supprimé.");}catch(err){status("scheduleFormStatus","Suppression impossible ("+err.code+").",true);}}});
$("userSearch")?.addEventListener("input",()=>renderUsers(membresCache));
$("userList")?.addEventListener("click",e=>{const tab=e.target.closest("[data-user-tab]");if(!tab)return;usersManagementTab=tab.dataset.userTab;renderUsers(membresCache);});
$("userList")?.addEventListener("click",async e=>{const open=e.target.closest("[data-open-profile]");if(open){const id=open.dataset.openProfile,details=$("profile-details-"+id);if(details){details.hidden=!details.hidden;open.setAttribute("aria-expanded",String(!details.hidden));open.querySelector("span").textContent=details.hidden?"Ouvrir le profil ▾":"Fermer le profil ▴";}return;}if(!estAdmin())return;const save=e.target.closest("[data-save-roles]");if(save){const id=save.dataset.saveRoles,u=membresCache.find(x=>x.id===id),details=$("profile-details-"+id);if(!u||!details)return;const roles=[...details.querySelectorAll("[data-role-choice]:checked")].map(x=>x.dataset.roleChoice);if(!roles.length){status("adminStatus","Choisis au moins un rôle.",true);return;}try{await updateDoc(doc(db,"users",id),{roles,role:roles[0]});status("adminStatus","Rôles de "+(u.username||"ce membre")+" enregistrés : "+roles.join(", ")+".");}catch(err){status("adminStatus","Modification des rôles refusée ("+err.code+").",true);}return;}const saveGroup=e.target.closest("[data-save-dance-group]");if(saveGroup){const id=saveGroup.dataset.saveDanceGroup,u=membresCache.find(x=>x.id===id),details=$("profile-details-"+id),select=details?.querySelector("[data-dance-group]");if(!u||!select)return;const danceGroup=select.value.trim();try{await updateDoc(doc(db,"users",id),{danceGroup});status("adminStatus",danceGroup?"Groupe « "+danceGroup+" » attribué à "+(u.displayName||u.username||"ce membre")+".":"Membre retiré de son groupe.");}catch(err){status("adminStatus","Modification du groupe refusée ("+err.code+").",true);}return;}const b=e.target.closest("[data-toggle-user]");if(!b)return;const u=membresCache.find(x=>x.id===b.dataset.toggleUser);if(!u)return;try{await updateDoc(doc(db,"users",u.id),{active:u.active!==true});status("adminStatus","Statut du compte modifié.");}catch(err){status("adminStatus","Modification refusée ("+err.code+").",true);}});
function setInitialDashboard(){ $("dashboardStatus").textContent="Ton espace est prêt. Les actualités, messages et documents se mettent à jour automatiquement.";}
onAuthStateChanged(auth,async user=>{
  const version=++authStateVersion;
  clearListeners();
  profilConnecte=null;
  if(!user){
    chargementProfil=false;
    membresChatCache=[];
    $("conversationList").innerHTML="";
    $("activeChatPanel").classList.add("hidden");
    $("conversationListPanel").classList.remove("mobile-chat-open");
    loginButton.classList.remove("hidden");
    logoutButton.classList.add("hidden");
    $("gestionTab").classList.add("hidden");
    loadPublicData();
    pagePublique("accueil");
    return;
  }
  chargementProfil=true;
  try{
    const snap=await getDoc(doc(db,"users",user.uid));
    if(version!==authStateVersion)return;
    if(!snap.exists())throw new Error("Profil DMA introuvable.");
    const p=snap.data();
    if(p.active!==true)throw new Error("Ce compte est désactivé.");
    const roleSource=Array.isArray(p.roles)?p.roles:(typeof p.roles==="string"?[p.roles]:[]);
    const r=[...roleSource,p.role,p.roleName,p.accountRole].filter(x=>typeof x==="string").map(x=>x.trim().toLowerCase());
    const valid=[...new Set(r.map(x=>({"administrateur":"admin","administrator":"admin","administration":"admin","entraîneur":"coach","entraineur":"coach"}[x]||x)).filter(x=>["admin","coach","danseur"].includes(x)))];
    if(p.isAdmin===true&&!valid.includes("admin"))valid.push("admin");
    if(!valid.length)throw new Error("Aucun rôle valide associé au compte.");
    profilConnecte={uid:user.uid,username:p.username||"Membre",roles:valid};
    getDoc(doc(db,"privateAccountData",user.uid)).then(privateSnap=>{
      if(version!==authStateVersion||!privateSnap.exists())return;
      $("recoveryEmail").value=privateSnap.data().recoveryEmail||"";
      $("recoveryPhone").value=privateSnap.data().recoveryPhone||"";
    }).catch(err=>console.warn("Coordonnées privées non chargées",err));
    loginButton.classList.add("hidden");
    logoutButton.classList.remove("hidden");
    $("userInfo").textContent="Connecté : "+profilConnecte.username+" — Rôles : "+valid.join(", ");
    $("dashboardInfo").textContent="Bienvenue "+profilConnecte.username+".";
    applyRoles(valid);
    setInitialDashboard();
    loadPublicData();
    loadMemberData();
    loadAdminData();
    pageMembre("tableauBord");
    if(loginDialog?.open)loginDialog.close();
    if(loginForm)loginForm.reset();
    if(loginError)loginError.textContent="";
  }catch(err){
    if(version!==authStateVersion)return;
    console.error("Échec du chargement du profil DMA :",err);
    const detail=err.code==="permission-denied"?"Accès Firestore refusé : publie les règles Firestore corrigées dans la console Firebase.":(err.message||"Profil inaccessible.");
    $("userInfo").textContent="Connexion Firebase réussie, mais chargement du profil impossible : "+detail;
    if(loginError)loginError.textContent="Connexion reconnue, mais profil DMA inaccessible : "+detail;
    loginButton.classList.remove("hidden");
    logoutButton.classList.remove("hidden");
    pagePublique("accueil");
    if(loginDialog&&!loginDialog.open)loginDialog.showModal();
  }finally{
    if(version===authStateVersion)chargementProfil=false;
  }
});
if("serviceWorker"in navigator&&location.protocol==="https:"){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(console.warn));}


let batchCredentialsText="";
function makeTemporaryPassword(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const values=new Uint32Array(20);
  crypto.getRandomValues(values);
  return Array.from(values,v=>chars[v%chars.length]).join("");
}
function makeDancerUsername(name){
  const base=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g,".").replace(/^\.+|\.+$/g,"").slice(0,30);
  return base.length>=3?base:"danseur";
}
async function createOneMemberAccount(displayName,memberRoles,adminUid,danceGroup=""){
  const base=makeDancerUsername(displayName);
  for(let attempt=1;attempt<=30;attempt++){
    const suffix=attempt===1?"":"."+attempt;
    const username=base.slice(0,40-suffix.length)+suffix;
    const password=makeTemporaryPassword();
    let newUser=null;
    try{
      const credential=await createUserWithEmailAndPassword(authCompteDMA,identifiantVersEmail(username),password);
      newUser=credential.user;
      await setDoc(doc(db,"users",newUser.uid),{
        displayName,username,roles:memberRoles,...(danceGroup?{danceGroup}:{}),active:true,
        createdAt:serverTimestamp(),createdBy:adminUid
      });
      return {displayName,username,password};
    }catch(error){
      if(newUser){
        try{await deleteUser(newUser);}catch(cleanupError){console.error("Nettoyage du compte DMA impossible :",cleanupError);}
      }
      if(error.code==="auth/email-already-in-use"||error.code==="auth/credential-already-in-use")continue;
      throw error;
    }finally{
      try{await signOut(authCompteDMA);}catch(cleanupError){console.warn("Fermeture de la session secondaire :",cleanupError);}
    }
  }
  throw new Error("Impossible de trouver un identifiant disponible pour "+displayName+".");
}
async function createOneDancerAccount(displayName,adminUid,danceGroup=""){
  return createOneMemberAccount(displayName,["danseur"],adminUid,danceGroup);
}
window.dmaCreateDancerAccountsBatch=async function(names,danceGroup=""){
  if(!estAdmin())throw new Error("Action réservée aux administrateurs.");
  if(!Array.isArray(names)||!names.length||names.length>25||names.some(n=>typeof n!=="string"||n.trim().length<2||n.trim().length>80)){
    throw new Error("La liste doit contenir de 1 à 25 noms (2 à 80 caractères chacun).");
  }
  const group=String(danceGroup||"").trim();
  if(group.length>80)throw new Error("Le nom du groupe ne peut pas dépasser 80 caractères.");
  const created=[],failed=[];
  for(const rawName of names){
    const displayName=rawName.trim();
    try{created.push(await createOneDancerAccount(displayName,profilConnecte.uid,group));}
    catch(error){failed.push({name:displayName,reason:error.code||error.message||"erreur inconnue"});}
  }
  return {created,failed};
};

$("batchDancerForm")?.addEventListener("submit",async e=>{
  e.preventDefault();
  if(!estAdmin()){
    status("batchDancerStatus","Action réservée aux administrateurs.",true);
    return;
  }
  const names=$("batchDancerNames").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const danceGroup=$("batchDanceGroup").value.trim();
  if(danceGroup.length>80){status("batchDancerStatus","Le nom du groupe ne peut pas dépasser 80 caractères.",true);return;}
  if(!names.length||names.length>25||names.some(n=>n.length<2||n.length>80)){
    status("batchDancerStatus","Entre 1 et 25 noms, avec 2 à 80 caractères par nom.",true);
    return;
  }
  if(!confirm("Créer "+names.length+" compte(s) danseur(s)"+(danceGroup?" pour le groupe « "+danceGroup+" »":" sans groupe précisé")+" ? Les mots de passe seront affichés une seule fois."))return;
  const btn=e.submitter||$("batchDancerForm").querySelector('[type="submit"]');
  btn.disabled=true;
  btn.textContent="Création des comptes…";
  $("batchDancerResults").replaceChildren();
  $("copyBatchCredentials").classList.add("hidden");
  batchCredentialsText="";
  status("batchDancerStatus","Création des comptes en cours… Ne ferme pas cette page.");
  const created=[];
  const failed=[];
  try{
    for(let i=0;i<names.length;i++){
      status("batchDancerStatus","Création du compte "+(i+1)+" sur "+names.length+"…");
      try{
        created.push(await createOneDancerAccount(names[i],profilConnecte.uid,danceGroup));
      }catch(error){
        console.error("Création du compte danseur :",names[i],error);
        failed.push({name:names[i],reason:error.code||error.message||"erreur inconnue"});
      }
    }
    const resultBox=$("batchDancerResults");
    resultBox.replaceChildren();
    created.forEach(account=>{
      const card=document.createElement("article");
      card.className="resource-card";
      const title=document.createElement("strong");
      title.textContent=account.displayName;
      const login=document.createElement("p");
      login.textContent="Identifiant : "+account.username;
      const password=document.createElement("p");
      password.textContent="Mot de passe provisoire : "+account.password;
      const group=document.createElement("p");
      group.textContent="Groupe de danse : "+(account.danceGroup||"Non renseigné");
      card.append(title,group,login,password);
      resultBox.append(card);
    });
    batchCredentialsText=created.map(x=>x.displayName+" | Groupe : "+(x.danceGroup||"Non renseigné")+" | Identifiant : "+x.username+" | Mot de passe provisoire : "+x.password).join("\n");
    $("copyBatchCredentials").classList.toggle("hidden",!created.length);
    $("batchDancerNames").value=failed.map(x=>x.name).join("\n");
    if(failed.length){
      status("batchDancerStatus",created.length+" compte(s) créé(s). "+failed.length+" échec(s) : "+failed.map(x=>x.name+" ("+x.reason+")").join(" ; "),true);
    }else{
      status("batchDancerStatus",created.length+" compte(s) danseur(s) créé(s). Copie et conserve les identifiants maintenant : les mots de passe ne seront pas enregistrés en clair.");
    }
  }finally{
    try{await signOut(authCompteDMA);}catch(cleanupError){console.warn(cleanupError);}
    btn.disabled=false;
    btn.textContent="Préparer et créer les comptes";
  }
});
$("copyBatchCredentials")?.addEventListener("click",async()=>{
  if(!batchCredentialsText)return;
  try{
    await navigator.clipboard.writeText(batchCredentialsText);
    status("batchDancerStatus","Identifiants copiés. Conserve-les dans un endroit sûr.");
  }catch(error){
    status("batchDancerStatus","Copie automatique impossible. Sélectionne les identifiants affichés.",true);
  }
});
