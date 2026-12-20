# Parental Control sur Mac — DMG et Mac App Store

## État actuel

Le dépôt de travail contient maintenant un wrapper Electron réutilisant l’interface web et le logo B. L’export web Expo s’est terminé avec succès, mais aucun `.dmg`, `.app` signé ou paquet de soumission Mac App Store n’a été créé : la machine de build actuelle est Linux x86_64. La documentation d’electron-builder indique que la création d’un DMG demande un hôte macOS 11 ou ultérieur.

Le wrapper afficherait l’interface dans une fenêtre Electron; il n’ajoute pas de contrôle parental macOS. Il ne surveille pas les apps Mac, ne bloque ni les apps ni Internet et ne réalise pas de synchronisation parentale de bureau. Les six variables de configuration Firebase sont vides dans `.env.example`; sans configuration client réelle, l’authentification et Firestore sont désactivés dans ce build. Ce candidat ne serait donc pas un produit Mac parental fonctionnel.

## Deux voies de distribution distinctes

### Téléchargement direct : DMG

Un DMG est le format habituel pour télécharger une app Mac et la glisser dans Applications. Pour une diffusion normale sur les Mac récents, il faut construire l’application sur macOS, la signer avec un certificat **Developer ID Application**, activer le Hardened Runtime, la faire notariser par Apple puis vérifier/stapler le ticket. Si un installateur `.pkg` était choisi à la place, il lui faudrait aussi le certificat Developer ID Installer. La notarisation est un contrôle de sécurité automatisé, pas la revue de l’App Store.

### Mac App Store : paquet `.pkg`, pas DMG

Le DMG est pour la distribution hors Store. Pour Mac App Store, electron-builder produit un paquet `.pkg` distinct à téléverser dans App Store Connect; Apple traite ensuite la soumission et la revue. Il faut un Apple Developer Program actif, un App ID explicite et disponible, une fiche App Store Connect, un profil App Store Connect lié au bundle ID/aux entitlements, un certificat **Mac App Distribution** et un certificat **Mac Installer Distribution**.

L’app doit être dans l’**App Sandbox**. Le wrapper actuel ouvre un serveur HTTP local sur `127.0.0.1`; la configuration préparatoire prévoit donc l’entitlement `network.server`. Les appels Firebase nécessiteraient `network.client`. Ces autorisations doivent être testées dans un build MAS signé, et chacune doit rester justifiée. Si l’écoute locale pose problème dans le sandbox ou à la revue, le wrapper devrait être refait pour servir les fichiers par un protocole local sans serveur HTTP.

Apple exige les métadonnées App Store Connect, une classification d’âge, les déclarations exactes de confidentialité, une politique de confidentialité accessible, des captures d’écran et des notes de revue. Le questionnaire doit refléter les données réellement collectées et les fonctions réellement disponibles; aucun âge ou libellé marketing n’est présumé dans ce rapport. La disponibilité et l’acceptation du bundle ID candidat `com.parentalcontrol.family.desktop` restent à vérifier dans l’équipe Apple du propriétaire.

Depuis le 28 avril 2026, la page Apple des exigences de téléversement impose Xcode 26 ou ultérieur et un SDK 26 pour les plateformes qu’elle énumère (iOS, iPadOS, tvOS, visionOS et watchOS); elle ne précise pas une version macOS minimale dans cette entrée. Il faudra vérifier le SDK/macOS effectivement accepté par App Store Connect au moment du build et examiner les frameworks Electron embarqués. Les apps Mac envoyées à App Store Connect ne doivent pas contenir l’attribut quarantine `com.apple.quarantine`.

## Préparation locale effectuée

- L’export statique web du projet avec le logo B a été généré dans `dist/`.
- Le wrapper Electron existant a été repris sous `desktop/` dans la branche locale.
- Les PNG aux tailles Apple ont été préparés depuis `assets/images/icon.png` dans `assets/macos/ParentalControl.iconset/`; `iconutil` les convertira en `.icns` sur Mac.
- `npm run build:mac:dmg` et `npm run build:mac:mas` sont des scripts locaux préparés. Ils refusent un hôte non macOS et un build publiable sans Firebase, certificat/profil et notarisation nécessaires. Aucune commande de publication, upload, création de certificat, notarisation ou soumission n’a été lancée.
- Une installation propre devra utiliser `npm ci --legacy-peer-deps` tant que le conflit déjà présent entre `@firebase/rules-unit-testing` (peer Firebase 11) et Firebase 13 n’est pas résolu.

## Prochaine étape avant un candidat installable

Il faut un hôte macOS (11+ pour le DMG) afin de produire et tester les binaires. Il faut ensuite configurer le projet Firebase du propriétaire, tester l’authentification et les parcours sur Mac, décider des fonctionnalités réellement promises sur Mac, puis obtenir les certificats/profils appropriés. Avant toute soumission App Store, le propriétaire devra confirmer le bundle ID, le compte/équipe Apple, les disclosures, la classification d’âge, la politique de confidentialité, les captures d’écran et les notes de revue.

## Sources

- [electron-builder — DMG](https://www.electron.build/v26/docs/dmg/) · [electron-builder — macOS et signature](https://www.electron.build/v26/docs/mac/) · [electron-builder — Mac App Store](https://www.electron.build/v26/docs/mas/)
- Apple : [App Sandbox](https://developer.apple.com/documentation/security/app-sandbox) · [App Sandbox entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.app-sandbox) · [App Store provisioning profile](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/) · [certificats](https://developer.apple.com/help/account/certificates/certificates-overview)
- Apple : [Notariser un logiciel macOS](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) · [exigences d’upload actuelles](https://developer.apple.com/support/upcoming-requirements/) · [classification d’âge](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/) · [confidentialité App Store Connect](https://developer.apple.com/help/app-store-connect/manage-app-privacy/) · [règles de revue](https://developer.apple.com/app-store/review/guidelines/) · [téléverser un build](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
