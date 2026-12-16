# Notes de plateforme et sources

## Android — statistiques d’usage

Le module natif utilise `UsageStatsManager.queryUsageStats` pour agréger les durées par application depuis minuit local. Android précise que la plupart des méthodes de cette API requièrent `android.permission.PACKAGE_USAGE_STATS`, mais qu’une déclaration dans le manifeste ne suffit pas : l’utilisateur doit aussi accorder l’accès dans l’application Réglages. Une fois accordé, l’app enfant relit les statistiques à l’ouverture, au retour au premier plan et environ toutes les 15 minutes pendant qu’elle reste ouverte; elle les enregistre alors dans Firestore. Le parent recharge les rapports Firestore à l’ouverture et à la reprise, et l’interface enfant conserve aussi une action d’actualisation manuelle. Android peut suspendre l’application en arrière-plan ou lorsqu’elle est fermée : ces mises à jour régulières ne sont pas une collecte continue garantie.

Sources officielles consultées :

- [UsageStatsManager — Android API Reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager) — exigences d’accès aux statistiques et méthodes d’agrégation.
- [Settings.ACTION_USAGE_ACCESS_SETTINGS — Android API Reference](https://developer.android.com/reference/android/provider/Settings#ACTION_USAGE_ACCESS_SETTINGS) — écran système de contrôle de l’accès aux informations d’utilisation.

## Android — rôle Administrateur de l’appareil

Après l’enregistrement réussi d’un profil dont le rôle `child` est déjà écrit dans Firestore, l’application lance `DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN` avec le composant `DeviceAdminReceiver` et `EXTRA_ADD_EXPLANATION`. Android affiche alors son écran de consentement; la personne peut accepter ou refuser. Une connexion, un profil parent ou une création de profil hors Android ne déclenche pas cette demande. Si l’application est déjà administrateur, Android peut ne pas réafficher l’écran.

Le manifeste déclare le receiver protégé par `android.permission.BIND_DEVICE_ADMIN`, mais le fichier `device_admin.xml` ne déclare aucun élément `<uses-policies>`. Le rôle demandé n’active donc aucune politique de verrouillage, mot de passe, effacement, chiffrement, caméra ou blocage d’applications. L’utilisateur peut désactiver l’administrateur dans les réglages Android; sur Android, il faut généralement le désactiver avant de désinstaller l’application. Ce rôle n’est pas le statut « Device Owner » et ne transforme pas l’application en gestionnaire d’appareil complet.

Android indique que certaines politiques Device Admin sont dépréciées depuis Android 9 (API 28). Cette implémentation ne demande aucune de ces politiques; l’écran système et la disponibilité peuvent varier selon la version et le fabricant.

Sources officielles : [Device administration overview](https://developer.android.com/work/device-admin), [DeviceAdminReceiver](https://developer.android.com/reference/android/app/admin/DeviceAdminReceiver) et [DevicePolicyManager](https://developer.android.com/reference/android/app/admin/DevicePolicyManager).

## Conséquence pour le MVP

La mesure n’est disponible que sur Android, après autorisation visible. Le relevé est envoyé à l’ouverture, à la reprise et environ toutes les 15 minutes tant que l’app enfant reste au premier plan; le parent recharge les dernières données reçues depuis Firestore. Les règles de temps et d’applications ne sont pas exécutées par le système; cette version n’implémente pas le blocage d’applications ou de sites.

## Fiabilité, dissociation et rétention

Les rapports d’usage sont fournis par le client Android et synchronisés à la demande de l’enfant. Ils peuvent être absents, retardés, incomplets ou modifiés par un client compromis; les règles Firestore vérifient le format, le rôle et l’appartenance, mais ne peuvent pas prouver que les minutes déclarées correspondent à une mesure indépendante. Ces données ne doivent donc pas être présentées comme une preuve système ni comme un mécanisme de blocage.

Lorsqu’un parent dissocie un enfant, le membership, le profil (`family_id`) et la règle de contrôle sont mis à jour/supprimés atomiquement pour permettre une nouvelle adhésion. Les historiques `usage/{childId}/days` et les demandes existantes ne sont pas supprimés par ce parcours : ils restent inaccessibles via les règles à l’ancienne famille dès que le membership disparaît, mais leur rétention physique et leur suppression définitive nécessitent une procédure d’administration ou une Cloud Function dédiée, absente de ce MVP. La dissociation ne constitue donc pas une garantie d’effacement immédiat.
