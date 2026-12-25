/**
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { orderBy } from "lodash-es";
import type { Plugin } from "vite";
import { withPlivixWords } from "../../packages/i18n/src/core/plivix-words";

type Node = { type: string; start: number; end: number; [key: string]: unknown };
type Edit = { start: number; end: number; text: string };

/** Our apps and packages, in source form or built, but no library. */
const OWN_CODE =
  /\/(?:apps\/web\/(?:app|components|store|hooks|helpers)|packages\/(?:constants|blocks|utils|ui)\/(?:src|dist))\/[^?]*\.(?:tsx?|jsx?|mjs)$/;
const HAS_WORDS = /work item|project|module|cycle|state|label|intake|medium|page/i;

/** The end of a count, such as `${count} modules` */
const COUNTED = /^ (?:projects|modules|cycles|states|labels|(?:sub-)?work items?)$/;

/** A sentence or a title such as "Work items", never a code word such as "module" or a list of CSS classes. */
const isReadByPeople = (text: string, isPartOfText: boolean) => {
  const trimmed = text.trim();
  if (!trimmed || /[-_:[\]{}<>=]\w|\w\/\w|^\W*https?:/.test(trimmed))
    return /^[A-Z][^<>{}_=]* [^<>{}_=]*$/.test(trimmed);
  return isPartOfText || /^[A-Z][a-z]/.test(trimmed) || trimmed.includes(" ");
};

const isNode = (value: unknown): value is Node =>
  !!value && typeof value === "object" && typeof (value as Node).type === "string";

/** Text that the code compares or looks up, so it has to stay as it is. */
const isUsedByCode = (node: Node, parent: Node, key: string) =>
  parent.type === "BinaryExpression" ||
  parent.type === "SwitchCase" ||
  parent.type.startsWith("Import") ||
  parent.type.startsWith("Export") ||
  (parent.type === "MemberExpression" && key === "property") ||
  (parent.type === "Property" && key === "key") ||
  (parent.type === "CallExpression" &&
    /^(?:includes|startsWith|endsWith|indexOf|split|replace|replaceAll|get|set|has|querySelector|t|cn|clsx|require)$/.test(
      calledName(parent.callee as Node)
    )) ||
  node.type === "JSXText";

const calledName = (callee: Node): string =>
  callee.type === "Identifier"
    ? String(callee.name)
    : callee.type === "MemberExpression" && isNode(callee.property)
      ? String(callee.property.name ?? "")
      : "";

const collectEdits = (node: Node, parent: Node | null, key: string, code: string, edits: Edit[]) => {
  if (parent && !isUsedByCode(node, parent, key)) {
    if (node.type === "Literal" && typeof node.value === "string" && isReadByPeople(node.value, key === "children")) {
      const text = withPlivixWords(node.value);
      if (text !== node.value) edits.push({ start: node.start, end: node.end, text: JSON.stringify(text) });
    }
    if (node.type === "TemplateElement") {
      const raw = code.slice(node.start, node.end);
      const text = COUNTED.test(raw) || (isReadByPeople(raw, false) && !/[<>]/.test(raw)) ? withPlivixWords(raw) : raw;
      if (text !== raw) edits.push({ start: node.start, end: node.end, text });
    }
  }
  for (const [childKey, value] of Object.entries(node)) {
    if (Array.isArray(value)) value.filter(isNode).forEach((child) => collectEdits(child, node, childKey, code, edits));
    else if (isNode(value)) collectEdits(value, node, childKey, code, edits);
  }
};

/**
 * Plane writes a part of its English straight into its components. This shows our words there (Task, Space, List)
 * when the app is built, so Plane's files stay as they are and its updates still merge.
 */
export const plivixWords = (): Plugin => ({
  name: "plivix-words",
  enforce: "post",
  transform(code, id) {
    if (!OWN_CODE.test(id) || !HAS_WORDS.test(code)) return null;
    const edits: Edit[] = [];
    collectEdits(this.parse(code) as unknown as Node, null, "", code, edits);
    if (edits.length === 0) return null;
    if (process.env.PLIVIX_WORDS_LOG)
      for (const edit of edits) this.info(`${code.slice(edit.start, edit.end)} => ${edit.text}`);
    // From the end of the file to its start, so the places of the edits that remain stay right
    return {
      code: orderBy(edits, "start", "desc").reduce(
        (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
        code
      ),
      map: null,
    };
  },
});
