// node --test scripts/apps/test-sqlite.js
import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';

test('synchronous PGMaps journal and async imports use the same in-memory database only inside a frame',async t=>{
  for(const key of ['window','SKI_ASSETS']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]});
  }
  globalThis.SKI_ASSETS={};
  let loads=0;
  globalThis.window={fetch,initSqlJs:()=>{loads++;return initSqlJs()}};
  const {prepareSQLite,services}=await import('./services.js?test=first');
  const db=services['expo-sqlite'];
  assert.throws(()=>db.openDatabaseSync('test'),/finished loading/);
  const [,asyncJournal]=await Promise.all([prepareSQLite(),db.openDatabaseAsync('field-track.db')]);
  const journal=db.openDatabaseSync('field-track.db');
  assert.equal(loads,1);
  assert.equal(journal,asyncJournal);
  journal.execSync('PRAGMA secure_delete=ON; CREATE TABLE route (id TEXT, stopped INTEGER)');
  assert.equal(journal.getFirstSync('SELECT * FROM route'),null);
  await asyncJournal.runAsync('INSERT INTO route VALUES (?,?)','test',1);
  assert.deepEqual(journal.getFirstSync('SELECT * FROM route'),{id:'test',stopped:1});
  const query="SELECT name FROM sqlite_master WHERE name='route'";
  assert.equal(db.openDatabaseSync('separate').getFirstSync(query),null);
  const other=await import('./services.js?test=second');
  await other.prepareSQLite();
  assert.equal(other.services['expo-sqlite'].openDatabaseSync('field-track.db').getFirstSync(query),null);
  assert.equal(await services['expo-location'].hasStartedLocationUpdatesAsync(),false);
  assert.equal((await services['expo-location'].getBackgroundPermissionsAsync()).granted,false);
});
