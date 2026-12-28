const {onCall,HttpsError}=require("firebase-functions/v2/https");
const admin=require("firebase-admin");
const crypto=require("node:crypto");
admin.initializeApp();
const db=admin.firestore();

exports.createDmaAccount=onCall({region:"europe-west1"},async(request)=>{
  if(!request.auth)throw new HttpsError("unauthenticated","Connexion requise.");
  const caller=await db.collection("users").doc(request.auth.uid).get();
  if(!caller.exists)throw new HttpsError("permission-denied","Profil introuvable.");
  const profile=caller.data()||{};
  const callerRoles=Array.isArray(profile.roles)?profile.roles:(profile.role?[profile.role]:[]);
  if(profile.active!==true||!callerRoles.includes("admin"))
    throw new HttpsError("permission-denied","Action réservée aux administrateurs.");

  const displayName=String(request.data?.displayName||"").trim();
  const username=String(request.data?.username||"").trim().toLowerCase();
  const password=String(request.data?.password||"");
  const requestedRoles=Array.isArray(request.data?.roles)?request.data.roles:[request.data?.role||"danseur"];
  const allowedRoles=["danseur","coach","admin"];
  const roles=[...new Set(requestedRoles.map(value=>String(value)))];
  if(displayName.length<2||displayName.length>80||
     !/^[a-z0-9._-]{3,30}$/.test(username)||
     password.length<8||password.length>128||
     !roles.length||roles.some(role=>!allowedRoles.includes(role)))
    throw new HttpsError("invalid-argument","Informations de compte ou rôles invalides.");
  const role=roles[0];

  const email=username+"@dma-login.invalid";
  let created;
  try{
    created=await admin.auth().createUser({email,password,displayName,disabled:false});
    await db.collection("users").doc(created.uid).set({
      username,displayName,role,roles,active:true,
      createdAt:admin.firestore.FieldValue.serverTimestamp(),
      createdBy:request.auth.uid
    });
    return {uid:created.uid,username};
  }catch(error){
    if(created?.uid){
      try{await admin.auth().deleteUser(created.uid);}catch(cleanupError){console.error("Rollback account failed",cleanupError);}
    }
    if(error.code==="auth/email-already-exists")
      throw new HttpsError("already-exists","Cet identifiant existe déjà.");
    console.error("createDmaAccount failed",error);
    throw new HttpsError("internal","La création du compte a échoué.");
  }
});

exports.createDmaAccountsBatch=onCall({region:"europe-west1",maxInstances:3},async(request)=>{
  if(!request.auth)throw new HttpsError("unauthenticated","Connexion requise.");
  const caller=await db.collection("users").doc(request.auth.uid).get();
  if(!caller.exists)throw new HttpsError("permission-denied","Profil introuvable.");
  const profile=caller.data()||{};
  const roles=Array.isArray(profile.roles)?profile.roles:(profile.role?[profile.role]:[]);
  if(profile.active!==true||!roles.includes("admin"))
    throw new HttpsError("permission-denied","Création en lot réservée aux administrateurs.");

  const names=request.data?.names;
  if(!Array.isArray(names)||names.length<1||names.length>25||
     names.some(n=>typeof n!=="string"||n.trim().length<2||n.trim().length>80))
    throw new HttpsError("invalid-argument","Fournis entre 1 et 25 noms (2 à 80 caractères chacun).");

  const created=[];
  const slugify=value=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]+/g,".").replace(/^[.]|[.]$/g,"").slice(0,22)||"danseur";
  try{
    for(const rawName of names){
      const displayName=rawName.trim();
      let username="",user=null;
      for(let attempt=0;attempt<8&&!user;attempt++){
        username=slugify(displayName)+"."+crypto.randomBytes(2).toString("hex");
        const email=username+"@dma-login.invalid";
        const password=crypto.randomBytes(12).toString("base64url");
        try{
          user=await admin.auth().createUser({email,password,displayName,disabled:false});
          created.push({uid:user.uid,displayName,username,password});
        }catch(error){
          if(error.code!=="auth/email-already-exists")throw error;
        }
      }
      if(!user)throw new Error("Impossible de générer un identifiant unique pour "+displayName+".");
      await db.collection("users").doc(user.uid).set({
        displayName,username,role:"danseur",roles:["danseur"],active:true,
        createdAt:admin.firestore.FieldValue.serverTimestamp(),
        createdBy:request.auth.uid
      });
    }
    return {created:created.map(({displayName,username,password})=>({displayName,username,password}))};
  }catch(error){
    await Promise.all(created.map(async item=>{
      try{
        await db.collection("users").doc(item.uid).delete();
        await admin.auth().deleteUser(item.uid);
      }catch(cleanupError){console.error("Rollback batch account failed",cleanupError);}
    }));
    console.error("createDmaAccountsBatch failed",error);
    throw new HttpsError("internal","La création en lot a échoué. Les comptes créés pendant cette opération ont été annulés.");
  }
});
