# Workspaces of TCGer and PGMaps

What was made with AppPath for its own two apps, one folder for each.

| Folder           | Holds                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| [tcger](tcger)   | Workflows for a card search and for binders on iOS and Android, and links |
| [pgmaps](pgmaps) | Links between Explore and Maps                                            |

Workflows and links in here are on the site for everyone. Notes stay in the repository, which is public too. Versions of screens and runs are never committed: they hold an app's source, or its pictures and requests.

## Add your work

Press **Export** in [Settings](../VIEWS.md#export-and-import), then add the file:

```sh
apppath import ~/Downloads/TCGer.apppath.zip --into workspaces/tcger
```

It only adds. Read what is new before you commit it, then run `npm run assemble:lab` and `npm run pictures -- --match '^flow-'`.

## Work in one

```sh
apppath open ../TCGer --workspace workspaces/tcger
```

What you make is then saved here. The other files are the ones of [any workspace](../scripts/apps/LOCAL.md#the-workspace).

## Kept somewhere else

- **Maps of screens:** [atlas/data](../scripts/apps/atlas/data), made by the [crawler](../scripts/apps/ATLAS.md)
- **Where the crawler goes:** [atlas/apps](../scripts/apps/atlas/apps)
- **Pictures and history:** the published site, because they are large
