# PafStat V17 · Joueurs et administration privée

## Démarrage conseillé pour ton site existant

Garde le site Netlify déjà utilisé et son domaine. La V17 utilise d’abord le même stockage Netlify Blobs que la V16.1. Les joueurs conservent leur mode de connexion et leur code privé. L’administration utilise un compte Supabase distinct. Tu peux donc activer l’admin avant toute migration PostgreSQL.

### 1. Crée ton unique accès

1. Sur https://supabase.com/dashboard crée un projet dédié, de préférence en Europe. Active la double authentification sur tes comptes hébergeurs. Dans Authentication, désactive les inscriptions publiques et les connexions anonymes. Garde la connexion par mot de passe et active la vérification par application d’authentification (TOTP).
2. Dans Authentication → Users → Add user, crée ton compte propriétaire avec ton adresse, un mot de passe unique et une adresse confirmée. Utilise uniquement une adresse dont tu as le contrôle. Copie son User UID, avec les tirets. Ne crée aucun compte joueur dans Supabase Auth.
3. Dans les paramètres du projet, relève l’URL du projet et la clé publique « Publishable ». N’utilise aucune clé secrète pour ce champ.

### 2. Configure le site Netlify

Dans Project configuration → Environment variables, crée les trois variables ci-dessous. Sélectionne le contexte Production et la portée Functions si elle est proposée. Les aperçus et les branches de test ne doivent pas avoir accès aux secrets de production.

| Nom exact | Valeur |
| --- | --- |
| SUPABASE_URL | URL au format https://REFERENCE.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | Clé publique commençant par sb_publishable_ |
| PAF_ADMIN_UID | User UID du propriétaire |

Ne mets ni mot de passe ni clé privée dans les fichiers, sur GitHub ou dans une conversation. Sans les trois variables, la page admin reste verrouillée. Pour révoquer rapidement l’accès, retire PAF_ADMIN_UID et redéploie. Révoque aussi les sessions dans Supabase en cas de perte. Limite les accès aux consoles et aux déploiements, qui donnent des pouvoirs au-delà de cette interface.

### 3. Déploie sur le projet existant

Utilise un dépôt privé. Fais une sauvegarde protégée avant de modifier la production.

- Dépôt avec fichiers décompressés — mets le contenu du ZIP à la racine en gardant public, lib, netlify, tests et les fichiers de configuration ensemble. Vérifie que le fichier netlify.toml est à la racine. Commande de construction « npm test », dossier publié « public », fonctions « netlify/functions ». Netlify doit installer les dépendances avant les tests. Utilise Node 22 ou 24.
- Dépôt contenant uniquement PafStat.zip — si ton projet utilise déjà la commande unzip, renomme cette archive PafStat.zip et remplace celle du dépôt. Commande « unzip -o PafStat.zip && npm ci && npm test ». Règle manuellement les mêmes dossiers de publication et de fonctions, le fichier netlify.toml extrait pendant la construction arrive trop tard pour configurer cette étape.
- Le HTML de démonstration est indépendant. Ne le mets pas dans public. Un simple glisser-déposer de fichiers statiques ne déploie pas le serveur.

Après déploiement, vérifie la présence des fonctions social, admin et cleanup. Ferme les anciens onglets, rouvre l’adresse habituelle sans effacer les données du navigateur. Les joueurs utilisent la racine du site. Pour toi, ajoute /admin/ à l’adresse dans Safari.

### 4. Première connexion

Saisis ton e-mail et ton mot de passe. Scanne le QR dans une application d’authentification ou saisis la clé sur le même téléphone. Conserve une sauvegarde protégée de ce facteur. Entre le code à six chiffres. Ne partage ni le QR, ni la clé, ni le code. L’identifiant autorisé et la double authentification récente sont vérifiés par le serveur pour chaque requête. La session du tableau reste en mémoire et se verrouille après 29 minutes ou lorsque tu quittes la page. Aucun bouton d’administration dans l’espace joueur.

Si le tableau semble vide, vérifie d’abord le domaine et le site sélectionnés. Les joueurs restés en mode Local ne figurent pas dans la base. Pour vérifier le suivi, crée un profil de test, ouvre Réglages → Confidentialité et audience, accepte la mesure puis consulte Joueurs dans l’administration. Retire ensuite ton accord pour vérifier l’effacement. Ne suspends ni ne supprime un vrai compte pour faire un test.

## Ce que les chiffres représentent

- Inscrits et inscriptions concernent les profils synchronisés encore présents. Un joueur peut avoir plusieurs profils. La date d’inscription antérieure est conservée si disponible. Les visites passées ne sont pas reconstituées.
- Le suivi est facultatif et désactivé par défaut. Les heures et temps sont estimés côté serveur. Un signal est envoyé environ toutes les 30 secondes si le joueur interagit. La mise en arrière-plan ou une minute sans interaction déclenche une pause. Une perte réseau, plusieurs onglets ou une fermeture brutale peuvent affecter l’estimation. « En ligne » signifie un signal récent de moins de 90 secondes sans pause. Les sessions sont séparées à minuit à Paris, après une pause ou après 90 secondes sans signal.
- La vue d’ensemble est actualisée chaque minute quand elle est visible. Le bouton de rafraîchissement fonctionne aussi à la demande. Les filtres portent sur 7, 30 ou 90 jours, aujourd’hui inclus. Pour le retour à J+30, choisis 90 jours. Les taux portent sur les participants ayant accepté dès leur inscription et ayant atteint la date mesurée.
- Les mesures sont limitées à 90 jours et purgées chaque jour hors maintenance, ainsi qu’au prochain usage. Un retrait supprime les mesures en ligne. L’historique des actions administratives est limité à 100 entrées sur 90 jours. Les totaux d’actions sociales nécessitent 10 participants actifs. Aucun message, score intime, détail du journal, portrait ou code de récupération n’est renvoyé par la fonction admin.
- Une annonce est visible à la prochaine synchronisation et dans les notifications. Fermer les inscriptions laisse les profils existants fonctionner. La suspension bloque les opérations sociales du profil, sauf suppression et retrait du suivi. Elle ne bloque pas l’usage local ou la création d’un autre profil. La suppression nécessite une suspension et la saisie du pseudo. Elle supprime le profil serveur, ses relations et ses conversations, pas les copies locales.
- Le journal local, les photos originales, les heures des événements intimes et le sport restent sur l’appareil. Comme dans la V16.1, le mode social synchronise les totaux de pafs par jour, les messages et, si activé, le portrait. Les amis et les membres d’une même ligue ont accès au calendrier de pafs. Les messages ne sont pas chiffrés de bout en bout. L’accès direct à l’hébergement et à la base reste privilégié. Avant ouverture au public, prévoir une revue de confidentialité, des mentions adaptées, un contact pour les droits des personnes et une revue de sécurité.

## Facultatif · Transférer les profils vers PostgreSQL

Cette étape est indépendante de la connexion admin. Reste sur Netlify si tu souhaites seulement activer ton tableau de bord. Pour une migration, conserve une sauvegarde protégée et préviens les joueurs de l’interruption.

1. Vérifie le nombre de profils dans l’admin. Le transfert exige au moins un profil existant. Dans le projet Supabase dédié, exécute installation.sql depuis SQL Editor. La table doit être vide. Elle est réservée au serveur.
2. Sur Netlify, ajoute SUPABASE_SECRET_KEY avec la clé serveur sb_secret_… dans les secrets des fonctions de production uniquement. Ajoute PAF_STORAGE avec la valeur migration. Redéploie et attends la fin des écritures précédentes. Les sauvegardes et changements en ligne seront suspendus. Évite les anciens déploiements accessibles en parallèle.
3. Connecte-toi sur /admin/ et choisis « Copier les profils vers Supabase ». L’action vérifie le nombre de profils, insère sans écraser et compare la copie au document source. Attends la confirmation de vérification. Si la copie échoue, ne bascule pas. Rétablis PAF_STORAGE à netlify et redéploie, puis diagnostique la copie avant toute nouvelle tentative.
4. Après vérification seulement, fixe PAF_STORAGE à supabase et redéploie. Vérifie l’accès avec un profil test, les comptes et les ligues. Une fois de nouvelles données écrites, ne rebascule jamais simplement sur l’ancienne copie. Elle ne reçoit plus les écritures. Protège-la et prévois sa suppression conformément à ta durée de sauvegarde. Les retraits et suppressions ne se propagent pas automatiquement à une ancienne copie.
5. Les deux modes conservent un document commun avec contrôle de révision. La limite applicative est de 500 profils, sans garantie de capacité. Pour une utilisation intensive, normaliser les tables et tester la charge avant d’augmenter cette limite.

## Vérification locale

Node 22 ou 24. Exécuter npm ci puis npm test. npm run dev démarre la démo joueur locale sur http://127.0.0.1:8053 avec un stockage en mémoire et une administration verrouillée. Le fichier PafStat-Admin-Demo.html fourni séparément est une simulation interactive sur des données fictives.
