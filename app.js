
import { auth, db, firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword as signInSecondary, signOut as signOutSecondary, setPersistence, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

const loginDialog = $("loginDialog");
const loginForm = $("loginForm");
const loginButton = $("loginButton");
const logoutButton = $("logoutButton");
const loginError = $("loginError");

let profilConnecte = null;
let versionEtatAuth = 0;
let arretEcouteComptes = null;
const appSecondaire = initializeApp(firebaseConfig, "DMAAccountCreator");
const authSecondaire = getAuth(appSecondaire);

function identifiantVersEmail(identifiant) {
  return identifiant.trim().toLowerCase() + "@dma-login.invalid";
}

function afficherPagePublique(id) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = $(id);
  if (page) page.classList.add("active");
}

function afficherPageMembre(id) {
  if (!profilConnecte) {
    ouvrirConnexion();
    return;
  }

  afficherPagePublique("espaceMembre");

  document.querySelectorAll(".memberPage").forEach(page => {
    page.classList.remove("active");
  });

  const destination = $(id);
  if (destination && destination.classList.contains("memberPage")) {
    destination.classList.add("active");
  }
}

function ouvrirConnexion() {
  if (!loginDialog.open) {
    loginError.textContent = "";
    loginDialog.showModal();
  }
}

function afficherErreurProfil(message) {
  const info = $("userInfo");
  if (info) info.textContent = message;
}

// Navigation publique
document.querySelectorAll("[data-page]").forEach(bouton => {
  bouton.addEventListener("click", () => {
    afficherPagePublique(bouton.dataset.page);
  });
});

// Navigation membre
document.querySelectorAll("[data-member-page]").forEach(bouton => {
  bouton.addEventListener("click", () => {
    const destination = bouton.dataset.memberPage;

    if (destination === "gestion") {
      const roles = profilConnecte?.roles || [];
      if (!roles.includes("admin") && !roles.includes("coach")) {
        alert("Tu n'as pas accès à cette rubrique.");
        return;
      }
    }

    afficherPageMembre(destination);
  });
});

// Ouvrir la connexion
loginButton?.addEventListener("click", ouvrirConnexion);
$("homeLoginButton")?.addEventListener("click", ouvrirConnexion);
$("memberLoginButton")?.addEventListener("click", ouvrirConnexion);

// Fermer la fenêtre
$("closeLogin")?.addEventListener("click", () => {
  loginDialog.close();
});

loginDialog?.addEventListener("click", evenement => {
  if (evenement.target === loginDialog) {
    loginDialog.close();
  }
});

// Connexion
loginForm?.addEventListener("submit", async evenement => {
  evenement.preventDefault();

  const identifiant = $("username").value.trim();
  const motDePasse = $("password").value;
  const bouton = loginForm.querySelector('button[type="submit"]');

  loginError.textContent = "";

  if (!identifiant || !motDePasse) {
    loginError.textContent = "Remplis les deux champs.";
    return;
  }

  bouton.disabled = true;
  bouton.textContent = "Connexion...";

  try {
    await signInWithEmailAndPassword(
      auth,
      identifiantVersEmail(identifiant),
      motDePasse
    );

    loginDialog.close();
    loginForm.reset();

  } catch (erreur) {
    console.error("Erreur de connexion DMA :", erreur);

    if (erreur.code === "auth/invalid-credential" ||
        erreur.code === "auth/wrong-password" ||
        erreur.code === "auth/user-not-found") {
      loginError.textContent = "Identifiant ou mot de passe incorrect.";
    } else if (erreur.code === "auth/too-many-requests") {
      loginError.textContent = "Trop de tentatives. Réessaie plus tard.";
    } else if (erreur.code === "auth/network-request-failed") {
      loginError.textContent = "Vérifie ta connexion Internet.";
    } else {
      loginError.textContent =
        "Erreur de connexion (" + (erreur.code || "inconnue") + ").";
    }
  } finally {
    bouton.disabled = false;
    bouton.textContent = "Se connecter";
  }
});

// Déconnexion
logoutButton?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (erreur) {
    console.error("Erreur de déconnexion :", erreur);
    alert("La déconnexion n'a pas fonctionné.");
  }
});

// Gestion des comptes DMA
function echapperHTML(valeur) {
  return String(valeur ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

function appliquerRoles(roles) {
  const ongletGestion = $("gestionTab");
  const estAdmin = roles.includes("admin");
  const estCoach = roles.includes("coach");

  if (ongletGestion) {
    ongletGestion.classList.toggle("hidden", !(estAdmin || estCoach));
  }

  const gestion = $("gestion");
  if (!estAdmin && !estCoach && gestion) gestion.classList.remove("active");

  if (estAdmin) {
    afficherGestionComptes();
  } else if (estCoach) {
    $("accountManagement").textContent =
      "Espace coach. La gestion des comptes est réservée aux administrateurs.";
  }
}

function afficherGestionComptes() {
  const zone = $("accountManagement");
  if (!zone || !profilConnecte?.roles.includes("admin")) return;

  zone.innerHTML = `
    <div class="content-card" style="margin-top:16px">
      <h3>Créer un compte membre</h3>
      <div id="createMemberForm">
        <label for="newUsername">Identifiant</label>
        <input id="newUsername" type="text" minlength="3" maxlength="40"
          autocomplete="off" required
          style="width:100%;box-sizing:border-box;padding:12px;margin:7px 0 12px;border-radius:9px">
        <label for="newPassword">Mot de passe provisoire (8 caractères minimum)</label>
        <input id="newPassword" type="password" minlength="8"
          autocomplete="new-password" required
          style="width:100%;box-sizing:border-box;padding:12px;margin:7px 0 12px;border-radius:9px">
        <fieldset style="border:1px solid #64748b;border-radius:10px;padding:14px">
          <legend>Rôles du membre (plusieurs choix possibles)</legend>
          <label><input type="checkbox" name="newRole" value="danseur" checked> Danseur / danseuse</label>
          <label><input type="checkbox" name="newRole" value="coach"> Coach</label>
          <label><input type="checkbox" name="newRole" value="admin"> Administrateur</label>
        </fieldset>
        <button id="createMemberButton" class="primary-button" type="button" style="width:100%;margin-top:16px">Créer le compte</button>
        <p id="createMemberMessage" class="status-message" role="status" aria-live="polite"></p>
      </div>
    </div>
    <div style="border-top:1px solid #64748b;margin:20px 0"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
      <h3>Comptes membres</h3>
      <button type="button" class="secondary-button" id="refreshMemberAccounts">Actualiser la liste</button>
    </div>
    <p id="memberAccountsStatus" class="status-message" aria-live="polite">Chargement des comptes...</p>
    <div id="memberAccountsList" aria-live="polite"></div>
  `;

  $("createMemberButton").addEventListener("click", creerCompteMembre);
  $("refreshMemberAccounts").addEventListener("click", chargerComptesMembres);
  ecouterComptesMembres();
}

async function creerCompteMembre(evenement) {
  evenement?.preventDefault();
  const formulaire = $("createMemberForm");
  const message = $("createMemberMessage");
  const bouton = $("createMemberButton");
  if (!formulaire || !message || !bouton) return;

  if (!profilConnecte?.roles.includes("admin")) {
    message.textContent = "Accès réservé aux administrateurs.";
    return;
  }

  const username = $("newUsername").value.trim().toLowerCase();
  const password = $("newPassword").value;
  const roles = [...document.querySelectorAll('input[name="newRole"]:checked')].map(x => x.value);
  const rolesAutorises = ["danseur", "coach", "admin"];

  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    message.textContent = "Identifiant invalide : utilise 3 à 40 lettres, chiffres, points, tirets ou underscores.";
    return;
  }
  if (password.length < 8) {
    message.textContent = "Le mot de passe doit contenir au moins 8 caractères.";
    return;
  }
  if (!roles.length || roles.some(role => !rolesAutorises.includes(role))) {
    message.textContent = "Sélectionne au moins un rôle valide.";
    return;
  }

  bouton.disabled = true;
  bouton.textContent = "Création...";
  message.textContent = "Création du compte en cours...";

  const email = identifiantVersEmail(username);
  let utilisateurSecondaire = null;

  try {
    // La session temporaire du compte créé reste isolée de la connexion administrateur.
    await setPersistence(authSecondaire, inMemoryPersistence);
    try {
      const resultat = await createUserWithEmailAndPassword(authSecondaire, email, password);
      utilisateurSecondaire = resultat.user;
    } catch (creationErreur) {
      // Récupère un compte Auth créé lors d'un précédent essai si son profil Firestore manque.
      if (creationErreur.code !== "auth/email-already-in-use") throw creationErreur;
      const connexion = await signInSecondary(authSecondaire, email, password);
      utilisateurSecondaire = connexion.user;
    }

    const profilRef = doc(db, "users", utilisateurSecondaire.uid);
    const profilExistant = await getDoc(profilRef);

    if (profilExistant.exists()) {
      throw new Error("PROFILE_ALREADY_EXISTS");
    }

    await setDoc(profilRef, {
      username,
      roles,
      active: true,
      createdAt: serverTimestamp(),
      createdBy: profilConnecte.uid
    });

    await signOutSecondary(authSecondaire);
    utilisateurSecondaire = null;
    $("newUsername").value = "";
    $("newPassword").value = "";
    document.querySelectorAll('input[name="newRole"]').forEach(x => { x.checked = x.value === "danseur"; });
    await chargerComptesMembres();
    message.textContent = "Compte créé et profil enregistré. La liste vient d’être actualisée.";
  } catch (erreur) {
    console.error("Création du compte DMA :", erreur);
    if (utilisateurSecondaire) {
      try { await signOutSecondary(authSecondaire); } catch (_) {}
    }

    if (erreur.message === "PROFILE_ALREADY_EXISTS") {
      message.textContent = "Cet identifiant possède déjà un profil DMA. Il ne sera pas écrasé.";
    } else if (erreur.code === "auth/email-already-in-use") {
      message.textContent = "Cet identifiant est déjà utilisé. Si un ancien essai a créé le compte sans son profil, réessaie avec le même mot de passe provisoire.";
    } else if (erreur.code === "auth/wrong-password" || erreur.code === "auth/invalid-credential") {
      message.textContent = "Cet identifiant existe déjà avec un autre mot de passe. Choisis un autre identifiant ou demande une vérification.";
    } else if (erreur.code === "auth/weak-password") {
      message.textContent = "Choisis un mot de passe plus robuste (8 caractères minimum).";
    } else if (erreur.code === "permission-denied" || erreur.code === "firestore/permission-denied") {
      message.textContent = "Firebase refuse l'enregistrement du profil (permission-denied). Les règles Firestore doivent autoriser la création par un administrateur.";
    } else {
      message.textContent = "Échec de création : " + (erreur.code || erreur.message || "erreur inconnue");
    }
  } finally {
    bouton.disabled = false;
    bouton.textContent = "Créer le compte";
  }
}

function afficherListeComptes(comptes) {
  const liste = $("memberAccountsList");
  const statut = $("memberAccountsStatus");
  if (!liste) return;

  comptes.sort((a, b) => String(a.username || "").localeCompare(String(b.username || ""), "fr"));

  if (!comptes.length) {
    liste.innerHTML = '<div class="content-card">Aucun profil membre enregistré dans Firestore.</div>';
    if (statut) statut.textContent = "0 compte trouvé.";
    return;
  }

  liste.innerHTML = comptes.map(compte => {
    const roles = Array.isArray(compte.roles) ? compte.roles : (compte.role ? [compte.role] : []);
    const actif = compte.active === true;
    return `
      <article class="content-card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div>
          <strong>${echapperHTML(compte.username || "Membre sans identifiant")}</strong>
          <div class="status-message">${echapperHTML(roles.join(", ") || "Aucun rôle")} · ${actif ? "Actif" : "Désactivé"}</div>
        </div>
        ${compte.uid === profilConnecte.uid
          ? '<span class="status-message">Ton compte</span>'
          : '<button type="button" class="secondary-button" data-toggle-user="' + echapperHTML(compte.uid) + '" data-active="' + String(actif) + '">' + (actif ? "Désactiver" : "Activer") + '</button>'}
      </article>`;
  }).join("");

  if (statut) statut.textContent = comptes.length + " compte(s) trouvé(s).";

  liste.querySelectorAll("[data-toggle-user]").forEach(bouton => {
    bouton.addEventListener("click", async () => {
      if (!profilConnecte?.roles.includes("admin")) return;
      const uid = bouton.dataset.toggleUser;
      const nouvelEtat = bouton.dataset.active !== "true";
      bouton.disabled = true;
      try {
        await updateDoc(doc(db, "users", uid), { active: nouvelEtat });
      } catch (erreur) {
        console.error("Modification du compte :", erreur);
        alert("Impossible de modifier ce compte : " + (erreur.code || erreur.message));
        bouton.disabled = false;
      }
    });
  });
}

async function chargerComptesMembres() {
  const statut = $("memberAccountsStatus");
  if (statut) statut.textContent = "Actualisation de la liste...";
  try {
    const instantane = await getDocs(collection(db, "users"));
    const comptes = instantane.docs.map(d => ({ uid: d.id, ...d.data() }));
    afficherListeComptes(comptes);
  } catch (erreur) {
    console.error("Chargement manuel des comptes :", erreur);
    if (statut) statut.textContent = "Lecture refusée par Firebase : " + (erreur.code || erreur.message);
  }
}

function ecouterComptesMembres() {
  if (arretEcouteComptes) arretEcouteComptes();
  const liste = $("memberAccountsList");
  if (!liste || !profilConnecte?.roles.includes("admin")) return;

  arretEcouteComptes = onSnapshot(collection(db, "users"), instantane => {
    const comptes = instantane.docs.map(d => ({ uid: d.id, ...d.data() }));
    afficherListeComptes(comptes);
  }, erreur => {
    console.error("Lecture temps réel des comptes :", erreur);
    const statut = $("memberAccountsStatus");
    if (statut) statut.textContent = "Erreur Firebase : " + (erreur.code || erreur.message) + ". Vérifie les règles Firestore publiées.";
    if (liste) liste.innerHTML = "";
  });
}

// Vérification du profil Firebase
onAuthStateChanged(auth, async utilisateur => {
  const versionCourante = ++versionEtatAuth;
  // Conserve l'onglet membre affiché si Firebase réémet le même utilisateur.
  const uidDejaConnecte = profilConnecte?.uid || null;
  const pageMembreAvant = document.querySelector(".memberPage.active")?.id || "tableauBord";

  if (!utilisateur) {
    profilConnecte = null;
    if (arretEcouteComptes) { arretEcouteComptes(); arretEcouteComptes = null; }
    loginButton?.classList.remove("hidden");
    logoutButton?.classList.add("hidden");
    $("gestionTab")?.classList.add("hidden");
    afficherPagePublique("accueil");
    return;
  }

  profilConnecte = null;
  loginButton?.classList.add("hidden");
  logoutButton?.classList.remove("hidden");
  $("userInfo").textContent = "Vérification du profil DMA...";

  try {
    const profilReference = doc(db, "users", utilisateur.uid);
    const profilDocument = await getDoc(profilReference);

    // Ignore une ancienne réponse si l'état de connexion a changé entre-temps.
    if (versionCourante !== versionEtatAuth) return;

    if (!profilDocument.exists()) {
      afficherErreurProfil("Ce compte Firebase n'a pas encore de profil DMA. Demande à un administrateur de vérifier sa création.");
      await signOut(auth);
      return;
    }

    const profil = profilDocument.data();

    if (profil.active !== true) {
      afficherErreurProfil("Ce compte DMA est désactivé. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    const roles = Array.isArray(profil.roles) ? profil.roles : (profil.role ? [profil.role] : []);
    const rolesAutorises = ["admin", "coach", "danseur"];
    const rolesValides = roles.filter(role => rolesAutorises.includes(role));

    if (rolesValides.length === 0) {
      afficherErreurProfil("Aucun rôle valide n'est associé à ce compte. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    profilConnecte = {
      uid: utilisateur.uid,
      username: profil.username || "Membre",
      roles: rolesValides
    };

    $("userInfo").textContent =
      "Connecté : " + profilConnecte.username +
      " — Rôles : " + rolesValides.join(", ");

    $("dashboardInfo").textContent =
      "Bienvenue " + profilConnecte.username +
      ". Tes rôles : " + rolesValides.join(", ") + ".";

    appliquerRoles(rolesValides);
    const memeSession = uidDejaConnecte === utilisateur.uid;
    afficherPageMembre(memeSession ? pageMembreAvant : "tableauBord");

  } catch (erreur) {
    if (versionCourante !== versionEtatAuth) return;
    console.error("Erreur de chargement du profil DMA :", erreur);
    afficherErreurProfil(
      "Impossible de vérifier le profil DMA. Code : " +
      (erreur.code || "erreur inconnue")
    );
    alert(
      "Le profil DMA n'a pas pu être vérifié. Code d'erreur : " +
      (erreur.code || "inconnu")
    );
    await signOut(auth);

  }
});
