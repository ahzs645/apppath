// A run as the text of a GitHub issue. Nothing here sends it.
//
// Copyright 2026 Francesco Giannicola. Licensed under the Apache License,
// Version 2.0. You may obtain a copy at http://www.apache.org/licenses/LICENSE-2.0
// Unless required by applicable law or agreed to in writing, it is distributed
// on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND.
// This file was changed for AppPath: it follows apps/viewer/src/issueExport.ts
// of Atlas Loop (github.com/metaforismo/atlas-loop), without types, with
// AppPath's facts and only for GitHub.
import { isWrong, sayFacts, sayRequest } from './words.js';

// GitHub refuses longer addresses. Half an issue is worse than none, so a
// longer one can only be copied.
export const longestLink = 6000;
const unknown = 'Not recorded';
const cell = (value) =>
  String(value || unknown)
    .replaceAll('|', '\\|')
    .replace(/\s+/g, ' ');
// Text of the app cannot end the block or call on anyone.
const block = (lines) => ['```text', ...lines.map((text) => text.replaceAll('```', "'''")), '```'];

export function issueOf(run, { file = true } = {}) {
  const at = run.steps.findIndex(({ ok }) => !ok);
  const failed = run.steps[at];
  const facts = [
    ['App', run.app],
    ['View', `${run.title} (${run.view})`],
    ['Phone', run.phone || 'Usual settings'],
    ['Result', sayFacts(run)],
    ['App code', run.source?.commit && `${run.source.repo} at ${run.source.commit}`],
    ['AppPath', run.site?.commit && run.site.commit + (run.site.changed ? ', with later edits' : '')],
    ['When', run.startedAt],
  ];
  const upTo = failed ? run.steps.slice(0, at + 1) : run.steps;
  const wrong = failed
    ? [
        ...failed.messages.filter(({ kind }) => kind === 'error').map(({ text }) => text),
        ...failed.requests.filter(isWrong).map(sayRequest),
      ]
    : [];
  const body = [
    '## What went wrong',
    failed
      ? `Step ${at + 1} did not work: ${cell(failed.say)}`
      : 'Every step worked. Say here what is wrong.',
    ...(failed ? block([failed.problem || unknown]) : []),
    '',
    '## Steps',
    ...block(upTo.map(({ how, say }, i) => `${i + 1}. ${how || say}`)),
    ...(run.address
      ? ['', 'To see it, add this to the address of an AppPath site and press Play:', ...block([run.address])]
      : []),
    ...(wrong.length ? ['', '## Errors in that step', ...block(wrong.slice(0, 12))] : []),
    '',
    '## Where',
    '| | |',
    '| --- | --- |',
    ...facts.map(([name, value]) => `| ${name} | ${cell(value)} |`),
    ...(file
      ? [
          '',
          `The whole record, with pictures, is on the computer that made it. Attach run-${run.id}.html to share it.`,
        ]
      : []),
  ].join('\n');
  const title = failed
    ? `${run.app}: ${failed.say} does not work, from ${run.title}`
    : `${run.app}: ${run.title}`;
  return { title: title.replace(/\s+/g, ' ').slice(0, 200), body };
}

// owner/name, or the address of a repository. Anything else is no place to go.
export function repositoryOf(text = '') {
  const [, owner, name] =
    text.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i) ||
    [];
  return owner && !/^\.+$/.test(name) ? `${owner}/${name}` : undefined;
}
export function issueLink({ title, body }, repository) {
  const name = repositoryOf(repository);
  if (!name) return undefined;
  const link = `https://github.com/${name}/issues/new?` + new URLSearchParams({ title, body });
  return link.length <= longestLink ? link : undefined;
}
