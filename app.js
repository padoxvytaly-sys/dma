
import { auth, db } from "./firebase-config.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const $ = (id) => document.getElementById(id);

const loginDialog = $("loginDialog");
const loginForm = $("loginForm");
const loginButton = $("loginButton");
const logoutButton = $("logoutButton");
const loginError = $("loginError");

let profilConnecte = null;
let chargementProfil = false;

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

// Affichage selon le rôle
function appliquerRoles(roles) {
  const ongletGestion = $("gestionTab");
  const estAdmin = roles.includes("admin");
  const estCoach = roles.includes("coach");

  if (ongletGestion) {
    ongletGestion.classList.toggle("hidden", !(estAdmin || estCoach));
  }

  const gestion = $("gestion");
  if (!estAdmin && !estCoach && gestion) {
    gestion.classList.remove("active");
  }

  if (estAdmin) {
    $("accountManagement").textContent =
      "Espace administrateur. Les fonctions de gestion des comptes, " +
      "des actualités, des horaires et des contenus seront raccordées " +
      "aux opérations sécurisées.";
  } else if (estCoach) {
    $("accountManagement").textContent =
      "Espace coach. La création de comptes sera limitée aux danseurs. " +
      "Un coach ne pourra pas créer de compte administrateur ou coach.";
  }
}

// Vérification du profil Firebase
onAuthStateChanged(auth, async utilisateur => {
  profilConnecte = null;

  if (!utilisateur) {
    loginButton?.classList.remove("hidden");
    logoutButton?.classList.add("hidden");
    $("gestionTab")?.classList.add("hidden");
    afficherPagePublique("accueil");
    return;
  }

  if (chargementProfil) return;
  chargementProfil = true;

  try {
    const profilReference = doc(db, "users", utilisateur.uid);
    const profilDocument = await getDoc(profilReference);

    if (!profilDocument.exists()) {
      afficherErreurProfil("Profil DMA introuvable. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    const profil = profilDocument.data();

    if (profil.active !== true) {
      afficherErreurProfil("Ce compte est désactivé.");
      await signOut(auth);
      return;
    }

    const roles = Array.isArray(profil.roles) ? profil.roles : [];

    const rolesAutorises = ["admin", "coach", "danseur"];
    const rolesValides = roles.filter(role => rolesAutorises.includes(role));

    if (rolesValides.length === 0) {
      afficherErreurProfil("Aucun rôle valide n'est associé à ce compte.");
      await signOut(auth);
      return;
    }

    profilConnecte = {
      uid: utilisateur.uid,
      username: profil.username || "Membre",
      roles: rolesValides
    };

    loginButton?.classList.add("hidden");
    logoutButton?.classList.remove("hidden");

    $("userInfo").textContent =
      "Connecté : " + profilConnecte.username +
      " — Rôles : " + rolesValides.join(", ");

    $("dashboardInfo").textContent =
      "Bienvenue " + profilConnecte.username +
      ". Tes rôles : " + rolesValides.join(", ") + ".";

    appliquerRoles(rolesValides);
    afficherPageMembre("tableauBord");

  } catch (erreur) {
    console.error("Erreur de chargement du profil DMA :", erreur);

    afficherErreurProfil(
      "Impossible de charger le profil. Code : " +
      (erreur.code || "erreur inconnue")
    );

    alert(
      "Le profil DMA n'a pas pu être chargé. " +
      "Code d'erreur : " + (erreur.code || "inconnu")
    );

    await signOut(auth);

  } finally {
    chargementProfil = false;
  }
});


// Enregistrement du mode installable (PWA)
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .then(() => console.info("DMA : service worker prêt."))
      .catch(erreur => console.warn("DMA : mode hors ligne indisponible.", erreur));
  });
}
