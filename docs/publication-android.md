# Publication Android depuis GitHub

Le workflow `.github/workflows/android-release.yml` construit l'AAB signé dans le cloud GitHub,
sans PC : on peut publier depuis le téléphone.

## Lancer une publication

1. Monter `versionCode` dans `android/app/build.gradle` (le Play Store refuse deux fois le même numéro).
2. Au choix :
   - GitHub (appli ou site) → onglet **Actions** → **Publication Android** → **Run workflow** ;
   - ou pousser un tag `android-vN` (ex. `git tag android-v8 && git push origin android-v8`).
3. Résultat :
   - avec le compte de service Play : la version part directement sur la piste choisie (`alpha` = test fermé par défaut) ;
   - sans : l'AAB est dans les artefacts du run (`meet-day-aab`), à importer dans la Play Console.

## Réglages, à faire une seule fois

Dans le dépôt GitHub : **Settings → Secrets and variables → Actions**.

### Secrets obligatoires (signature)

| Secret | Contenu |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | le fichier `glcompare-release.jks` encodé en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | `storePassword` de `android/keystore.properties` |
| `ANDROID_KEY_ALIAS` | `keyAlias` (`glcompare`) |
| `ANDROID_KEY_PASSWORD` | `keyPassword` |

Encoder la clé sous Windows (PowerShell), puis coller le presse-papiers dans le secret :

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\tomri\glcompare-release.jks")) | Set-Clipboard
```

### Optionnel : envoi automatique sur la Play Console

1. Google Cloud Console : créer un compte de service et une clé JSON
   (activer l'API « Google Play Android Developer »).
2. Play Console → **Utilisateurs et autorisations** → inviter l'adresse du compte de service,
   avec l'accès à l'appli Meet Day et le droit de publier sur les pistes de test.
3. Secret `PLAY_SERVICE_ACCOUNT_JSON` : tout le contenu du fichier JSON.
4. Variable (onglet *Variables*) `PLAY_TRACK`, facultative : `alpha` (test fermé, par défaut),
   `internal` ou `production`. Si ta piste de test fermé porte un autre nom, mets ce nom.
