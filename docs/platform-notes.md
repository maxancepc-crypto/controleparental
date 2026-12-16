# Notes de plateforme et sources

## Android — statistiques d’usage

Le module natif utilise `UsageStatsManager.queryUsageStats` pour agréger les durées par application depuis minuit local. Android précise que la plupart des méthodes de cette API requièrent `android.permission.PACKAGE_USAGE_STATS`, mais qu’une déclaration dans le manifeste ne suffit pas : l’utilisateur doit aussi accorder l’accès dans l’application Réglages. Le module ouvre cet écran de permission, vérifie l’accès puis attend une synchronisation manuelle depuis l’interface enfant.

Sources officielles consultées :

- [UsageStatsManager — Android API Reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager) — exigences d’accès aux statistiques et méthodes d’agrégation.
- [Settings.ACTION_USAGE_ACCESS_SETTINGS — Android API Reference](https://developer.android.com/reference/android/provider/Settings#ACTION_USAGE_ACCESS_SETTINGS) — écran système de contrôle de l’accès aux informations d’utilisation.

## Conséquence pour le MVP

La mesure n’est disponible que sur Android, après autorisation visible. L’export des données reste explicitement déclenché par l’enfant. Les règles de temps et d’applications ne sont pas exécutées par le système; cette version n’implémente pas le blocage d’applications ou de sites.

## Fiabilité, dissociation et rétention

Les rapports d’usage sont fournis par le client Android et synchronisés à la demande de l’enfant. Ils peuvent être absents, retardés, incomplets ou modifiés par un client compromis; les règles Firestore vérifient le format, le rôle et l’appartenance, mais ne peuvent pas prouver que les minutes déclarées correspondent à une mesure indépendante. Ces données ne doivent donc pas être présentées comme une preuve système ni comme un mécanisme de blocage.

Lorsqu’un parent dissocie un enfant, le membership, le profil (`family_id`) et la règle de contrôle sont mis à jour/supprimés atomiquement pour permettre une nouvelle adhésion. Les historiques `usage/{childId}/days` et les demandes existantes ne sont pas supprimés par ce parcours : ils restent inaccessibles via les règles à l’ancienne famille dès que le membership disparaît, mais leur rétention physique et leur suppression définitive nécessitent une procédure d’administration ou une Cloud Function dédiée, absente de ce MVP. La dissociation ne constitue donc pas une garantie d’effacement immédiat.
