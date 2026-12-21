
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

// Navigation
const pages = document.querySelectorAll(".page");

function afficherPage(id) {
  pages.forEach(page => page.classList.remove("active"));
  const page = document.getElementById(id);
  if (page) page.classList.add("active");
}

document.querySelectorAll("[data-page]").forEach(bouton => {
  bouton.addEventListener("click", () => {
    const id = bouton.dataset.page;
    const section = document.getElementById(id);

    if (section?.classList.contains("memberPage")) {
      document.querySelectorAll(".memberPage").forEach(element => {
        element.style.display = "none";
      });
      section.style.display = "block";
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

// Identifiant vers email Firebase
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
    console.error("Erreur de connexion :", error);
    erreur.textContent = "Identifiant ou mot de passe incorrect.";
  }
});

// Déconnexion
document.getElementById("logoutButton").addEventListener("click", async () => {
  await signOut(auth);
});

// Vérification du profil
onAuthStateChanged(auth, async utilisateur => {
  const loginButton = document.getElementById("loginButton");
  const logoutButton = document.getElementById("logoutButton");
  const ongletGestion = document.querySelector('[data-page="gestion"]');
  const gestion = document.getElementById("gestion");
  const gestionComptes = document.getElementById("accountManagement");

  if (!utilisateur) {
    loginButton.style.display = "inline-block";
    logoutButton.style.display = "none";
    ongletGestion.style.display = "none";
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

    if (profil.active !== true) {
      alert("Ce compte est désactivé.");
      await signOut(auth);
      return;
    }

    // Récupération des rôles multiples
    const roles = Array.isArray(profil.roles) ? profil.roles : [];

    if (roles.length === 0) {
      alert("Aucun rôle n'est associé à ce compte.");
      await signOut(auth);
      return;
    }

    const estAdmin = roles.includes("admin");
    const estCoach = roles.includes("coach");
    const estDanseur = roles.includes("danseur");

    loginButton.style.display = "none";
    logoutButton.style.display = "inline-block";

    document.getElementById("userInfo").textContent =
      "Connecté : " + (profil.username || "Membre") +
      " — Rôles : " + roles.join(", ");

    afficherPage("espaceMembre");

    // Gestion visible pour les admins et les coachs
    ongletGestion.style.display =
      (estAdmin || estCoach) ? "inline-block" : "none";

    if (!estAdmin && !estCoach) {
      gestion.style.display = "none";
    }

    // Informations selon les autorisations
    if (estAdmin) {
      gestionComptes.textContent =
        "Espace administrateur : gestion des comptes, des actualités, des horaires et des spectacles.";
    } else if (estCoach) {
      gestionComptes.textContent =
        "Espace coach : création de comptes danseurs et gestion des activités autorisées.";
    } else if (estDanseur) {
      gestionComptes.textContent =
        "Espace danseur : consulte tes informations et les programmes DMA.";
    }

    document.querySelectorAll(".memberPage").forEach(element => {
      element.style.display = "none";
    });

    document.getElementById("tableauBord").style.display = "block";

  } catch (error) {
    console.error("Erreur de chargement du profil :", error);
    alert("Impossible de charger ton profil DMA. Vérifie les règles Firestore et la console du navigateur.");
    await signOut(auth);
  }
});
