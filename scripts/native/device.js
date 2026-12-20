// Host services unavailable in the offline demo. Never claim a successful native operation.
export const requireOptionalNativeModule = () => null;
export const authenticateAsync = async () => ({ success: false, error: 'not_available' });
export const getDocumentAsync = async () => ({ canceled: true });
export const randomUUID = () => globalThis.crypto.randomUUID();
export const SaveFormat = { JPEG: 'jpeg' };
export const manipulateAsync = async () => {
  throw Error('Image editing requires the native app.');
};
export class SQLiteStorage {
  items = new Map();
  async getItemAsync(key) {
    return this.items.get(key) ?? null;
  }
  async setItemAsync(key, value) {
    this.items.set(key, value);
  }
  async removeItemAsync(key) {
    this.items.delete(key);
  }
}
export const Paths = { document: 'preview://' };
export class File {
  constructor() {
    throw Error('Use a device to access files.');
  }
}
export class Directory extends File {}
