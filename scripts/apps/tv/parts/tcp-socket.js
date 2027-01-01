// A browser cannot be a server, so nobody can call this one.
const server = { listen: () => server, on: () => server, close: () => server, address: () => null };
export const createServer = () => server;
export default { createServer };
