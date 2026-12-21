// Per-frame, in-memory services. This comparison must never write to a device or a real account.
const dbs = new Map(),
  files = new Map();
let ready;
const SQL = () =>
  (ready ??= window.initSqlJs({ locateFile: () => new URL('../mobile/sql-wasm.wasm', location.href).href }));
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
async function openDatabaseAsync(name) {
  const sql = await SQL();
  if (!dbs.has(name)) dbs.set(name, connection(new sql.Database()));
  return dbs.get(name);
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
    return files.get(this.uri)?.length || 0;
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
  async bytes() {
    if (!this.exists) {
      if (!this.uri.startsWith('./assets/')) throw Error('File unavailable');
      return new Uint8Array(await (await fetch(new URL(this.uri, window.mobileBase))).arrayBuffer());
    }
    let b = files.get(this.uri);
    return typeof b === 'string' ? new TextEncoder().encode(b) : b;
  }
  async text() {
    return new TextDecoder().decode(await this.bytes());
  }
}
class Directory extends File {
  list() {
    return [];
  }
}
const none = async () => ({ canceled: true }),
  unavailable = () => {
    throw Error('Unavailable in AppPath. Use the native app.');
  },
  noop = () => {},
  denied = async () => ({ granted: false, status: 'denied', canAskAgain: false }),
  no = async () => false;
const store = new SQLiteStorage();
export const services = {
  'expo-sqlite': {
    openDatabaseAsync,
    openDatabaseSync: unavailable,
    deserializeDatabaseAsync: async (bytes) => connection(new (await SQL()).Database(bytes)),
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
  'expo-asset': { Asset: { fromModule: (uri) => ({ uri, localUri: uri }) } },
  'expo-location': {
    Accuracy: { Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
    getForegroundPermissionsAsync: denied,
    getBackgroundPermissionsAsync: denied,
    requestForegroundPermissionsAsync: denied,
    requestBackgroundPermissionsAsync: denied,
    hasStartedLocationUpdatesAsync: no,
    hasServicesEnabledAsync: no,
    getLastKnownPositionAsync: async () => null,
  },
  'expo-haptics': {
    impactAsync: noop,
    selectionAsync: noop,
    notificationAsync: noop,
    ImpactFeedbackStyle: {},
    NotificationFeedbackType: {},
  },
  'expo-task-manager': { defineTask: noop, isTaskRegisteredAsync: no },
  'expo-status-bar': { StatusBar: () => null },
  'expo-constants': { expoConfig: { version: 'AppPath' }, executionEnvironment: 'browser' },
  'expo-splash-screen': { hide: noop, hideAsync: noop, preventAutoHideAsync: noop },
  'expo-updates': {
    useUpdates: () => ({ currentlyRunning: { isEmbeddedLaunch: true } }),
    isEnabled: false,
    checkForUpdateAsync: async () => ({ isAvailable: false }),
  },
  'pgmaps-ski-assets': {},
  '@expo/dom-webview': { DomWebView: () => null },
};
