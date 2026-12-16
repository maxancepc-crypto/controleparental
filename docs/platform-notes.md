# Notes de plateforme et sources

## Android — statistiques d’usage

Le module natif utilise `UsageStatsManager.queryUsageStats` pour agréger les durées par application depuis minuit local. Android précise que la plupart des méthodes de cette API requièrent `android.permission.PACKAGE_USAGE_STATS`, mais qu’une déclaration dans le manifeste ne suffit pas : l’utilisateur doit aussi accorder l’accès dans l’application Réglages. Le module ouvre cet écran de permission, vérifie l’accès puis attend une synchronisation manuelle depuis l’interface enfant.

Sources officielles consultées :

- [UsageStatsManager — Android API Reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager) — exigences d’accès aux statistiques et méthodes d’agrégation.
- [Settings.ACTION_USAGE_ACCESS_SETTINGS — Android API Reference](https://developer.android.com/reference/android/provider/Settings#ACTION_USAGE_ACCESS_SETTINGS) — écran système de contrôle de l’accès aux informations d’utilisation.

## Conséquence pour le MVP

La mesure n’est disponible que sur Android, après autorisation visible. L’export des données reste explicitement déclenché par l’enfant. Les règles de temps et d’applications ne sont pas exécutées par le système; cette version n’implémente pas le blocage d’applications ou de sites.
