/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/**
 * The words our team knows, in place of Plane's: Space, List, Sprint, Task, Subtask, Status, Tag, Request.
 *
 * This is the only place that knows both sets of words. It is used twice: on the English translation files when
 * they load (`instance.ts`), and on the English written straight into Plane's components when the web app is built
 * (`apps/web/plivix-words-plugin.ts`). Plane's own files stay untouched, so its updates still merge.
 */

/** A word that stands on its own: not a CSS class (`group/project`), a key (`project_id`), a path or a placeholder. */
const word = (pattern: string) => new RegExp(`(?<![\\w/.\\-@#{$[:=])${pattern}(?![\\w/\\-=\\]:(]|\\.\\w)`, "g");

const WORDS: [RegExp, string][] = [
  [word("[Ss]ub[- ][Ww]ork [Ii]tem"), "Subtask"],
  [word("[Ss]ub[- ][Ww]ork [Ii]tems"), "Subtasks"],
  [word("[Ww]ork [Ii]tem"), "Task"],
  [word("[Ww]ork [Ii]tems"), "Tasks"],
  [word("[Pp]roject"), "Space"],
  [word("[Pp]rojects"), "Spaces"],
  [word("PROJECTS"), "SPACES"],
  [word("[Mm]odule"), "List"],
  [word("[Mm]odules"), "Lists"],
  [word("[Cc]ycle"), "Sprint"],
  [word("[Cc]ycles"), "Sprints"],
  [word("[Ss]tate"), "Status"],
  [word("[Ss]tates"), "Statuses"],
  [word("[Ll]abel"), "Tag"],
  [word("[Ll]abels"), "Tags"],
  [word("[Ii]ntake"), "Requests"],
  [word("[Tt]arget [Dd]ate"), "Due date"],
  [word("[Tt]arget [Dd]ates"), "Due dates"],
];

const LOWER_CASE = /^[a-z]/;

/** Texts that change only when they are the whole text, such as the name of a page or a choice in a menu. */
const WHOLE_TEXTS: Record<string, string> = {
  Medium: "Normal",
  Page: "Doc",
  Pages: "Docs",
  Analytics: "Reports",
  "Display Properties": "Columns",
  "Your work": "My tasks",
  "Invalid date. Please enter valid date.": "Set a start and a due date to see the progress over time.",
};

/** Rewords text that people read. */
export const withPlivixWords = (text: string): string => {
  const wholeText = WHOLE_TEXTS[text];
  if (wholeText) return wholeText;
  return WORDS.reduce(
    (result, [pattern, replacement]) =>
      result.replace(pattern, (match) => (LOWER_CASE.test(match) ? replacement.toLowerCase() : replacement)),
    text
  )
    .replace(/\b([Aa])n (requests)\b/g, "$1 request")
    .replace(/\b([Rr])equests (task|status)/g, "$1equest $2")
    .replace(/\brequests requests\b/g, "requests");
};

/** Rewords a translation, which can hold placeholders and plural rules: only the text around them changes. */
export const withPlivixWordsInTranslation = (text: string): string =>
  text.includes("{")
    ? text
        .split(/((?<!\b(?:one|other|zero|=\d+) ?)\{\s*\w+\s*(?:,\s*\w+\s*(?:,|(?=\}))|(?=\})))/g)
        .map((part, index) => (index % 2 ? part : part.replace(/[^{}]+/g, withPlivixWords)))
        .join("")
    : withPlivixWords(text);
