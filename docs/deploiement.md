# Mettre Carton en ligne

## 1. Les emails, avec Brevo

1. Dans Brevo, déclare ton domaine d'envoi et ajoute les enregistrements DNS demandés (SPF, DKIM, DMARC). Sans eux, les codes finissent dans les indésirables.
2. Crée une clé SMTP, distincte de la clé API.
3. Note l'identifiant SMTP, la clé, et choisis une adresse d'envoi de ce domaine.

## 2. Dans Dokploy

1. Crée un service **Compose** relié à ce dépôt, fichier `docker-compose.yml`.
2. Dans **Environment**, colle le contenu de `.env.example` et remplis-le.
3. Dans **Domains**, ajoute ton domaine vers le service `app`, port `8080`, avec HTTPS.
4. Déploie. Les tables se créent au premier démarrage.

`BASE_URL` doit être exactement l'adresse publique, en `https`. Les liens envoyés, les aperçus et le contrôle d'origine en dépendent.

Pour déployer une version publiée plutôt que compiler sur le serveur : `git tag v0.1.0 && git push --tags`, puis `CARTON_VERSION=0.1.0`.

## 3. Vérifier

- `https://ton-domaine/api/health` répond `{"status":"ok"}`.
- Tu reçois le code de connexion, et pas dans les indésirables.
- Crée une soirée, envoie-toi le lien sur WhatsApp : l'image avec la date apparaît.
- Ouvre le lien sur un iPhone et un Android, réponds, ajoute la soirée à l'agenda.
- Ouvre `https://ton-domaine/installer` sur un téléphone et une tablette, installe l'app, puis ouvre-la depuis son icône.

WhatsApp garde les aperçus en mémoire : après un changement de date, l'ancien peut rester affiché un moment. Le lien, lui, est toujours à jour.

Pour apparaître dans les moteurs de recherche, suis ensuite [referencement.md](referencement.md).

## 4. Les sauvegardes

Tout est dans PostgreSQL. Dokploy sauvegarde les bases qu'il gère lui-même ; pour celle du fichier Compose, programme une tâche :

```sh
docker compose exec -T db pg_dump -U carton -Fc carton > carton-$(date +%F).dump
```

Pour restaurer : `docker compose exec -T db pg_restore -U carton -d carton --clean < fichier.dump`.

## Les réglages

| Variable | Rôle |
| --- | --- |
| `BASE_URL` | adresse publique, obligatoire |
| `DATABASE_URL` | connexion PostgreSQL, composée par `docker-compose.yml` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | envoi des codes, obligatoire en production |
| `TRUST_PROXY` | `true` derrière Traefik. À laisser `false` si le serveur est exposé directement, sinon un visiteur peut inventer son adresse |
| `BGG_TOKEN` | recherche BoardGameGeek, facultatif |
| `APP_ENV` | `dev` montre les codes de connexion à l'écran : jamais en ligne |
| `WEB_DIR`, `PORT` | déjà réglés dans l'image |
