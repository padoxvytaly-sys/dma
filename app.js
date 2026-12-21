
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

// Convertit l'identifiant DMA en adresse technique Firebase.
function identifiantVersEmail(identifiant) {
  return identifiant.trim().toLowerCase() + "@dma-login.invalid";
}

// Masque toutes les pages.
function masquerToutesLesPages() {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  document.querySelectorAll(".memberPage").forEach(page => {
    page.style.display = "none";
  });
}

// Affiche une page publique ou l'espace membre.
function afficherPage(id) {
  masquerToutesLesPages();

  const page = $(id);
  if (page) {
    page.classList.add("active");
  }
}

// Affiche une page réservée aux membres.
function afficherPageMembre(id) {
  if (!profilConnecte) return;

  const page = $(id);
  if (!page || !page.classList.contains("memberPage")) return;

  masquerToutesLesPages();
  page.style.display = "block";
}

// Navigation générale.
document.querySelectorAll("[data-page]").forEach(bouton => {
  bouton.addEventListener("click", () => {
    const id = bouton.dataset.page;
    const destination = $(id);

    if (!destination) return;

    if (destination.classList.contains("memberPage")) {
      afficherPageMembre(id);
    } else {
      afficherPage(id);
    }
  });
});

// Ouvrir la fenêtre de connexion.
loginButton?.addEventListener("click", () => {
  loginError.textContent = "";
  loginDialog.showModal();
});

// Fermer la fenêtre.
$("closeLogin")?.addEventListener("click", () => {
  loginDialog.close();
});

// Fermer en cliquant à l'extérieur de la fenêtre.
loginDialog?.addEventListener("click", evenement => {
  if (evenement.target === loginDialog) {
    loginDialog.close();
  }
});

// Connexion.
loginForm?.addEventListener("submit", async evenement => {
  evenement.preventDefault();

  const identifiant = $("username").value.trim();
  const motDePasse = $("password").value;

  loginError.textContent = "";

  if (!identifiant || !motDePasse) {
    loginError.textContent = "Remplis les deux champs.";
    return;
  }

  const bouton = loginForm.querySelector('button[type="submit"]');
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
    console.error("Erreur de connexion :", erreur);
    loginError.textContent = "Identifiant ou mot de passe incorrect.";
  } finally {
    bouton.disabled = false;
    bouton.textContent = "Se connecter";
  }
});

// Déconnexion.
logoutButton?.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (erreur) {
    console.error("Erreur de déconnexion :", erreur);
    alert("La déconnexion n'a pas fonctionné.");
  }
});

// Chargement du profil après connexion.
onAuthStateChanged(auth, async utilisateur => {
  profilConnecte = null;

  if (!utilisateur) {
    loginButton.style.display = "inline-block";
    logoutButton.style.display = "none";

    const ongletGestion = document.querySelector('[data-page="gestion"]');
    const carteGestion = $("gestionCard");

    if (ongletGestion) ongletGestion.style.display = "none";
    if (carteGestion) carteGestion.style.display = "none";

    afficherPage("accueil");
    return;
  }

  try {
    const profilReference = doc(db, "users", utilisateur.uid);
    const profilDocument = await getDoc(profilReference);

    if (!profilDocument.exists()) {
      alert("Profil DMA introuvable. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    const profil = profilDocument.data();

    if (profil.active !== true) {
      alert("Ce compte est désactivé. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    const roles = Array.isArray(profil.roles) ? profil.roles : [];

    if (roles.length === 0) {
      alert("Aucun rôle n'est associé à ce compte.");
      await signOut(auth);
      return;
    }

    profilConnecte = {
      uid: utilisateur.uid,
      username: profil.username || "Membre",
      roles
    };

    const estAdmin = roles.includes("admin");
    const estCoach = roles.includes("coach");
    const estDanseur = roles.includes("danseur");

    loginButton.style.display = "none";
    logoutButton.style.display = "inline-block";

    $("userInfo").textContent =
      "Connecté : " + profilConnecte.username +
      " — Rôles : " + roles.join(", ");

    $("dashboardInfo").textContent =
      "Identifiant : " + profilConnecte.username +
      " | Tes rôles : " + roles.join(", ");

    // Afficher la gestion uniquement aux admins et aux coachs.
    const ongletGestion = document.querySelector('[data-page="gestion"]');
    const carteGestion = $("gestionCard");

    const peutGerer = estAdmin || estCoach;

    if (ongletGestion) {
      ongletGestion.style.display = peutGerer ? "inline-block" : "none";
    }

    if (carteGestion) {
      carteGestion.style.display = peutGerer ? "flex" : "none";
    }

    // Texte adapté aux autorisations.
    if (estAdmin) {
      $("accountManagement").textContent =
        "Espace administrateur. Tu peux consulter les fonctions de gestion DMA. " +
        "La création, la modification et la désactivation des comptes devront " +
        "être reliées à une procédure sécurisée côté serveur.";
    } else if (estCoach) {
      $("accountManagement").textContent =
        "Espace coach. Les coachs pourront créer uniquement des comptes danseurs. " +
        "Ils ne pourront pas créer de comptes coach ou administrateur, " +
        "ni modifier les rôles ou désactiver les comptes.";
    } else if (estDanseur) {
      $("accountManagement").textContent =
        "Espace danseur. Tu peux consulter tes informations, tes horaires " +
        "et les programmes réservés aux membres.";
    }

    afficherPage("espaceMembre");

  } catch (erreur) {
    console.error("Erreur de chargement du profil DMA :", erreur);

    alert(
      "Impossible de charger ton profil DMA. " +
      "Vérifie les règles Firestore et la configuration Firebase."
    );

    await signOut(auth);
  }
});
