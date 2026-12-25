const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();
const auth = getAuth();

function rolesDuProfil(profil) {
  if (Array.isArray(profil.roles)) return profil.roles;
  return profil.role ? [profil.role] : [];
}

exports.createDmaAccount = onCall({ region: "europe-west1" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Connexion administrateur requise.");
  }

  const adminRef = db.collection("users").doc(request.auth.uid);
  const adminSnap = await adminRef.get();
  if (!adminSnap.exists) {
    throw new HttpsError("permission-denied", "Profil administrateur introuvable.");
  }

  const adminProfile = adminSnap.data();
  if (adminProfile.active !== true || !rolesDuProfil(adminProfile).includes("admin")) {
    throw new HttpsError("permission-denied", "Seuls les administrateurs actifs peuvent créer des comptes.");
  }

  const username = String(request.data?.username || "").trim().toLowerCase();
  const password = String(request.data?.password || "");
  const roles = request.data?.roles;

  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new HttpsError("invalid-argument", "Identifiant invalide.");
  }
  if (password.length < 8 || password.length > 128) {
    throw new HttpsError("invalid-argument", "Le mot de passe doit contenir entre 8 et 128 caractères.");
  }
  const allowedRoles = ["danseur", "coach", "admin"];
  if (!Array.isArray(roles) || roles.length < 1 ||
      roles.some(role => !allowedRoles.includes(role)) ||
      new Set(roles).size !== roles.length) {
    throw new HttpsError("invalid-argument", "Sélectionne au moins un rôle valide.");
  }

  const email = username + "@dma-login.invalid";
  let newUser = null;

  try {
    newUser = await auth.createUser({
      email,
      password,
      displayName: username,
      disabled: false
    });

    await db.collection("users").doc(newUser.uid).create({
      username,
      roles,
      active: true,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: request.auth.uid
    });

    return { uid: newUser.uid, username, roles, active: true };
  } catch (error) {
    if (newUser) {
      try { await auth.deleteUser(newUser.uid); }
      catch (cleanupError) {
        console.error("Impossible de supprimer le compte Auth incomplet :", cleanupError);
      }
    }

    if (error.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "Cet identifiant existe déjà.");
    }
    console.error("Erreur createDmaAccount :", error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "La création du compte a échoué. Aucun profil incomplet ne doit être conservé.");
  }
});
