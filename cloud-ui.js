import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { CLOUD_API_URL } from "./cloud-config.js";

const $ = id => document.getElementById(id);
let scope = "private";
let currentPath = "";
let allowed = false;
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function message(text, error = false) {
  const node = $("fileStatus");
  if (node) {
    node.textContent = text;
    node.classList.toggle("error-message", error);
  }
}
function endpoint(action, path = currentPath) {
  if (!CLOUD_API_URL) throw new Error("Le serveur de stockage n’est pas encore configuré.");
  const url = new URL(CLOUD_API_URL);
  url.searchParams.set("action", action);
  url.searchParams.set("scope", scope);
  if (path) url.searchParams.set("path", path);
  return url;
}
async function request(action, { path = currentPath, method = "GET", body = null, contentType = "" } = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("Reconnecte-toi à DMA.");
  const headers = { Authorization: "Bearer " + await user.getIdToken() };
  if (contentType) headers["Content-Type"] = contentType;
  const result = await fetch(endpoint(action, path), { method, headers, body });
  if (!result.ok) {
    let detail = "Erreur du Cloud (" + result.status + ").";
    try { detail = (await result.json()).error || detail; } catch {}
    throw new Error(detail);
  }
  return action === "download" ? result : result.json();
}
function render(data) {
  const folders = $("cloudFolderList");
  const files = $("fileList");
  folders.innerHTML = (data.folders || []).map(name =>
    '<button type="button" class="secondary-button cloud-folder" data-cloud-folder="' + escapeHtml(name) + '">📁 ' + escapeHtml(name) + '</button>'
  ).join("") || '<p class="status-message">Aucun sous-dossier.</p>';
  files.innerHTML = (data.files || []).map(file =>
    '<article class="resource-card file-card"><div><strong>' + escapeHtml(file.name) + '</strong><small>' +
    Math.max(1, Math.ceil((file.size || 0) / 1024)) + ' Ko</small></div><div class="cloud-file-actions">' +
    '<button type="button" class="secondary-button" data-cloud-download="' + escapeHtml(file.name) + '">Télécharger</button>' +
    '<button type="button" class="secondary-button" data-cloud-delete="' + escapeHtml(file.name) + '">Supprimer</button></div></article>'
  ).join("") || '<p class="status-message">Aucun fichier dans ce dossier.</p>';
  $("cloudCurrentPath").textContent = (scope === "private" ? "Mon espace privé" : "Espace commun") + (currentPath ? " / " + currentPath : "");
  $("cloudUpButton").disabled = !currentPath;
}
async function load() {
  if (!allowed) return;
  message("Chargement du Cloud DMA…");
  try {
    const data = await request("list");
    render(data);
    message(CLOUD_API_URL ? "Cloud DMA prêt." : "Le serveur Backblaze doit encore être déployé et configuré.");
  } catch (error) {
    console.error("Cloud DMA", error);
    message(error.message, true);
  }
}

$("cloudPrivateButton")?.addEventListener("click", () => { scope = "private"; currentPath = ""; load(); });
$("cloudSharedButton")?.addEventListener("click", () => { scope = "shared"; currentPath = ""; load(); });
$("cloudUpButton")?.addEventListener("click", () => {
  currentPath = currentPath.split("/").slice(0, -1).join("/");
  load();
});
$("cloudNewFolder")?.addEventListener("click", async () => {
  const name = prompt("Nom du nouveau dossier :");
  if (!name) return;
  const safe = name.trim().replace(/[^\wÀ-ÿ .()_-]/g, "_");
  if (!safe || safe === "." || safe === "..") return;
  const path = [currentPath, safe].filter(Boolean).join("/");
  try {
    await request("folder", { method: "PUT", path });
    await load();
  } catch (error) { message(error.message, true); }
});
$("cloudFolderList")?.addEventListener("click", event => {
  const button = event.target.closest("[data-cloud-folder]");
  if (!button) return;
  currentPath = [currentPath, button.dataset.cloudFolder].filter(Boolean).join("/");
  load();
});
$("fileForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!allowed) return;
  const file = $("cloudFile").files?.[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) { message("Fichier trop volumineux : maximum 20 Mo.", true); return; }
  const button = event.submitter;
  button.disabled = true;
  try {
    const name = file.name.replace(/[^\wÀ-ÿ.() -]/g, "_");
    const path = [currentPath, name].filter(Boolean).join("/");
    message("Envoi vers Backblaze…");
    await request("upload", { method: "PUT", path, body: file, contentType: file.type || "application/octet-stream" });
    $("fileForm").reset();
    message("Fichier ajouté.");
    await load();
  } catch (error) { message(error.message, true); }
  finally { button.disabled = false; }
});
$("fileList")?.addEventListener("click", async event => {
  const download = event.target.closest("[data-cloud-download]");
  const remove = event.target.closest("[data-cloud-delete]");
  if (download) {
    const path = [currentPath, download.dataset.cloudDownload].filter(Boolean).join("/");
    download.disabled = true;
    try {
      const result = await request("download", { path });
      const objectUrl = URL.createObjectURL(await result.blob());
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = download.dataset.cloudDownload;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) { message(error.message, true); }
    finally { download.disabled = false; }
  }
  if (remove) {
    if (!confirm("Supprimer définitivement ce fichier ?")) return;
    const path = [currentPath, remove.dataset.cloudDelete].filter(Boolean).join("/");
    remove.disabled = true;
    try { await request("delete", { method: "DELETE", path }); await load(); }
    catch (error) { message(error.message, true); }
    finally { remove.disabled = false; }
  }
});

onAuthStateChanged(auth, async user => {
  allowed = false;
  $("cloudControls")?.classList.add("hidden");
  $("cloudAccessMessage")?.classList.remove("hidden");
  if (!user) return;
  try {
    const snapshot = await getDoc(doc(db, "users", user.uid));
    if (!snapshot.exists()) return;
    const profile = snapshot.data();
    const roles = Array.isArray(profile.roles) ? profile.roles : (profile.role ? [profile.role] : []);
    allowed = profile.active === true && roles.some(role => role === "coach" || role === "admin");
    if (allowed) {
      $("cloudControls")?.classList.remove("hidden");
      $("cloudAccessMessage")?.classList.add("hidden");
      load();
    }
  } catch (error) {
    console.error("Vérification du profil Cloud", error);
    message("Impossible de vérifier les autorisations du Cloud.", true);
  }
});
