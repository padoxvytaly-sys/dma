const {onCall,HttpsError}=require("firebase-functions/v2/https");
const admin=require("firebase-admin");
admin.initializeApp();
const db=admin.firestore();

exports.createDmaAccount=onCall({region:"europe-west1"},async(request)=>{
  if(!request.auth)throw new HttpsError("unauthenticated","Connexion requise.");
  const caller=await db.collection("users").doc(request.auth.uid).get();
  if(!caller.exists)throw new HttpsError("permission-denied","Profil introuvable.");
  const profile=caller.data()||{};
  const roles=Array.isArray(profile.roles)?profile.roles:(profile.role?[profile.role]:[]);
  if(profile.active!==true||!roles.includes("admin"))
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
