// Expo CLI defaults to a development client when expo-dev-client is installed.
// Keep the tester tunnel command usable with the iOS Camera app.
const fs = require('node:fs');
const path = require('node:path');

const expoRoot = path.dirname(require.resolve('expo/package.json'));
const cliRoot = path.dirname(require.resolve('@expo/cli/package.json', {paths: [expoRoot]}));

function patch(relativePath, original, replacement) {
  const file = path.join(cliRoot, 'build/src/start', relativePath);
  const source = fs.readFileSync(file, 'utf8');
  if (source.includes(replacement)) return;
  if (!source.includes(original)) {
    console.warn('Expo Go tunnel: CLI changed, review ' + relativePath);
    return;
  }
  fs.writeFileSync(file, source.replace(original, replacement));
}

patch('resolveOptions.js',
  "const isAutoDevClient = args['--dev-client'] == null && args['--go'] == null &&",
  "const isAutoDevClient = host !== 'tunnel' && args['--dev-client'] == null && args['--go'] == null &&");

patch('server/BundlerDevServer.js',
  'getRedirectUrl(platform = null) {',
  `getRedirectUrl(platform = null) {
        const tunnelUrl = this.getTunnelUrl();
        if (!this.isDevClient && tunnelUrl) {
            const url = new URL('/_expo/link', tunnelUrl);
            url.searchParams.set('choice', 'expo-go');
            if (platform === 'emulator') url.searchParams.set('platform', 'android');
            if (platform === 'simulator') url.searchParams.set('platform', 'ios');
            return url.toString();
        }`);
