# GitHub Actions Setup & Release Signing

## Step 1: Prepare Repository

1. Download `source-project.zip` from the **Artifacts** screen.
2. Extract it and push the contents (including `.github/workflows/anki-apk-build.yml`) to a GitHub repository.

## Step 2: Configure Release Signing Secrets (Optional, Required for Play Store)

Debug APKs are automatically signed with a temporary debug key for testing on your own phone. They cannot be published to Google Play.

For Play Store-ready `app-release.apk` / `app-release.aab`, generate your own keystore locally and **keep an offline backup**:

```bash
keytool -genkeypair -v -keystore release.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 release.jks > release.jks.base64
```

Add these GitHub repository **Actions Secrets**:

- `ANDROID_KEYSTORE_BASE64`: Contents of `release.jks.base64`
- `ANDROID_KEYSTORE_PASSWORD`: Keystore password
- `ANDROID_KEY_ALIAS`: Alias name (e.g., `upload`)
- `ANDROID_KEY_PASSWORD`: Key password

## Step 3: Trigger Build

Open the **Actions** tab on GitHub, choose **ANKI APK Cloud Build**, and click **Run workflow**. Or configure `GITHUB_ACTIONS_TOKEN` and `GITHUB_ACTIONS_REPO` on the ANKI APK server to trigger `workflow_dispatch` directly from the Build Console.
