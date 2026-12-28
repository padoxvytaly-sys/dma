import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, getDoc, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const API="https://dma-assistant.padoxvytaly.workers.dev";
const $=id=>document.getElementById(id);
let profile=null, history=[], pending=null, busy=false;
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const styles=`
#dmaAssistantLauncher{position:fixed;right:22px;bottom:22px;z-index:9000;border:0;border-radius:999px;padding:13px 18px;background:linear-gradient(135deg,#8b5cf6,#ec4899);color:#fff;font-weight:800;box-shadow:0 8px 28px #0005;cursor:pointer}
#dmaAssistantPanel{position:fixed;right:20px;bottom:82px;width:min(390px,calc(100vw - 28px));height:min(590px,calc(100vh - 115px));z-index:9001;background:#111827;color:#f8fafc;border:1px solid #475569;border-radius:18px;box-shadow:0 18px 55px #0008;display:none;overflow:hidden;font:14px/1.45 system-ui,sans-serif}
#dmaAssistantPanel.open{display:flex;flex-direction:column}
#dmaAssistantPanel *{box-sizing:border-box}
.dma-ai-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;background:#1e293b;border-bottom:1px solid #334155}
.dma-ai-head strong{font-size:16px}.dma-ai-head small{display:block;color:#a5b4fc}
.dma-ai-close{background:transparent;color:#fff;border:0;font-size:24px;cursor:pointer}
#dmaAssistantMessages{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.dma-ai-bubble{max-width:92%;padding:10px 12px;border-radius:13px;white-space:pre-wrap;overflow-wrap:anywhere}
.dma-ai-bubble.user{align-self:flex-end;background:#6d4ad4}.dma-ai-bubble.assistant{align-self:flex-start;background:#263449}
.dma-ai-actions{align-self:stretch;background:#1e293b;border:1px solid #475569;border-radius:12px;padding:12px;margin-top:3px}
.dma-ai-actions button,.dma-ai-compose button{border:0;border-radius:9px;padding:9px 12px;background:#8b5cf6;color:white;font-weight:700;cursor:pointer;margin:7px 6px 0 0}
.dma-ai-actions button.secondary{background:#334155}.dma-ai-actions textarea{width:100%;min-height:80px;margin-top:8px}
.dma-ai-compose{padding:12px;border-top:1px solid #334155;background:#172033}
.dma-ai-compose textarea{width:100%;resize:vertical;min-height:62px;max-height:120px;background:#0b1220;color:#fff;border:1px solid #475569;border-radius:10px;padding:10px;font:inherit}
.dma-ai-compose button:disabled{opacity:.5;cursor:wait}.dma-ai-note{font-size:11px;color:#94a3b8;margin-top:7px}
@media(max-width:520px){#dmaAssistantLauncher{right:12px;bottom:12px}#dmaAssistantPanel{right:8px;bottom:70px;width:calc(100vw - 16px);height:calc(100vh - 88px)}}
`;
const style=document.createElement("style");style.textContent=styles;document.head.append(style);
const root=document.createElement("div");
root.innerHTML=`
<button id="dmaAssistantLauncher" type="button" aria-expanded="false">✦ DMA Assistant</button>
<section id="dmaAssistantPanel" aria-label="DMA Assistant" aria-live="polite">
 <header class="dma-ai-head"><div><strong>✦ DMA Assistant</strong><small>Danse · Studio · Organisation</small></div><button class="dma-ai-close" id="dmaAiClose" aria-label="Fermer">×</button></header>
 <div id="dmaAssistantMessages"><div class="dma-ai-bubble assistant">Bonjour ! Je peux t'aider dans le studio, la messagerie et les gestions DMA. Je peux préparer des brouillons et proposer certaines actions à confirmer.</div></div>
 <form id="dmaAssistantForm" class="dma-ai-compose"><textarea id="dmaAssistantInput" maxlength="2500" placeholder="Écris ta demande…" required></textarea><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="dmaAssistantSend" type="submit">Envoyer</button><button id="dmaAssistantExcel" type="button" style="background:#0f766e">Créer un fichier Excel</button><button id="dmaAssistantRules" type="button" style="background:#b45309">Vérifier Firestore</button></div><div class="dma-ai-note">Ne partage pas d'informations privées. Les actions nécessitent une confirmation.</div></form>
</section>`;
document.body.append(root);
const panel=$("dmaAssistantPanel"), launcher=$("dmaAssistantLauncher"), messages=$("dmaAssistantMessages"), input=$("dmaAssistantInput"), send=$("dmaAssistantSend");
function bubble(text,who="assistant"){const el=document.createElement("div");el.className="dma-ai-bubble "+who;el.textContent=text;messages.append(el);messages.scrollTop=messages.scrollHeight;return el;}
function currentPage(){return document.querySelector(".page.active")?.id||document.querySelector(".memberPage.active")?.id||"application";}
function showDraft(text,holder){const card=document.createElement("div");card.className="dma-ai-actions";const label=document.createElement("strong");label.textContent="Brouillon de message";const area=document.createElement("textarea");area.value=text;const insert=document.createElement("button");insert.textContent="Insérer dans la messagerie";insert.onclick=()=>{const target=$("messageText");if(!target){bubble("Ouvre d'abord la messagerie pour insérer ce texte.");return;}target.value=area.value;target.dispatchEvent(new Event("input",{bubbles:true}));bubble("Texte inséré dans le champ de la messagerie. Relis-le avant de l'envoyer.");};const copy=document.createElement("button");copy.className="secondary";copy.textContent="Copier";copy.onclick=async()=>{try{await navigator.clipboard.writeText(area.value);copy.textContent="Copié";}catch{bubble("La copie automatique n'est pas disponible sur ce navigateur.");}};card.append(label,area,insert,copy);holder.append(card);}
function showPending(action,holder){pending=action;const card=document.createElement("div");card.className="dma-ai-actions";const title=document.createElement("strong");title.textContent="Action proposée : créer un brouillon de chorégraphie";const name=document.createElement("input");name.value=action.title||"Nouvelle chorégraphie";name.maxLength=100;name.style.cssText="width:100%;margin-top:8px;padding:9px;border-radius:8px";const desc=document.createElement("textarea");desc.value=action.description||"";desc.maxLength=1500;const confirm=document.createElement("button");confirm.textContent="Confirmer la création";const cancel=document.createElement("button");cancel.textContent="Annuler";cancel.className="secondary";cancel.onclick=()=>{pending=null;card.remove();bubble("Action annulée.");};confirm.onclick=async()=>{if(!profile||!profile.roles.some(r=>r==="admin"||r==="coach")){bubble("La création de chorégraphies est réservée aux coachs et administrateurs.");return;}confirm.disabled=true;try{const ref=await addDoc(collection(db,"choreographies"),{title:name.value.trim()||"Nouvelle chorégraphie",ownerId:auth.currentUser.uid,description:desc.value.trim(),dancers:[],frames:[],steps:[],published:false,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});card.remove();pending=null;bubble("Brouillon créé dans le studio DMA. Tu peux l'ouvrir dans la liste des chorégraphies. Référence : "+ref.id);}catch(error){console.error(error);bubble("Création refusée par les règles DMA ("+(error.code||"erreur")+"). Vérifie que ton compte a le rôle coach ou administrateur.");}finally{confirm.disabled=false;}};card.append(title,name,desc,confirm,cancel);holder.append(card);}
launcher.onclick=()=>{panel.classList.toggle("open");launcher.setAttribute("aria-expanded",String(panel.classList.contains("open")));if(panel.classList.contains("open"))input.focus();};
$("dmaAiClose").onclick=()=>{panel.classList.remove("open");launcher.setAttribute("aria-expanded","false");};
function showRulesReview(review,holder){
 const card=document.createElement("div");card.className="dma-ai-actions";
 const title=document.createElement("strong");title.textContent="Audit des règles Firestore";
 const summary=document.createElement("p");summary.textContent=review.summary||"Analyse terminée.";
 const findings=document.createElement("div");
 (Array.isArray(review.findings)?review.findings:[]).slice(0,12).forEach(item=>{const p=document.createElement("p");p.textContent="• "+String(item.severity||"À vérifier").toUpperCase()+" — "+String(item.issue||"Point à vérifier")+(item.recommendation?" : "+item.recommendation:"");findings.append(p);});
 const label=document.createElement("p");label.textContent="Proposition complète — vérifie-la dans le simulateur de règles Firebase avant publication.";
 const area=document.createElement("textarea");area.value=String(review.proposedRules||"");area.style.minHeight="220px";area.maxLength=30000;
 const copy=document.createElement("button");copy.textContent="Copier les règles proposées";copy.onclick=async()=>{try{await navigator.clipboard.writeText(area.value);copy.textContent="Copié";}catch{bubble("Copie indisponible : sélectionne le texte des règles.");}};
 card.append(title,summary,findings,label,area,copy);holder.append(card);
}
function parseBatchAccountNames(message){
 const lines=message.split(/\r?\n/);
 const first=lines[0]||"";
 if(!/(cr[eé]e|cr[eé]er|ajoute|ajouter|g[eé]n[eè]re|g[eé]n[eè]rer)/i.test(first)||!/(comptes?|acc[eè]s|danseurs?)/i.test(first))return null;
 let source=lines.slice(1).join("\n").trim();
 if(!source){const colon=first.indexOf(":");if(colon>=0)source=first.slice(colon+1).trim();}
 if(!source)return [];
 let names=source.split(/\r?\n|;/).map(x=>x.replace(/^\s*(?:[-*•]|\d+[.)-])\s*/,"").trim()).filter(Boolean);
 if(names.length===1&&names[0].includes(","))names=names[0].split(",").map(x=>x.trim()).filter(Boolean);
 return names;
}
function showBatchAccountPreview(names,holder){
 const card=document.createElement("div");card.className="dma-ai-actions";
 const title=document.createElement("strong");title.textContent="Création groupée de comptes danseurs";
 const help=document.createElement("p");help.textContent="Indique le nom du groupe DMA auquel rattacher tous ces danseurs. Tu peux aussi laisser le champ vide.";
 const groupLabel=document.createElement("label");groupLabel.textContent="Nom du groupe de danse";
 const groupInput=document.createElement("input");groupInput.type="text";groupInput.maxLength=80;groupInput.placeholder="Ex. Hip-hop 12–17 ans";
 const area=document.createElement("textarea");area.value=names.join("\n");area.maxLength=2200;
 const confirm=document.createElement("button");confirm.textContent="Confirmer et créer les comptes";
 const cancel=document.createElement("button");cancel.textContent="Annuler";cancel.className="secondary";
 cancel.onclick=()=>{card.remove();bubble("Création groupée annulée.");};
 confirm.onclick=async()=>{
  const clean=area.value.split(/\r?\n|;/).map(x=>x.trim()).filter(Boolean);
  const danceGroup=groupInput.value.trim();
  if(clean.length===1&&clean[0].includes(","))clean.splice(0,1,...clean[0].split(",").map(x=>x.trim()).filter(Boolean));
  if(!clean.length||clean.length>25||clean.some(x=>x.length<2||x.length>80)){bubble("La liste doit contenir de 1 à 25 noms, chacun entre 2 et 80 caractères.");return;}
  if(danceGroup.length>80){bubble("Le nom du groupe ne peut pas dépasser 80 caractères.");return;}
  if(typeof window.dmaCreateDancerAccountsBatch!=="function"){bubble("La fonction de création groupée n'est pas encore chargée. Recharge DMA et réessaie.");return;}
  confirm.disabled=true;cancel.disabled=true;confirm.textContent="Création en cours…";
  try{
   const result=await window.dmaCreateDancerAccountsBatch(clean,danceGroup);
   const created=Array.isArray(result?.created)?result.created:[];
   const failed=Array.isArray(result?.failed)?result.failed:[];
   const output=document.createElement("pre");
   output.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;background:#0b1220;padding:10px;border-radius:8px;margin-top:10px";
   output.textContent=created.map((a,i)=>(i+1)+". "+a.displayName+"\nGroupe : "+(a.danceGroup||"Non renseigné")+"\nIdentifiant : "+a.username+"\nMot de passe provisoire : "+a.password).join("\n\n");
   const note=document.createElement("p");note.textContent="Copie et conserve ces identifiants en lieu sûr. Les mots de passe ne seront pas réaffichés après fermeture du panneau.";
   const copy=document.createElement("button");copy.textContent="Copier les identifiants";
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(output.textContent);copy.textContent="Copié";}catch{bubble("Copie indisponible : sélectionne le texte des identifiants.");}};
   card.replaceChildren(title);
   if(created.length)card.append(note,output,copy);
   if(failed.length){const errors=document.createElement("p");errors.textContent="Échecs : "+failed.map(x=>x.name+" ("+x.reason+")").join(" ; ");card.append(errors);}
   if(!created.length&&!failed.length){const empty=document.createElement("p");empty.textContent="Aucun compte créé.";card.append(empty);}
   bubble(created.length+" compte(s) créé(s)."+(failed.length?" "+failed.length+" échec(s).":""));
  }catch(error){console.error("DMA Assistant — création groupée",error);bubble("Création impossible : "+(error.message||"erreur inconnue"));confirm.disabled=false;cancel.disabled=false;confirm.textContent="Réessayer";}
 };
 card.append(title,help,groupLabel,groupInput,area,confirm,cancel);holder.append(card);
}
async function askAssistant(mode="chat"){
 if(busy)return;
 const message=input.value.trim()||(mode==="rules_review"?"Analyse les règles Firestore actuelles de DMA et propose une version renforcée.":"");if(!message)return;
 if(!auth.currentUser||!profile){bubble("Connecte-toi à ton compte DMA pour utiliser l'assistant.");return;}
 if(!profile.roles.some(r=>r==="admin"||r==="coach")){bubble("Accès réservé aux coachs et administrateurs.");return;}
 if(mode==="chat"){
  const batchNames=parseBatchAccountNames(message);
  if(batchNames!==null){
   if(!profile.roles.includes("admin")){bubble("La création de comptes est réservée aux administrateurs.");return;}
   bubble(message,"user");input.value="";
   const holder=document.createElement("div");messages.append(holder);
   if(!batchNames.length||batchNames.length>25||batchNames.some(n=>n.length<2||n.length>80)){
    bubble("Je n'ai pas pu lire la liste. Écris « Crée les comptes suivants : » puis un nom complet par ligne (25 maximum).");return;
   }
   showBatchAccountPreview(batchNames,holder);messages.scrollTop=messages.scrollHeight;return;
  }
 }
 if(mode==="rules_review"&&!profile.roles.includes("admin")){bubble("L’audit des règles Firestore est réservé aux administrateurs.");return;}
 busy=true;send.disabled=true;$("dmaAssistantExcel").disabled=true;$("dmaAssistantRules").disabled=true;input.disabled=true;
 bubble(message,"user");input.value="";
 const wait=bubble(mode==="excel"?"Je prépare ton classeur Excel…":mode==="rules_review"?"Je récupère et analyse les règles Firestore de DMA…":"Je prépare une réponse…");
 try{
  let rulesText="";if(mode==="rules_review"){const rulesResponse=await fetch("https://raw.githubusercontent.com/padoxvytaly-sys/dma/main/firestore.rules",{cache:"no-store"});if(!rulesResponse.ok)throw new Error("Impossible de récupérer firestore.rules depuis GitHub.");rulesText=await rulesResponse.text();if(!rulesText.includes("service cloud.firestore"))throw new Error("Le fichier Firestore récupéré semble invalide.");}
  const response=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+await auth.currentUser.getIdToken()},body:JSON.stringify({message,history,page:currentPage(),mode,rulesText})});
  const data=await response.json();wait.remove();if(!response.ok)throw new Error(data.error||"Erreur de connexion");
  if(mode==="excel"){
   const book=data.workbook;if(!book||!Array.isArray(book.columns)||!Array.isArray(book.rows))throw new Error("Le tableau Excel généré est incomplet. Reformule la demande.");
   const XLSX=await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
   const safe=value=>{if(value===null||value===undefined)return "";if(typeof value==="string"&&/^[=+@\\-]/.test(value))return "'"+value;return value;};
   const rows=[book.columns.map(safe),...book.rows.map(row=>book.columns.map((_,i)=>safe(row?.[i])))];
   const ws=XLSX.utils.aoa_to_sheet(rows),wb=XLSX.utils.book_new();
   XLSX.utils.book_append_sheet(wb,ws,String(book.sheetName||"DMA").slice(0,31));ws["!cols"]=book.columns.map(()=>({wch:20}));
   const filename=String(book.filename||"DMA-tableau.xlsx").replace(/[^a-zA-Z0-9._-]/g,"_");
   XLSX.writeFile(wb,filename.endsWith(".xlsx")?filename:filename+".xlsx");
   bubble("Fichier Excel créé et téléchargé : "+filename);
  }else if(mode==="rules_review"){
   if(!data.rulesReview||typeof data.rulesReview.proposedRules!=="string")throw new Error("Le rapport d’audit est incomplet.");
   const reply=bubble("Analyse Firestore terminée. Voici les points relevés et la proposition de règles.");showRulesReview(data.rulesReview,reply);
  }else{
   const reply=bubble(data.text||"");history.push({role:"user",content:message},{role:"assistant",content:data.text||""});history=history.slice(-8);
   if(data.pendingAction)showPending(data.pendingAction,reply);if(data.draftMessage)showDraft(data.draftMessage,reply);
  }
 }catch(error){wait.remove();console.error("DMA Assistant",error);bubble(error.message||"DMA Assistant est indisponible.");}
 finally{busy=false;send.disabled=false;$("dmaAssistantExcel").disabled=false;$("dmaAssistantRules").disabled=false;input.disabled=false;input.focus();}
}
$("dmaAssistantForm").addEventListener("submit",e=>{e.preventDefault();askAssistant("chat");});
$("dmaAssistantExcel").addEventListener("click",()=>askAssistant("excel"));
$("dmaAssistantRules").addEventListener("click",()=>askAssistant("rules_review"));
onAuthStateChanged(auth,async user=>{profile=null;launcher.style.display="none";panel.classList.remove("open");launcher.setAttribute("aria-expanded","false");if(!user){history=[];return;}try{const snap=await getDoc(doc(db,"users",user.uid));if(!snap.exists())return;const p=snap.data();if(p.active!==true)return;const roles=Array.isArray(p.roles)?p.roles:(typeof p.roles==="string"?[p.roles]:(p.role?[p.role]:[]));if(p.role)roles.push(p.role);const normalized=[...new Set(roles.map(x=>String(x).toLowerCase()))];if(!normalized.some(role=>role==="admin"||role==="coach"))return;profile={roles:normalized};launcher.style.display="block";}catch(error){console.warn("DMA Assistant profile",error);launcher.style.display="none";}});
