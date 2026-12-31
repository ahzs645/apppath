// What someone pasted, as a repository, a version and a folder. Everything that
// goes into an address of GitHub comes through here.
const owner = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
const project = /^(?!\.{1,2}$)[\w.-]{1,100}$/;
export const isCommit = (text) => /^[0-9a-f]{40}$/.test(text);
export const escaped = (path) => path.split('/').map(encodeURIComponent).join('/');

const example = 'Paste a link such as https://github.com/owner/name, or write owner/name.';
const wrong = (text) => Object.assign(Error(text + ' ' + example), { kind: 'link' });

// Git's own rules for the names of branches, and no letter that means something
// to GitHub: "someone:branch" would be another person's copy.
const isRef = (name) =>
  name.length <= 200 && !/[\s:?*[\\^~\x00-\x1f\x7f]|\.\.|@\{|\/\/|^[/.-]|[/.]$|\.lock$/.test(name);
const isPath = (path) =>
  path.length <= 400 &&
  !/[\\\x00-\x1f\x7f]/.test(path) &&
  path.split('/').every((part) => part && part !== '.' && part !== '..');

/**
 * { repo, ref, path }, or { repo, rest } when a branch with a slash in it and a
 * folder cannot be told apart without asking GitHub. `ref` is empty for the
 * newest commit.
 */
export function readLink(text) {
  let link = String(text ?? '').trim();
  if (!link) throw wrong('There is no link.');
  if (link.length > 1000) throw wrong('This link is too long.');
  link = link.replace(/^git@github\.com:/i, 'https://github.com/').replace(/^git\+/, '');
  let parts, query;
  if (/^(?:https?:)?\/\/|^(?:www\.|raw\.)?github(?:usercontent)?\.com\//i.test(link)) {
    let url;
    try {
      url = new URL(link.replace(/^(?:https?:)?\/*/i, 'https://'));
      parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    } catch {
      throw wrong('This is not a link.');
    }
    const host = url.host.toLowerCase();
    if (host === 'raw.githubusercontent.com') {
      if (parts[2] === 'refs') parts.splice(2, 2);
      parts.splice(2, 0, 'blob');
    } else if (!['github.com', 'www.github.com'].includes(host))
      throw wrong(`${host || 'This address'} is not GitHub.`);
    query = url.searchParams;
  } else {
    // owner/name, owner/name@version or owner/name@version/folder
    const [, base, version] = link.match(/^([^@\s]+)(?:@(\S*))?$/) || [];
    if (!base) throw wrong('This is not the name of a repository.');
    parts = base.split('/').filter(Boolean);
    if (parts.length === 2 && version) {
      const commit = version.match(/^([0-9a-f]{40})(?:\/(.+?))?\/?$/i);
      parts.push('tree', ...(commit ? [commit[1], ...(commit[2]?.split('/') || [])] : version.split('/')));
    } else if (version || parts.length !== 2) throw wrong('This is not the name of a repository.');
  }
  const [who, name = '', kind, ...more] = parts;
  const title = name.replace(/\.git$/i, '');
  if (!who || !name) throw wrong('The link leads to a person or a page, not to a repository.');
  if (!owner.test(who) || !project.test(title)) throw wrong('This is not the name of a repository.');
  const found = { repo: who + '/' + title, ref: '', path: '' };
  const folder = query?.get('path')?.replace(/^\/+|\/+$/g, '');
  if (folder) found.path = folder;
  if (kind === 'commit' || kind === 'commits') found.ref = more.join('/');
  else if (kind === 'releases' && more[0] === 'tag') found.ref = more.slice(1).join('/');
  else if (['tree', 'blob', 'raw', 'blame', 'edit'].includes(kind) && more.length) {
    if (more[0] === 'refs' && more.length > 2) more.splice(0, 2);
    if (more.length === 1) found.ref = more[0];
    else if (isCommit(more[0].toLowerCase()) || more[0] === 'HEAD') {
      found.ref = more[0];
      found.path = more.slice(1).join('/');
    } else {
      found.rest = more.join('/');
      delete found.ref;
      delete found.path;
    }
  }
  if (isCommit(found.ref?.toLowerCase() || '')) found.ref = found.ref.toLowerCase();
  if ((found.ref && !isRef(found.ref)) || (found.rest && !isPath(found.rest)))
    throw wrong('This is not a version of a repository.');
  if (found.path && !isPath(found.path)) throw wrong('This is not a folder of a repository.');
  return found;
}

/** The two ways to read "tree/a/b/c" from the branches that start with "a". */
export function splitRest(rest, refs) {
  const name = refs
    .filter((ref) => rest === ref || rest.startsWith(ref + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return name && { ref: name, path: rest.slice(name.length + 1) };
}

/** The address of this page for a repository: always one commit. */
export function writeLink(query, { repo, sha, path, screen }) {
  query.set('repo', repo + '@' + sha);
  for (const [key, value] of Object.entries({ path, screen })) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  return query;
}
