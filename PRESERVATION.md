# Preservation

This fork exists for game preservation: keeping games playable after the publisher
has gone, the storefront has delisted them, or the servers have shut down.

It is for software you own or may lawfully work on. That is a legal question, not a
technical one, and it is yours to answer. This document describes what the fork does,
not what you are allowed to do with it.

## Good uses

- Porting an abandoned or delisted game to a maintained engine or language, so it
  still runs on current hardware.
- Recovering assets and data from an **unencrypted** build when the source was lost.
- Reimplementing a dead server protocol so a single-player or LAN mode still works.
- Migrating save files so existing saves keep loading in the port.
- Documenting formats, behaviour and numbers with evidence, and publishing the
  findings.

## Out of scope

- Encrypted packs, obfuscated metadata and protected content. They are reported and
  left closed. This fork has no key handling, no decryptors and no cryptanalysis.
- DRM, licence checks, anti-cheat, code signing and activation bypasses.
- Shipping a game's copyrighted assets, text, art or name as if they were yours. A
  port may load assets the user already owns; distributing them is a separate
  question.

## Provenance

Every preservation project should record, next to the port:

- the game, version, platform and storefront (or the fact that it is unavailable);
- a hash of each original file the port reads;
- which files were extracted, decoded or copied;
- the rights basis (owned copy, freeware release, permission, applicable
  preservation exception);
- what is still unknown.

`re_case` can hold that ledger; `PORT-PLAN.md` holds the work state.

## Rights

Copyright does not disappear when a game is abandoned. A port of the code is a new
work; the original assets, names and story remain the rights holder's. If the rights
holder is unknown, keep the project local, document the attempt to find them, and do
not distribute assets you cannot justify.
