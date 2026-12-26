# Serveur Cloud DMA (Backblaze B2)

Ce Worker sert de passerelle privée entre l'application GitHub Pages et le bucket Backblaze B2. Les clés B2 ne doivent jamais être placées dans le code du site.

## Variables à configurer comme secrets / variables du Worker

- `FIREBASE_PROJECT_ID` : `dma-danse-moderne-academy`
- `B2_ENDPOINT` : `https://s3.eu-central-003.backblazeb2.com`
- `B2_BUCKET` : `dma-cloud`
- `B2_REGION` : `eu-central-003`
- `B2_KEY_ID` : identifiant de la clé d'application Backblaze
- `B2_APPLICATION_KEY` : clé secrète d'application Backblaze (secret)

Le Worker doit être déployé sur Cloudflare Workers. Ajouter `B2_KEY_ID` et `B2_APPLICATION_KEY` comme secrets, pas comme variables visibles. Les autres paramètres peuvent être des variables.

## Sécurité et accès

- Le Worker vérifie le jeton Firebase et relit le profil Firestore à chaque requête.
- Seuls les comptes DMA actifs ayant le rôle `coach` ou `admin` sont admis.
- Les objets `private/<uid>/...` sont isolés par identifiant Firebase.
- Les objets `shared/...` sont communs aux coachs et administrateurs.
- Le bucket Backblaze doit rester privé.
- Origine autorisée : `https://padoxvytaly-sys.github.io`.

## API

- `GET ?action=list&scope=private|shared&path=dossier`
- `PUT ?action=folder&scope=private|shared&path=nom-du-dossier`
- `PUT ?action=upload&scope=private|shared&path=nom-du-fichier` (corps = fichier, 20 Mo max)
- `GET ?action=download&scope=private|shared&path=nom-du-fichier`
- `DELETE ?action=delete&scope=private|shared&path=nom-du-fichier`

Toutes les requêtes nécessitent `Authorization: Bearer <Firebase ID token>`.

Cette première version gère les dossiers (création), l'envoi, la liste, le téléchargement et la suppression. Le déplacement et le renommage seront ajoutés ensuite.
