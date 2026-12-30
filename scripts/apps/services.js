import { files } from './memory-files.js';
import { haptics } from './controls/haptics.js';

// Per-frame, in-memory services. This comparison must never write to a device or a real account.
const dbs = new Map(),
  directories = new Set();
let ready, engine;

export function prepareSQLite() {
  // The tracking journal reads its current session synchronously on mount.
  // Share the same SQL.js instance and database names with asynchronous opens.
  return ready ??= window.initSqlJs({
    locateFile: () => new URL('../mobile/sql-wasm.wasm', location.href).href,
  }).then(sql => (engine = sql));
}
function connection(db) {
  const runSync = (sql, ...p) => {
    db.run(sql, Array.isArray(p[0]) ? p[0] : p);
    return {
      changes: db.getRowsModified(),
      lastInsertRowId: db.exec('SELECT last_insert_rowid()')[0]?.values[0][0],
    };
  };
  const getAllSync = (sql, ...p) => {
    const stmt = db.prepare(sql),
      rows = [];
    try {
      stmt.bind(Array.isArray(p[0]) ? p[0] : p);
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  };
  const methods = {
    runSync,
    getAllSync,
    getFirstSync: (...p) => getAllSync(...p)[0] ?? null,
    execSync: (sql) => {
      db.exec(sql);
    },
  };
  return {
    ...methods,
    ...Object.fromEntries(
      Object.entries(methods).map(([k, fn]) => [k.replace('Sync', 'Async'), async (...args) => fn(...args)]),
    ),
    closeAsync: async () => {},
    withTransactionAsync: async (fn) => {
      db.run('BEGIN');
      try {
        await fn();
        db.run('COMMIT');
      } catch (e) {
        db.run('ROLLBACK');
        throw e;
      }
    },
  };
}
function openDatabaseSync(name) {
  if (!engine) throw Error('SQLite has not finished loading');
  if (!dbs.has(name)) dbs.set(name, connection(new engine.Database()));
  return dbs.get(name);
}
async function openDatabaseAsync(name) {
  await prepareSQLite();
  return openDatabaseSync(name);
}
class SQLiteStorage {
  items = new Map();
  getItemSync(k) {
    return this.items.get(k) ?? null;
  }
  setItemSync(k, v) {
    this.items.set(k, v);
  }
  removeItemSync(k) {
    this.items.delete(k);
  }
  async getItemAsync(k) {
    return this.getItemSync(k);
  }
  async setItemAsync(k, v) {
    this.setItemSync(k, v);
  }
  async removeItemAsync(k) {
    this.removeItemSync(k);
  }
}
class File {
  constructor(...parts) {
    this.uri = parts.map((p) => p?.uri || p).join('/');
    this.name = this.uri.split('/').at(-1);
  }
  get exists() {
    return files.has(this.uri);
  }
  get size() {
    const data = files.get(this.uri);
    return typeof data === 'string' ? new TextEncoder().encode(data).byteLength : (data?.byteLength ?? 0);
  }
  create() {
    files.set(this.uri, '');
  }
  delete() {
    files.delete(this.uri);
  }
  write(data) {
    files.set(this.uri, data);
  }
  move(destination) {
    if (!this.exists) throw new Error('No file to move');
    files.set(destination.uri, files.get(this.uri));
    files.delete(this.uri);
    this.uri = destination.uri;
    this.name = destination.name;
  }
  async bytes() {
    if (!this.exists) {
      if (!this.uri.startsWith('./assets/')) throw Error('File unavailable');
      const response = await fetch(new URL(this.uri, window.mobileBase));
      if (!response.ok) throw new Error('Could not load the bundled asset');
      return new Uint8Array(await response.arrayBuffer());
    }
    let b = files.get(this.uri);
    return typeof b === 'string' ? new TextEncoder().encode(b) : b;
  }
  copy(destination) {
    if (!this.exists) throw new Error('No file to copy');
    files.set(destination.uri, files.get(this.uri));
  }
  textSync() {
    if (!this.exists) throw Error('File unavailable');
    const data = files.get(this.uri);
    return typeof data === 'string' ? data : new TextDecoder().decode(data);
  }
  async text() {
    return new TextDecoder().decode(await this.bytes());
  }
}
// PGMaps commits a completed data download by moving a staging directory.
// Keep the transaction entirely inside the iframe, including nested files.
class Directory extends File {
  get exists() {
    return directories.has(this.uri);
  }
  create({ intermediates } = {}) {
    directories.add(this.uri);
    if (intermediates) {
      let path = this.uri;
      while (path.includes('/')) {
        path = path.slice(0, path.lastIndexOf('/'));
        directories.add(path);
      }
    }
  }
  list() {
    const child = (path) => path.startsWith(this.uri + '/') && !path.slice(this.uri.length + 1).includes('/');
    return [
      ...Array.from(directories)
        .filter(child)
        .map((path) => new Directory(path)),
      ...Array.from(files.keys())
        .filter(child)
        .map((path) => new File(path)),
    ];
  }
  delete() {
    for (const entry of this.list()) entry.delete();
    directories.delete(this.uri);
  }
  move(destination) {
    if (!this.exists || destination.exists || destination.uri.startsWith(this.uri + '/'))
      throw new Error('Invalid directory move');
    destination.create({ intermediates: true });
    for (const entry of this.list()) entry.move(new entry.constructor(destination, entry.name));
    directories.delete(this.uri);
    this.uri = destination.uri;
    this.name = destination.name;
  }
}
const none = async () => ({ canceled: true }),
  unavailable = () => {
    throw Error('Unavailable in AppPath. Use the native app.');
  },
  noop = () => {},
  denied = async () => ({ granted: false, status: 'denied', canAskAgain: false }),
  no = async () => false;
// Only a place chosen in the Device panel. The browser's own is never asked for
// here, because the app wants it as soon as it opens.
const simulatedPlace = () => window.AppPathDevice?.settings?.place();
const mayLocate = async () =>
  simulatedPlace() ? { granted: true, status: 'granted', canAskAgain: true } : denied();
const locate = () =>
  new Promise((done) =>
    simulatedPlace() ? navigator.geolocation.getCurrentPosition(done, () => done(null)) : done(null),
  );
const store = new SQLiteStorage();
export const services = {
  'expo-sqlite': {
    openDatabaseAsync,
    openDatabaseSync,
    deserializeDatabaseAsync: async (bytes) => connection(new (await prepareSQLite()).Database(bytes)),
  },
  'expo-sqlite/kv-store': Object.assign(store, { SQLiteStorage }),
  'expo-secure-store': {
    getItemAsync: async () => null,
    setItemAsync: unavailable,
    deleteItemAsync: unavailable,
    isAvailableAsync: no,
  },
  'expo-file-system': {
    File,
    Directory,
    Paths: { document: 'memory:documents', cache: 'memory:cache' },
    FileMode: {},
  },
  'expo-image-picker': {
    launchImageLibraryAsync: none,
    launchCameraAsync: none,
    requestCameraPermissionsAsync: denied,
    requestMediaLibraryPermissionsAsync: denied,
  },
  'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: unavailable },
  'expo-sharing': { isAvailableAsync: no, shareAsync: unavailable },
  'expo-document-picker': { getDocumentAsync: none },
  'expo-crypto': {
    randomUUID: () => crypto.randomUUID(),
    digest: (a, d) => crypto.subtle.digest(a, d),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  },
  // Walk alerts need a recording, which needs the phone's own location service.
  'expo-notifications': {
    AndroidImportance: { HIGH: 4 },
    SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
    setNotificationHandler: noop,
    setNotificationChannelAsync: async () => null,
    getPermissionsAsync: denied,
    requestPermissionsAsync: denied,
    getAllScheduledNotificationsAsync: async () => [],
    scheduleNotificationAsync: unavailable,
    cancelScheduledNotificationAsync: async () => {},
  },
  'expo-local-authentication': {
    authenticateAsync: async () => ({ success: false, error: 'not_available' }),
    hasHardwareAsync: no,
    isEnrolledAsync: no,
  },
  'expo-camera': {
    CameraView: () => null,
    useCameraPermissions: () => [{ granted: false, canAskAgain: false }, denied],
  },
  'expo/fetch': { fetch: window.fetch.bind(window) },
  'expo-asset': {
    Asset: {
      fromModule: (uri) => {
        if (!uri) throw new Error('Asset unavailable in the browser.');
        return {
          uri,
          localUri: uri,
          async downloadAsync() {
            return this;
          },
        };
      },
    },
  },
  'expo-location': {
    Accuracy: { Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
    getForegroundPermissionsAsync: mayLocate,
    getBackgroundPermissionsAsync: denied,
    requestForegroundPermissionsAsync: mayLocate,
    requestBackgroundPermissionsAsync: denied,
    hasStartedLocationUpdatesAsync: no,
    hasServicesEnabledAsync: async () => !!simulatedPlace(),
    getLastKnownPositionAsync: locate,
    getCurrentPositionAsync: async () => (await locate()) ?? unavailable(),
    async watchPositionAsync(options, found) {
      if (!simulatedPlace()) unavailable();
      const id = navigator.geolocation.watchPosition(found, noop);
      return { remove: () => navigator.geolocation.clearWatch(id) };
    },
    // A browser has no compass to ask.
    watchHeadingAsync: async () => ({ remove: noop }),
  },
  'expo-haptics': haptics,
  'expo-task-manager': { defineTask: noop, isTaskRegisteredAsync: no },
  'expo-constants': { expoConfig: { version: 'AppPath' }, executionEnvironment: 'browser' },
  'expo-splash-screen': { hide: noop, hideAsync: async () => {}, preventAutoHideAsync: async () => {} },
  'expo-updates': {
    useUpdates: () => ({ currentlyRunning: { isEmbeddedLaunch: true } }),
    isEnabled: false,
    checkForUpdateAsync: async () => ({ isAvailable: false }),
  },
  // Only older releases of Field ask for bundled hills. Today's reads them from PGMaps.
  'pgmaps-ski-assets': {},
};
