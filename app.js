
import { auth, db } from "./firebase-config.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Navigation principale
const pages = document.querySelectorAll(".page");

function afficherPage(id) {
  pages.forEach(page => page.classList.remove("active"));

  const page = document.getElementById(id);
  if (page) page.classList.add("active");
}

document.querySelectorAll("[data-page]").forEach(bouton => {
  bouton.addEventListener("click", () => {
    const id = bouton.dataset.page;

    if (document.getElementById(id)?.classList.contains("memberPage")) {
      document.querySelectorAll(".memberPage").forEach(section => {
        section.style.display = "none";
      });

      document.getElementById(id).style.display = "block";
    } else {
      afficherPage(id);
    }
  });
});

// Fenêtre de connexion
const loginDialog = document.getElementById("loginDialog");

document.getElementById("loginButton").addEventListener("click", () => {
  loginDialog.showModal();
});

document.getElementById("closeLogin").addEventListener("click", () => {
  loginDialog.close();
});

// Transformer l'identifiant en adresse technique Firebase
function identifiantVersEmail(identifiant) {
  return identifiant.trim().toLowerCase() + "@dma-login.invalid";
}

// Connexion
document.getElementById("loginForm").addEventListener("submit", async evenement => {
  evenement.preventDefault();

  const identifiant = document.getElementById("username").value;
  const motDePasse = document.getElementById("password").value;
  const erreur = document.getElementById("loginError");

  erreur.textContent = "";

  try {
    await signInWithEmailAndPassword(
      auth,
      identifiantVersEmail(identifiant),
      motDePasse
    );

    loginDialog.close();
    document.getElementById("loginForm").reset();

  } catch (error) {
    console.error(error);
    erreur.textContent = "Identifiant ou mot de passe incorrect.";
  }
});

// Déconnexion
document.getElementById("logoutButton").addEventListener("click", async () => {
  await signOut(auth);
});

// Vérification du compte connecté
onAuthStateChanged(auth, async utilisateur => {
  if (!utilisateur) {
    document.getElementById("loginButton").style.display = "inline-block";
    document.getElementById("logoutButton").style.display = "none";
    afficherPage("accueil");
    return;
  }

  try {
    const profilRef = doc(db, "users", utilisateur.uid);
    const profilSnap = await getDoc(profilRef);

    if (!profilSnap.exists()) {
      alert("Profil DMA introuvable. Contacte un administrateur.");
      await signOut(auth);
      return;
    }

    const profil = profilSnap.data();

    if (profil.active === false) {
      alert("Ce compte est désactivé.");
      await signOut(auth);
      return;
    }

    document.getElementById("loginButton").style.display = "none";
    document.getElementById("logoutButton").style.display = "inline-block";

    document.getElementById("userInfo").textContent =
      "Connecté : " + (profil.username || "Membre") +
      " — Rôle : " + (profil.role || "non défini");

    afficherPage("espaceMembre");

    // Afficher les fonctions selon le rôle
    const role = profil.role;

    const ongletGestion = document.querySelector('[data-page="gestion"]');
    const gestion = document.getElementById("gestion");

    if (role === "admin" || role === "coach") {
      ongletGestion.style.display = "inline-block";
    } else {
      ongletGestion.style.display = "none";
      gestion.style.display = "none";
    }

    // Seuls les administrateurs voient la gestion des comptes
    const gestionComptes = document.getElementById("accountManagement");

    if (role === "admin") {
      gestionComptes.textContent =
        "La gestion des comptes administrateurs sera activée dans une prochaine étape.";
    } else if (role === "coach") {
      gestionComptes.textContent =
        "Les coachs pourront créer uniquement des comptes danseurs.";
    }

  } catch (error) {
    console.error(error);
    alert("Impossible de charger ton profil DMA.");
    await signOut(auth);
  }
});
