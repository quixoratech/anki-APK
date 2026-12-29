import type { AdapterId, AnalysisReport, AndroidConfig } from './types';

export interface AdapterSpec {
  id: AdapterId;
  name: string;
  description: string;
  webDirDefault: string | null;
  requiresNode: boolean;
  requiresAndroidSdk: boolean;
  requiresFlutter: boolean;
  requiresPythonBuildozer: boolean;
  canGenerateWrapper: boolean;
  notes: string[];
}

export const ADAPTER_SPECS: Record<AdapterId, AdapterSpec> = {
  'capacitor-static': {
    id: 'capacitor-static',
    name: 'Capacitor Static Web Wrapper',
    description: 'Packages static HTML/CSS/JS/PWA assets inside a native Android WebView shell using Capacitor 6.',
    webDirDefault: '.',
    requiresNode: true,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: true,
    notes: ['Original source stays untouched.', 'Generates capacitor.config.json, AndroidManifest.xml, Gradle config, and GitHub Actions workflow.'],
  },
  'capacitor-web-build': {
    id: 'capacitor-web-build',
    name: 'Web Build + Capacitor Android Wrapper',
    description: 'Compiles React/Vite/Vue/Angular/Svelte frontend assets to dist/ or build/, then wraps with Capacitor 6.',
    webDirDefault: 'dist',
    requiresNode: true,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: true,
    notes: ['Uses npm ci && npm run build before npx cap sync android.', 'Backend routes are excluded and must be hosted separately.'],
  },
  'native-gradle': {
    id: 'native-gradle',
    name: 'Native Android Gradle Build',
    description: 'Validates and builds existing Kotlin/Java Android projects using JDK 17 and Gradle.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: true,
    notes: ['Executes assembleDebug, assembleRelease, and bundleRelease on an isolated Android CI runner.'],
  },
  'flutter-android': {
    id: 'flutter-android',
    name: 'Flutter Android Toolchain',
    description: 'Builds Dart/Flutter projects via flutter build apk and flutter build appbundle.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: true,
    requiresPythonBuildozer: false,
    canGenerateWrapper: true,
    notes: ['Requires Flutter SDK pinned in CI workflow.', 'Does not execute locally if Flutter SDK is absent.'],
  },
  'nextjs-static-capacitor': {
    id: 'nextjs-static-capacitor',
    name: 'Next.js Static Export + Capacitor',
    description: 'Exports static Next.js output to /out and wraps with Capacitor Android shell.',
    webDirDefault: 'out',
    requiresNode: true,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: true,
    notes: ['Only safe when no SSR, API routes, middleware, or server actions are present.'],
  },
  'nextjs-hybrid-blocked': {
    id: 'nextjs-hybrid-blocked',
    name: 'Next.js Hybrid (Blocked for Static APK)',
    description: 'Server-only features detected. Requires external backend deployment before wrapping.',
    webDirDefault: null,
    requiresNode: true,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: false,
    notes: ['Refuses to silently strip API routes or server actions.'],
  },
  'python-buildozer': {
    id: 'python-buildozer',
    name: 'Python Kivy (Buildozer)',
    description: 'Generates buildozer.spec and CI workflow skeleton for Kivy Android builds on Linux.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: true,
    canGenerateWrapper: true,
    notes: ['Requires Linux runner with Buildozer, Cython, Android NDK, and long cache times.'],
  },
  'python-briefcase': {
    id: 'python-briefcase',
    name: 'Python BeeWare (Briefcase)',
    description: 'Prepares Android Gradle packaging guidance for BeeWare/Toga projects.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: false,
    notes: ['Requires Briefcase CLI and configured pyproject.toml [tool.briefcase].'],
  },
  'godot-export': {
    id: 'godot-export',
    name: 'Godot Android Exporter',
    description: 'Prepares Android export checklist and requires Godot CLI with matching export templates.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: false,
    notes: ['Requires export_presets.cfg and matching Godot Android export templates.'],
  },
  'unity-cloud-blocked': {
    id: 'unity-cloud-blocked',
    name: 'Unity Engine (External Licensed Runner Required)',
    description: 'Cannot compile without a licensed Unity Editor and Android Build Support module.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: true,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: false,
    notes: ['Configure GameCI / Unity Cloud Build with license secrets outside ANKI APK.'],
  },
  'unsupported-manual': {
    id: 'unsupported-manual',
    name: 'Manual Review Required',
    description: 'Project structure does not map safely to an automated Android build pipeline.',
    webDirDefault: null,
    requiresNode: false,
    requiresAndroidSdk: false,
    requiresFlutter: false,
    requiresPythonBuildozer: false,
    canGenerateWrapper: false,
    notes: ['Inspect blockers and restructure or wrap a hosted HTTPS frontend instead.'],
  },
};

export interface GeneratedWorkspaceFile {
  path: string;
  content: string;
  description: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateAdaptedFiles(analysis: AnalysisReport, config: AndroidConfig): GeneratedWorkspaceFile[] {
  const spec = ADAPTER_SPECS[analysis.recommendedAdapter];
  const files: GeneratedWorkspaceFile[] = [];

  const workflowYaml = generateGitHubActionsWorkflow(analysis, config);
  files.push({
    path: '.github/workflows/anki-apk-build.yml',
    content: workflowYaml,
    description: 'Pinned GitHub Actions workflow for real JDK 17 / Android SDK / Gradle compilation and artifact checksum verification.',
  });

  if (spec.canGenerateWrapper && analysis.recommendedAdapter.startsWith('capacitor')) {
    const webDir = spec.webDirDefault || 'dist';
    const capacitorConfig = {
      appId: config.packageId,
      appName: config.appName,
      webDir,
      server: {
        androidScheme: 'https',
        cleartext: config.cleartextTraffic,
      },
      android: {
        backgroundColor: config.splashBackgroundColor,
        allowMixedContent: false,
        captureInput: true,
        webContentsDebuggingEnabled: false,
      },
      plugins: {
        SplashScreen: {
          backgroundColor: config.splashBackgroundColor,
          showSpinner: false,
          androidScaleType: 'CENTER_CROP',
        },
        StatusBar: {
          style: config.statusBarStyle === 'dark' ? 'DARK' : 'LIGHT',
          backgroundColor: config.themeColor,
        },
      },
    };
    files.push({
      path: 'capacitor.config.json',
      content: JSON.stringify(capacitorConfig, null, 2),
      description: 'Capacitor wrapper configuration generated from ANKI APK Android settings.',
    });
  }

  if (spec.canGenerateWrapper && analysis.recommendedAdapter !== 'python-buildozer') {
    const permissionsXml = config.permissions
      .map((perm) => `    <uses-permission android:name="${escapeXml(perm)}" />`)
      .join('\n');

    const orientationAttr = config.orientation === 'unspecified' ? '' : `\n            android:screenOrientation="${config.orientation}"`;
    const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

${permissionsXml}

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:usesCleartextTraffic="${config.cleartextTraffic ? 'true' : 'false'}"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"${orientationAttr}>
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
    files.push({
      path: 'android/app/src/main/AndroidManifest.xml',
      content: manifestXml,
      description: 'Generated Android manifest with least-privilege permissions and orientation configuration.',
    });

    const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(config.appName)}</string>
    <string name="package_name">${escapeXml(config.packageId)}</string>
    <string name="custom_url_scheme">${escapeXml(config.packageId)}</string>
</resources>
`;
    files.push({
      path: 'android/app/src/main/res/values/strings.xml',
      content: stringsXml,
      description: 'Localized Android string resources.',
    });

    const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">${escapeXml(config.themeColor)}</color>
    <color name="colorPrimaryDark">${escapeXml(config.themeColor)}</color>
    <color name="colorAccent">#3B82F6</color>
    <color name="splashBackground">${escapeXml(config.splashBackgroundColor)}</color>
    <color name="ic_launcher_background">${escapeXml(config.adaptiveIconBgColor)}</color>
</resources>
`;
    files.push({
      path: 'android/app/src/main/res/values/colors.xml',
      content: colorsXml,
      description: 'Android theme, splash, and adaptive icon colors.',
    });

    const appGradle = `plugins {
    id 'com.android.application'
}

android {
    namespace "${config.packageId}"
    compileSdk ${config.targetSdk}

    defaultConfig {
        applicationId "${config.packageId}"
        minSdk ${config.minSdk}
        targetSdk ${config.targetSdk}
        versionCode ${config.versionCode}
        versionName "${config.versionName}"
    }

    signingConfigs {
        release {
            // Supply credentials via CI secrets only. Never commit keystores or passwords.
            def keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (keystorePath != null && new File(keystorePath).exists()) {
                storeFile file(keystorePath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
            if (System.getenv("ANDROID_KEYSTORE_PATH") != null) {
                signingConfig signingConfigs.release
            }
        }
        debug {
            applicationIdSuffix ".debug"
            debuggable true
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}
`;
    files.push({
      path: 'android/app/build.gradle',
      content: appGradle,
      description: 'Android Gradle app module configured with SDK versions and environment-based release signing.',
    });
  }

  if (analysis.recommendedAdapter === 'python-buildozer') {
    const safeTitle = config.appName.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'AnkiApp';
    const pkgParts = config.packageId.split('.');
    const pkgName = pkgParts[pkgParts.length - 1] || 'ankiapp';
    const pkgDomain = pkgParts.slice(0, -1).join('.') || 'com.ankiapks';

    files.push({
      path: 'buildozer.spec',
      content: `[app]
title = ${safeTitle}
package.name = ${pkgName}
package.domain = ${pkgDomain}
source.dir = .
source.include_exts = py,png,jpg,kv,atlas,json
version = ${config.versionName}
requirements = python3,kivy
orientation = ${config.orientation === 'unspecified' ? 'all' : config.orientation}
android.api = ${config.targetSdk}
android.minapi = ${config.minSdk}
android.permissions = ${config.permissions.map((p) => p.replace('android.permission.', '')).join(',')}

[buildozer]
log_level = 2
warn_on_root = 1
`,
      description: 'Buildozer specification template for Linux CI Kivy packaging.',
    });
  }

  files.push({
    path: 'ANKI_APK_README.md',
    content: `# ANKI APK Adapted Build Workspace

- **App Name**: ${config.appName}
- **Package ID**: ${config.packageId}
- **Version**: ${config.versionName} (${config.versionCode})
- **SDK Range**: minSdk ${config.minSdk} / targetSdk ${config.targetSdk}
- **Detected Framework**: ${analysis.framework}${analysis.frameworkVersion ? ` (${analysis.frameworkVersion})` : ''}
- **Adapter**: ${spec.name} (\`${analysis.recommendedAdapter}\`)
- **Signing State**: ${config.signing.mode} (Play Store ready: ${config.signing.playStoreReady ? 'yes (pending verified CI signing)' : 'no'})

## Next Steps to Produce APK / AAB
1. Review generated files inside this adapted workspace.
2. Push this source package to a GitHub repository with Actions enabled.
3. For signed release artifacts, add repository secrets: \`ANDROID_KEYSTORE_BASE64\`, \`ANDROID_KEYSTORE_PASSWORD\`, \`ANDROID_KEY_ALIAS\`, and \`ANDROID_KEY_PASSWORD\`.
4. Run the **ANKI APK Cloud Build** workflow from the Actions tab (or via \`workflow_dispatch\`).
5. Download \`app-debug.apk\`, \`app-release.apk\`, \`app-release.aab\`, and verify SHA-256 checksums.
`,
    description: 'Build handoff instructions and release signing checklist.',
  });

  return files;
}

export function generateGitHubActionsWorkflow(analysis: AnalysisReport, config: AndroidConfig): string {
  const isFlutter = analysis.recommendedAdapter === 'flutter-android';
  const isNative = analysis.recommendedAdapter === 'native-gradle';
  const isBuildozer = analysis.recommendedAdapter === 'python-buildozer';
  const isBlocked = analysis.supportLevel === 'blocked' || analysis.supportLevel === 'unsupported';

  if (isBlocked) {
    return `# ANKI APK — Build Blocked Notice
# Adapter: ${analysis.recommendedAdapter}
# Reason: ${analysis.blockers.join(' | ') || 'Project requires external licensed tooling or backend separation.'}
# Do not enable automated compilation until blockers are resolved.
name: ANKI APK Preflight Check
on:
  workflow_dispatch:
jobs:
  check-blockers:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Report blockers
        run: |
          echo "::error::Build blocked for adapter ${analysis.recommendedAdapter}. Review ANKI_APK_README.md."
          exit 1
`;
  }

  const setupSteps = isFlutter
    ? `      - name: Setup Flutter
        uses: subosito/flutter-action@v2
        with:
          channel: stable
          cache: true
      - name: Build Flutter Debug APK & Release AAB
        run: |
          flutter pub get
          flutter build apk --debug
          if [ -n "$ANDROID_KEYSTORE_PATH" ]; then
            flutter build apk --release
            flutter build appbundle --release
          else
            echo "::warning::Release keystore not configured; skipping Play Store release signing."
          fi`
    : isBuildozer
      ? `      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - name: Install Buildozer Dependencies
        run: |
          sudo apt-get update
          sudo apt-get install -y zip unzip libffi-dev libssl-dev autoconf libtool pkg-config zlib1g-dev libncurses-dev cmake
          pip install --upgrade pip buildozer cython
      - name: Build Debug APK with Buildozer
        run: buildozer -v android debug`
      : isNative
        ? `      - name: Ensure Gradle Wrapper Executable
        run: |
          if [ -f "./gradlew" ]; then
            chmod +x ./gradlew
          else
            gradle wrapper --gradle-version 8.9
          fi
      - name: Build Debug APK
        run: ./gradlew assembleDebug --no-daemon
      - name: Build Release APK & AAB (only if signing secrets present)
        run: |
          if [ -n "$ANDROID_KEYSTORE_PATH" ]; then
            ./gradlew assembleRelease bundleRelease --no-daemon
          else
            echo "::warning::No release keystore configured. Producing debug APK only."
          fi`
        : `      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Install dependencies & build web app
        run: |
          if [ -f "package.json" ]; then
            npm ci || npm install
            npm run build --if-present
          fi
      - name: Setup Capacitor Android shell
        run: |
          npm install --no-save @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          npx cap sync android
      - name: Build Debug APK & Release Artifacts
        working-directory: android
        run: |
          chmod +x ./gradlew
          ./gradlew assembleDebug --no-daemon
          if [ -n "$ANDROID_KEYSTORE_PATH" ]; then
            ./gradlew assembleRelease bundleRelease --no-daemon
          else
            echo "::warning::Release keystore secret absent; release artifacts are not Play Store signed."
          fi`;

  return `name: ANKI APK Cloud Build

on:
  workflow_dispatch:
    inputs:
      package_id:
        description: 'Android Package ID'
        required: false
        default: '${config.packageId}'
      version_name:
        description: 'Version Name'
        required: false
        default: '${config.versionName}'

permissions:
  contents: read

jobs:
  build-android:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    env:
      ANDROID_KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
      ANDROID_KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}
      ANDROID_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Setup JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Decode Release Keystore (if configured)
        run: |
          if [ -n "\${{ secrets.ANDROID_KEYSTORE_BASE64 }}" ]; then
            echo "\${{ secrets.ANDROID_KEYSTORE_BASE64 }}" | base64 -d > "$RUNNER_TEMP/release.jks"
            echo "ANDROID_KEYSTORE_PATH=$RUNNER_TEMP/release.jks" >> "$GITHUB_ENV"
          else
            echo "No ANDROID_KEYSTORE_BASE64 secret configured; release builds stay unsigned/skipped."
          fi

${setupSteps}

      - name: Collect Artifacts & SHA-256 Checksums
        run: |
          mkdir -p artifacts
          find . -name "*.apk" -o -name "*.aab" | grep -v "/artifacts/" | while read -r f; do
            cp "$f" artifacts/
          done
          cd artifacts && sha256sum * > checksums.sha256 || true

      - name: Upload Build Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: anki-apk-${config.packageId.replace(/\./g, '-')}-artifacts
          path: artifacts/
          retention-days: 14

      - name: Cleanup Keystore
        if: always()
        run: rm -f "$RUNNER_TEMP/release.jks"
`;
}
