// Same as app.json; for the visual-QA web preview (EXPO_PUBLIC_MOCK=1) native-only plugins that are not installed locally are dropped (the map is MapLibre Native: no API key, no Google/Apple base map).
const base = require('./app.json');
module.exports = () => {
  const cfg = base.expo;
  const web = { bundler: 'metro', output: 'single' }; // web target is always on (static SPA export: `npm run web:export`)
  if (process.env.EXPO_PUBLIC_MOCK !== '1') return { ...cfg, web: { ...(cfg.web || {}), ...web } };
  return { ...cfg, plugins: (cfg.plugins || []).filter((p) => (Array.isArray(p) ? p[0] : p) !== 'expo-notifications' && (Array.isArray(p) ? p[0] : p) !== '@maplibre/maplibre-react-native'), web };
};
