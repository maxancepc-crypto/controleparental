# Notes de plateforme et sources

## Android — statistiques d’usage

Le module natif utilise `UsageStatsManager.queryUsageStats` pour agréger les durées par application depuis minuit local. Android précise que la plupart des méthodes de cette API requièrent `android.permission.PACKAGE_USAGE_STATS`, mais qu’une déclaration dans le manifeste ne suffit pas : l’utilisateur doit aussi accorder l’accès dans l’application Réglages. Une fois accordé, l’app enfant relit les statistiques à l’ouverture, au retour et toutes les 5 minutes pendant qu’elle reste au premier plan; elle les enregistre alors dans Firestore. La tâche différée Expo/WorkManager tente également de relire et d’envoyer le rapport avec un intervalle minimum demandé de 15 minutes. Le parent recharge ses données à l’ouverture, au retour et toutes les 5 minutes lorsque l’écran parent est actif. Une action d’actualisation manuelle reste disponible.

Sources officielles consultées :

- [UsageStatsManager — Android API Reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager) — exigences d’accès aux statistiques et méthodes d’agrégation.
- [Settings.ACTION_USAGE_ACCESS_SETTINGS — Android API Reference](https://developer.android.com/reference/android/provider/Settings#ACTION_USAGE_ACCESS_SETTINGS) — écran système de contrôle de l’accès aux informations d’utilisation.
- [WorkManager — Schedule periodic work](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work#schedule_periodic_work) — minimum de 15 minutes; l’intervalle est inexact et peut être retardé par les contraintes et optimisations système.
- [Expo BackgroundTask](https://docs.expo.dev/versions/latest/sdk/background-task/) — utilise WorkManager sur Android; le système contrôle le moment réel d’exécution.

## Synchronisation Android en arrière-plan

L’intervalle actif de 5 minutes est un temporisateur JavaScript et ne tourne que tant que l’app enfant est au premier plan. En arrière-plan, l’application enregistre une tâche périodique WorkManager de 15 minutes (minimum documenté). Cette tâche n’est pas un réveil ponctuel : Doze, batterie faible, réseau absent, mode veille du fabricant ou arrêt forcé peuvent la retarder ou l’empêcher. Au retour de l’app, l’envoi actif reprend et le parent revoit les dernières données envoyées. L’application ne garde pas de service permanent ni de notification persistante pour promettre un intervalle de 5 minutes.

## Android — rôle Administrateur de l’appareil

Après l’enregistrement réussi d’un profil dont le rôle `child` est déjà écrit dans Firestore, l’application lance `DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN` avec le composant `DeviceAdminReceiver` et `EXTRA_ADD_EXPLANATION`. Android affiche alors son écran de consentement; la personne peut accepter ou refuser. Une connexion, un profil parent ou une création de profil hors Android ne déclenche pas cette demande. Si l’application est déjà administrateur, Android peut ne pas réafficher l’écran.

Le manifeste déclare le receiver protégé par `android.permission.BIND_DEVICE_ADMIN`, mais le fichier `device_admin.xml` ne déclare aucun élément `<uses-policies>`. Le rôle demandé n’active donc aucune politique de verrouillage, mot de passe, effacement, chiffrement, caméra ou blocage d’applications. L’utilisateur peut désactiver l’administrateur dans les réglages Android; sur Android, il faut généralement le désactiver avant de désinstaller l’application. Ce rôle n’est pas le statut « Device Owner » et ne transforme pas l’application en gestionnaire d’appareil complet.

Android indique que certaines politiques Device Admin sont dépréciées depuis Android 9 (API 28). Cette implémentation ne demande aucune de ces politiques; l’écran système et la disponibilité peuvent varier selon la version et le fabricant.

Sources officielles : [Device administration overview](https://developer.android.com/work/device-admin), [DeviceAdminReceiver](https://developer.android.com/reference/android/app/admin/DeviceAdminReceiver) et [DevicePolicyManager](https://developer.android.com/reference/android/app/admin/DevicePolicyManager).

## Conséquence pour le MVP

La mesure n’est disponible que sur Android, après autorisation visible. Le relevé part à l’ouverture, à la reprise et toutes les 5 minutes au premier plan; la tâche de fond a un minimum non exact de 15 minutes et le parent ne recharge ses rapports toutes les 5 minutes que lorsque son écran est actif. Les règles de temps et de liste d’applications sont enregistrées et montrées à l’enfant mais le rôle Device Admin actuel ne les exécute pas. Le client PC est une PWA dans un navigateur et ne peut pas contrôler les autres programmes Windows.

### Pourquoi les règles ne bloquent pas encore les applications

Cette version ne déclare ni n’active de service d’accessibilité pour intercepter les changements d’application. Une telle voie exigerait une divulgation distincte dans l’app, un accord explicite de la personne utilisant l’appareil et la déclaration Play correspondante; elle ne couperait pas l’accès Internet et resterait désactivable dans les réglages Android. Si le produit est distribué sur Google Play comme outil de contrôle parental, la politique de surveillance demande aussi l’indicateur `isMonitoringTool=child_monitoring`, une notification persistante pendant l’exécution et une icône identifiable. Sources : [Politique Google Play AccessibilityService](https://support.google.com/googleplay/android-developer/answer/10964491?hl=fr), [données utilisateur et consentement](https://support.google.com/googleplay/android-developer/answer/10144311?hl=fr), [règlement sur les applications de surveillance](https://support.google.com/googleplay/android-developer/answer/9888380?hl=fr) et [indicateur IsMonitoringTool](https://support.google.com/googleplay/android-developer/answer/12955211?hl=fr).

Pour suspendre réellement des applications, Android documente `DevicePolicyManager.setPackagesSuspended()` pour un Device Owner ou Profile Owner (DPC), pas pour le rôle Device Administrator demandé actuellement par cette app. Un appareil Device Owner est entièrement géré; le provisionnement dédié documenté par Android commence par une réinitialisation d’usine puis une inscription. Le DPC peut également imposer un VPN toujours actif avec verrouillage réseau; cette solution demande un VPN dédié et une gestion d’appareil. Ces changements ne sont pas inclus dans cette branche. Sources : [suspension des apps Android](https://developer.android.com/work/dpc/security), [provisionnement d’appareils gérés](https://developer.android.com/work/dpc/dedicated-devices) et [VPN toujours actif avec lockdown](https://developer.android.com/work/dpc/network-telephony).

### Windows

Le client de ce dépôt est une PWA : il ne peut ni fermer les programmes Windows ni appliquer des règles au pare-feu du système. Microsoft Family Safety fournit séparément des limites d’applications/jeux pour les comptes familiaux Windows; ses filtres de sites et de recherche s’appliquent au navigateur Edge avec le compte Microsoft connecté, pas à une PWA de contrôle parental indépendante. Une solution intégrée nécessiterait un client Windows natif et un composant réseau privilégié, par exemple basé sur Windows Filtering Platform. Sources : [limites d’applications Microsoft Family Safety](https://support.microsoft.com/en-us/family-safety/set-app-and-game-limits), [filtres Web Family Safety](https://support.microsoft.com/en-us/family-safety/filter-websites-and-searches-using-microsoft-family-safety) et [Windows Filtering Platform](https://learn.microsoft.com/en-us/windows/win32/fwp/windows-filtering-platform-start-page).

## Fiabilité, dissociation et rétention

Les rapports d’usage sont calculés sur le client Android et synchronisés à la reprise, périodiquement au premier plan et par WorkManager lorsque le système exécute la tâche. Ils peuvent être absents, retardés, incomplets ou modifiés par un client compromis; les règles Firestore vérifient le format, le rôle et l’appartenance, mais ne peuvent pas prouver que les minutes déclarées correspondent à une mesure indépendante. Ces données ne doivent donc pas être présentées comme une preuve système ni comme un mécanisme de blocage.

Lorsqu’un parent dissocie un enfant, le membership, le profil (`family_id`) et la règle de contrôle sont mis à jour/supprimés atomiquement pour permettre une nouvelle adhésion. Les historiques `usage/{childId}/days` et les demandes existantes ne sont pas supprimés par ce parcours : ils restent inaccessibles via les règles à l’ancienne famille dès que le membership disparaît, mais leur rétention physique et leur suppression définitive nécessitent une procédure d’administration ou une Cloud Function dédiée, absente de ce MVP. La dissociation ne constitue donc pas une garantie d’effacement immédiat.
