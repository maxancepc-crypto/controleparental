# Parental Control — MVP familial

Application originale d’accompagnement familial avec des espaces parent et enfant visibles. Ce projet ne reprend ni la marque ni les ressources d’un autre produit. Il privilégie des règles compréhensibles, des rapports déclenchés à la demande et des autorisations système explicites.

## Ce qui fonctionne dans ce MVP

- Création de compte et connexion par email/mot de passe avec Firebase Authentication.
- Création d’une famille par le parent, code d’invitation à partager, puis association volontaire d’un compte enfant. Le code expire après 30 jours et le parent peut le renouveler depuis les réglages.
- Après la création d’un compte enfant sur Android, demande facultative du rôle Administrateur de l’appareil via l’écran système; aucun rôle n’est demandé à un compte parent ni à la connexion.
- Écrans parent et enfant, profil et rôle visibles, règles familiales informatives, demandes de temps supplémentaires avec réponse parentale.
- Rapport d’usage Android par application : après autorisation spéciale accordée manuellement dans Android, le compte enfant envoie le relevé à l’ouverture, au retour au premier plan et environ toutes les 15 minutes tant que l’app reste ouverte; le parent recharge les rapports Firestore à l’ouverture et à la reprise.
- Déconnexion, dissociation côté enfant et retrait d’un enfant par le parent. Les règles Firestore limitent la lecture et les écritures aux membres concernés.
- PWA destinée au navigateur sur PC, avec manifeste, service worker et cache de l’enveloppe de l’application.

## Limites à connaître

- **Android :** le rapport d’usage est synchronisé depuis l’app enfant au démarrage, à la reprise et environ toutes les 15 minutes lorsqu’elle reste au premier plan. Android peut suspendre l’app en arrière-plan ou lorsqu’elle est fermée : aucune collecte continue n’est garantie dans ces situations. L’écran parent ne peut afficher que le dernier rapport reçu. L’activation Device Administrator n’active aucune politique de verrouillage, mot de passe, effacement, caméra ou blocage d’applications. Les plafonds, plages calmes, applications à limiter, pauses et réponses aux demandes restent des repères/alertes d’interface : ils ne verrouillent pas l’appareil et ne bloquent aucune application.
- **PC / Windows :** la version prévue est une PWA dans un navigateur, installable si le navigateur le permet. Ce n’est pas un exécutable Windows et elle ne mesure ni ne bloque les logiciels Windows. Elle ne collecte pas l’historique de navigation.
- Aucun message, frappe clavier, capture cachée, localisation, contenu de page ou suivi furtif n’est collecté.
- Sur Android, les noms d’applications et durées du jour sont relus et enregistrés dans Firestore au démarrage, à la reprise et environ toutes les 15 minutes lorsque l’app enfant est au premier plan et que l’accès aux données d’utilisation est accordé. Le parent recharge les rapports depuis Firestore à l’ouverture et à la reprise; si l’app enfant ne peut pas tourner, son rapport reste le dernier reçu. L’enfant peut aussi actualiser depuis « Mon temps ».
- Le MVP ne propose pas encore de suppression complète du compte Firebase ni de purge automatique de l’historique conservé dans Firestore. La dissociation retire les accès familiaux, mais n’efface pas à elle seule les données historiques.

## Prérequis

- Node.js compatible avec Expo 58 et npm.
- Un projet Firebase que le propriétaire configure et contrôle.
- Pour compiler l’application Android : Java/JDK, Android SDK et outils Gradle adaptés. L’APK et la clé de signature ne sont pas inclus dans le dépôt.

## Configurer Firebase

1. Créez un projet Firebase et enregistrez une **application Web** dans les paramètres du projet.
2. Activez le fournisseur **Email/Password** dans Authentication, puis créez la base Cloud Firestore.
3. Copiez `.env.example` vers `.env.local` et remplissez les six valeurs `EXPO_PUBLIC_FIREBASE_*` depuis la configuration de l’application Web Firebase. Ces paramètres sont destinés au client : ne mettez jamais de clé Admin/service account ou de secret privé dans `EXPO_PUBLIC_*`.
4. Déployez les règles du dépôt, depuis la racine du projet :

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project VOTRE_PROJECT_ID
   ```

   `firebase.json` référence `firestore.rules` et `firestore.indexes.json`. Gardez les identifiants de projet dans votre environnement local ou votre configuration Firebase, pas dans un fichier commité.
5. Vérifiez les domaines autorisés dans Firebase Authentication avant d’héberger la PWA.

La configuration Firebase réelle et la configuration d’hébergement ne sont pas incluses dans le dépôt. Les paramètres Firebase client sont intégrés aux versions construites et ne doivent pas contenir de secrets serveur.

## Développement et builds

```bash
npm ci
cp .env.example .env.local
# Renseignez ensuite .env.local
npm run typecheck
npm run test:firestore
npm run dev
```

Pour produire l’export PC/PWA :

```bash
npm run build:web
```

Le résultat est écrit dans `dist/`. Hébergez-le à la racine d’un site HTTPS pour que le service worker fonctionne. Les écrans et appels Firebase nécessitent une connexion réseau, même si l’enveloppe de l’application peut être mise en cache.

Pour générer le projet natif Android :

```bash
npm run prebuild:android
```

Puis, avec Android SDK et JDK installés :

```bash
cd android
./gradlew assembleDebug
```

Le raccourci `npm run build:android` exécute un prebuild propre puis `assembleDebug`. Cet APK de développement nécessite le serveur Metro pour charger JavaScript. Pour un APK release autonome, utilisez `npm run build:android:release`. Ce script exige que le keystore de production et ses paramètres soient fournis par l’environnement de build, refuse de poursuivre si la signature release n’est pas configurée, puis vérifie que le certificat réellement présent dans l’APK correspond au keystore attendu et n’est pas le certificat Android de débogage. N’utilisez pas directement `./gradlew assembleRelease` pour contourner cette vérification. La configuration Firebase `EXPO_PUBLIC_*` est intégrée au bundle client au moment du build : construisez à nouveau après avoir renseigné `.env.local`. Une publication Play Store nécessite la vérification des exigences de distribution par le propriétaire. Le dépôt ne contient aucune clé de signature, aucun APK ni aucun AAB; les sorties de build locales sont ignorées par Git.

Le script attend les variables `ANDROID_RELEASE_STORE_FILE`, `ANDROID_RELEASE_STORE_PASSWORD`, `ANDROID_RELEASE_KEY_ALIAS` et `ANDROID_RELEASE_KEY_PASSWORD`, ainsi que `apksigner`, `keytool` et `openssl` dans le `PATH`. Après un clonage ou une modification des plugins natifs, exécutez d’abord `npm run prebuild:android`. Conservez le keystore et ses mots de passe en lieu sûr, hors du dépôt : la même clé est nécessaire pour signer les mises à jour de l’application.

## Usage Android et confidentialité

Android exige que la personne utilisant l’appareil active elle-même « accès aux données d’utilisation » dans les réglages système. Sans cette autorisation, aucun rapport d’applications n’est lu. Après accord, l’app enfant envoie les noms d’applications et leurs durées d’utilisation du jour au démarrage, au retour au premier plan et environ toutes les 15 minutes lorsqu’elle reste ouverte. L’app parent recharge les rapports Firestore à l’ouverture et à la reprise. L’inscription enfant affiche séparément l’écran système de consentement Device Administrator; le parent et la connexion ne déclenchent pas cette demande. Consultez les détails et sources Android dans [`docs/platform-notes.md`](docs/platform-notes.md).

Les règles enregistrées sont des repères visibles, pas une promesse de contrôle système. Le code ne contourne pas les autorisations Android et ne se cache pas de l’utilisateur.

## État de vérification

- `npm run typecheck` : vérifié.
- `npx expo export --platform web` : export PWA vérifié; manifeste et service worker présents dans l’export.
- `npx expo prebuild --platform android --no-install` : génération native et plugin de signature vérifiés; la compilation release est refusée sans configuration de signature.
- Les règles Firestore ont été vérifiées avec les tests en émulateur. Une configuration réelle a également été testée par création et suppression de comptes synthétiques, sans données personnelles.
- Les builds doivent être testés sur les appareils et navigateurs visés avant distribution.
