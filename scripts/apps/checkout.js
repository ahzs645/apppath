// Where the source of an app is. APPPATH_TCGER and APPPATH_PGMAPS name a folder
// of any name. MOBILE_SOURCES holds one folder for each app.
import { join, resolve } from 'node:path';

export const checkout = (app) =>
  resolve(
    process.env['APPPATH_' + app.toUpperCase()] || join(process.env.MOBILE_SOURCES || '.sources/mobile', app),
  );
