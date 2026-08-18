# INFO JOB SERVICE — ERP Web App

Application ERP moderne pour **INFO JOB SERVICE**, conçue pour centraliser la gestion commerciale : clients, devis, bons de livraison et factures. L’interface est en français et inclut une **saisie magique par IA** pour créer des documents à partir de texte, de la voix ou de fichiers importés.

## Fonctionnalités

- **Tableau de bord** — Indicateurs en temps réel (clients, devis, BL, factures), graphiques et activité récente basés sur les données réelles de la plateforme
- **Clients** — Création, modification et suppression des fiches clients
- **Devis** — Génération, consultation et export PDF au format INFO JOB
- **Bons de livraison** — Suivi et impression des BL
- **Factures** — Gestion des factures avec export PDF
- **Saisie Magique IA** — Extraction automatique des informations (client, articles, montants) depuis texte, dictée vocale ou document uploadé ; création des devis, BL et factures associés
- **Documents PDF** — Modèles alignés sur les documents officiels INFO JOB, téléchargement direct en PDF

## Stack technique

| Couche | Technologies |
|--------|--------------|
| Frontend | React 18, Vite, Tailwind CSS, Radix UI, Recharts |
| Backend | Node.js, Express, TypeScript |
| Base de données | PostgreSQL, Prisma ORM |
| IA | OpenAI API (avec repli sur extraction locale) |
| Auth | JWT |
| PDF | jsPDF, html2canvas |
| Temps réel | Socket.IO |

## Prérequis

- Node.js 18+
- Docker (pour PostgreSQL)
- Clé API OpenAI (optionnelle — l’app fonctionne avec un mode local si la clé est absente ou en erreur)

## Installation

```bash
# Cloner le dépôt
git clone https://github.com/aliiahmeeed999-hub/AI-Powered-ERP-Web-App.git
cd AI-Powered-ERP-Web-App

# Installer les dépendances
npm install

# Configurer l'environnement
cp .env.example .env
# Éditer .env avec vos valeurs (DATABASE_URL, JWT_SECRET, OPENAI_API_KEY, etc.)

# Démarrer PostgreSQL
npm run docker:up

# Migrations et données de démonstration
npm run db:migrate
npm run db:seed
```

## Lancement en développement

```bash
npm run dev
```

- **Frontend** : http://localhost:5173  
- **API** : http://localhost:3001  

### Compte de démonstration

| Champ | Valeur |
|-------|--------|
| Email | `admin@infojob.ma` |
| Mot de passe | `Admin123!` |

## Scripts utiles

| Commande | Description |
|----------|-------------|
| `npm run dev` | Lance le client et le serveur en parallèle |
| `npm run build` | Build de production du frontend |
| `npm run db:studio` | Interface Prisma Studio |
| `npm run db:reset` | Réinitialise la base et relance le seed |
| `npm run docker:prod` | Déploiement Docker production |

## Structure du projet

```
src/
├── app/          # Pages et composants React
├── server/       # API Express, services et routes
├── lib/          # Utilitaires partagés (templates PDF, etc.)
├── services/     # Clients API frontend
└── types/        # Types TypeScript
prisma/           # Schéma, migrations et seed
documents/        # Modèles de documents de référence
```

## Configuration

Copiez `.env.example` vers `.env` et renseignez au minimum :

- `DATABASE_URL` — connexion PostgreSQL
- `JWT_SECRET` / `JWT_REFRESH_SECRET` — secrets pour l’authentification
- `OPENAI_API_KEY` — clé OpenAI pour la saisie magique (optionnel)

> **Important :** ne commitez jamais le fichier `.env` contenant vos clés secrètes.

## Déploiement sur Railway

Ce projet inclut un `Dockerfile` prêt pour Railway (frontend + API + migrations Prisma).

### Option A — Depuis ce dossier (sans GitHub)

Depuis la racine du projet :

```powershell
npm install
npm run railway:login    # une seule fois — ouvre le navigateur
npm run railway:init     # crée ou lie un projet Railway
npx railway add --database postgres
npm run railway:open     # définir les variables d'environnement (voir tableau ci-dessous)
npm run railway:up       # envoie CE dossier et build via Docker
npm run railway:seed     # première fois seulement
```

Ou lancez le script guidé :

```powershell
.\scripts\railway-deploy.ps1
```

> `railway up` upload le contenu local du dossier — **pas besoin de GitHub**.

### Option B — Depuis GitHub

1. Connectez [Railway](https://railway.com) à GitHub et créez un **New Project → Deploy from GitHub repo**.
2. Sélectionnez `AI-Powered-ERP-Web-App` (branche `main`).
3. Railway détecte `railway.toml` et build via Docker.

### 2. Ajouter PostgreSQL

1. Dans le projet Railway : **+ New → Database → PostgreSQL**.
2. Ouvrez le service PostgreSQL → **Connect** → **Add reference** sur votre service web.
3. Railway injecte automatiquement `DATABASE_URL`.

### 3. Variables d'environnement (service web)

| Variable | Obligatoire | Exemple |
|----------|-------------|---------|
| `NODE_ENV` | Oui | `production` |
| `DATABASE_URL` | Oui | *(référence PostgreSQL)* |
| `JWT_SECRET` | Oui | chaîne aléatoire 32+ caractères |
| `JWT_REFRESH_SECRET` | Oui | autre chaîne 32+ caractères |
| `SMTP_HOST` | Oui | `smtp.gmail.com` |
| `SMTP_PORT` | Oui | `587` |
| `SMTP_USER` | Oui | votre email SMTP |
| `SMTP_PASSWORD` | Oui | mot de passe application |
| `SMTP_FROM` | Oui | `noreply@infojob.ma` |
| `OPENAI_API_KEY` | Non | clé OpenAI (saisie magique) |
| `OPENAI_MODEL` | Non | `gpt-4o-mini` |
| `LOG_LEVEL` | Non | `info` |

> Railway définit `PORT` automatiquement — ne le forcez pas à `3001`.

### 4. Volume pour les uploads (recommandé)

Les fichiers uploadés (logos, pièces jointes) sont stockés dans `storage/uploads`.

1. Service web → **Settings → Volumes → Add volume**
2. Mount path : `/app/storage/uploads`

Sans volume, les fichiers disparaissent à chaque redéploiement.

### 5. Premier déploiement

Après le premier build réussi :

```bash
# CLI Railway (optionnel)
npm i -g @railway/cli
railway login
railway link
railway run npm run db:seed
```

Compte démo après seed : `admin@infojob.ma` / `Admin123!`

### 6. Vérification

- Santé API : `https://votre-app.up.railway.app/api/health`
- Application : `https://votre-app.up.railway.app`

## Licence

Projet privé — INFO JOB SERVICE.
