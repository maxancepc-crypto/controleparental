const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const target = process.argv[2];
const testBuild = target === 'dmg-test';
const electronBuilderTarget = testBuild ? 'dmg' : target;
const appId = 'com.parentalcontrol.family.desktop';
const firebaseKeys = [
  'EXPO_PUBLIC_FIREBASE_API_KEY',
  'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'EXPO_PUBLIC_FIREBASE_APP_ID',
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: 'inherit',
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} s’est terminé avec le code ${result.status ?? 'inconnu'}.`);
  }
  return result;
}

function capture(command, args) {
  const result = spawnSync(command, args, { cwd: projectRoot, encoding: 'utf8' });
  if (result.error) throw result.error;
  return `${result.stdout || ''}\n${result.stderr || ''}`;
}

function readLocalEnv() {
  const file = path.join(projectRoot, '.env.local');
  if (!fs.existsSync(file)) return {};
  const values = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || match[2].startsWith('#')) continue;
    values[match[1]] = match[2].replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted ?? '').trim();
  }
  return values;
}

function requireFirebaseConfig() {
  const local = readLocalEnv();
  const missing = firebaseKeys.filter((key) => !(process.env[key] || local[key] || '').trim());
  if (missing.length) {
    throw new Error(`Configuration Firebase client incomplète. Renseignez les six valeurs ${missing.join(', ')} dans .env.local ou l’environnement avant un build Mac publiable.`);
  }
}

function requireMacHost() {
  if (process.platform !== 'darwin') {
    throw new Error(`Un hôte macOS est requis pour construire un DMG ou un paquet MAS; cet hôte est ${process.platform}. Aucun artefact Mac n’a été créé.`);
  }
  const version = capture('sw_vers', ['-productVersion']).trim().split('\n')[0];
  const major = Number.parseInt(version.split('.')[0], 10);
  if (!Number.isFinite(major)) throw new Error('Impossible de lire la version de macOS avec sw_vers.');
  if (electronBuilderTarget === 'dmg' && major < 11) {
    throw new Error(`electron-builder demande macOS 11 ou ultérieur pour créer un DMG; version détectée : ${version}.`);
  }
}

function requireSigning() {
  const identities = capture('security', ['find-identity', '-v', '-p', 'codesigning']);
  if (target === 'dmg') {
    const hasDeveloperId = identities.includes('Developer ID Application') || Boolean(process.env.CSC_LINK);
    const hasNotaryApiKey = process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER;
    const hasNotaryKeychain = process.env.APPLE_KEYCHAIN && process.env.APPLE_KEYCHAIN_PROFILE;
    const hasAppleIdCredentials = process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID;
    if (!hasDeveloperId) throw new Error('Le DMG de téléchargement exige une identité Developer ID Application dans le trousseau ou via CSC_LINK.');
    if (!(hasNotaryApiKey || hasNotaryKeychain || hasAppleIdCredentials)) {
      throw new Error('Le DMG de téléchargement exige aussi des identifiants Apple de notarisation (de préférence APPLE_API_KEY, APPLE_API_KEY_ID et APPLE_API_ISSUER).');
    }
    return;
  }

  const hasAppCertificate = /Mac App Distribution|3rd Party Mac Developer Application/.test(identities);
  const hasInstallerCertificate = /Mac Installer Distribution|3rd Party Mac Developer Installer/.test(identities);
  const profilePath = process.env.MAS_PROVISIONING_PROFILE;
  if (!profilePath || !fs.existsSync(profilePath)) {
    throw new Error('Le build MAS exige MAS_PROVISIONING_PROFILE pointant vers un profil App Store Connect valide pour le bundle ID choisi.');
  }
  if (!hasAppCertificate || !hasInstallerCertificate) {
    throw new Error('Le build MAS exige les certificats Mac App Distribution et Mac Installer Distribution dans le trousseau macOS.');
  }
}

function main() {
  if (!['dmg', 'dmg-test', 'mas'].includes(target)) {
    throw new Error('Usage : node scripts/build-macos-desktop.cjs <dmg|dmg-test|mas>.');
  }
  requireMacHost();
  if (!testBuild) {
    requireFirebaseConfig();
    requireSigning();
  } else {
    console.warn('DMG de test : export web sans Firebase, application non signée et non notarisée.');
  }

  const rootPackage = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  const desktopSource = path.join(projectRoot, 'desktop');
  const distDir = path.join(projectRoot, 'dist');
  const iconsetDir = path.join(projectRoot, 'assets', 'macos', 'ParentalControl.iconset');
  const iconPath = path.join(projectRoot, 'assets', 'macos', 'ParentalControl.icns');
  const builderCli = path.join(projectRoot, 'node_modules', 'electron-builder', 'cli.js');

  for (const required of [
    path.join(desktopSource, 'main.cjs'),
    path.join(desktopSource, 'package.json'),
    path.join(projectRoot, 'assets', 'images', 'icon.png'),
    builderCli,
  ]) {
    if (!fs.existsSync(required)) throw new Error(`Fichier de build absent : ${path.relative(projectRoot, required)}.`);
  }

  run('npm', ['run', 'build:web']);
  if (!fs.existsSync(path.join(distDir, 'index.html'))) throw new Error('L’export web ne contient pas dist/index.html.');
  run('iconutil', ['-c', 'icns', iconsetDir, '-o', iconPath]);

  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'parental-control-macos-'));
  try {
    fs.copyFileSync(path.join(desktopSource, 'main.cjs'), path.join(stagingDir, 'main.cjs'));
    const desktopPackage = JSON.parse(fs.readFileSync(path.join(desktopSource, 'package.json'), 'utf8'));
    desktopPackage.version = rootPackage.version;
    fs.writeFileSync(path.join(stagingDir, 'package.json'), `${JSON.stringify(desktopPackage, null, 2)}\n`);
    fs.cpSync(distDir, path.join(stagingDir, 'dist'), { recursive: true });

    const config = {
      appId,
      productName: 'Parental Control',
      electronVersion: rootPackage.devDependencies.electron,
      asar: true,
      compression: 'normal',
      artifactName: testBuild
        ? 'Parental-Control-${version}-mac-${arch}-unsigned-test.${ext}'
        : 'Parental-Control-${version}-mac-${arch}.${ext}',
      directories: {
        app: stagingDir,
        output: path.join(projectRoot, 'artifacts', testBuild ? 'macos-test' : 'macos'),
        buildResources: path.join(projectRoot, 'assets', 'macos'),
      },
      files: ['main.cjs', 'package.json', 'dist/**/*'],
      mac: {
        category: 'public.app-category.education',
        icon: iconPath,
        ...(testBuild ? { identity: null } : {}),
        hardenedRuntime: !testBuild && target === 'dmg',
        target: [{ target: electronBuilderTarget, arch: testBuild ? ['x64'] : ['universal'] }],
        ...(target === 'dmg'
          ? {
              entitlements: path.join(desktopSource, 'entitlements.mac.plist'),
              entitlementsInherit: path.join(desktopSource, 'entitlements.mac.inherit.plist'),
              notarize: true,
            }
          : {}),
      },
      ...(electronBuilderTarget === 'dmg'
        ? {
            dmg: {
              title: 'Parental Control ${version}',
              backgroundColor: '#173d36',
              window: { x: 180, y: 120, width: 540, height: 380 },
              contents: [
                { x: 130, y: 220, type: 'file' },
                { x: 410, y: 220, type: 'link', path: '/Applications' },
              ],
            },
          }
        : {
            mas: {
              category: 'public.app-category.education',
              provisioningProfile: path.resolve(process.env.MAS_PROVISIONING_PROFILE),
              entitlements: path.join(desktopSource, 'entitlements.mas.plist'),
              entitlementsInherit: path.join(desktopSource, 'entitlements.mas.inherit.plist'),
            },
          }),
    };
    const configPath = path.join(stagingDir, 'electron-builder.json');
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
    run(process.execPath, [builderCli, '--config', configPath, '--mac', electronBuilderTarget, testBuild ? '--x64' : '--universal', '--publish', 'never']);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
