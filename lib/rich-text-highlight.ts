import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import css from "highlight.js/lib/languages/css";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import matlab from "highlight.js/lib/languages/matlab";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import type { CodeLanguage, SyntaxToken, SyntaxTokenKind } from "./rich-text-parser.ts";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("css", css);
hljs.registerLanguage("java", java);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("matlab", matlab);
hljs.registerLanguage("plaintext", plaintext);
hljs.registerLanguage("python", python);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("xml", xml);

const HLJS_LANGUAGES: Readonly<Record<CodeLanguage, string>> = {
  matlab: "matlab",
  python: "python",
  cpp: "cpp",
  c: "c",
  java: "java",
  sql: "sql",
  html: "xml",
  javascript: "javascript",
  typescript: "typescript",
  css: "css",
  json: "json",
  bash: "bash",
  plain: "plaintext",
};

type HljsTreeChild =
  | string
  | {
      scope?: string;
      children?: HljsTreeChild[];
    };

function isObjectRecord(item: unknown): item is Record<string, unknown> {
  return typeof item === "object" && item !== null;
}

function extractHljsChildren(node: unknown): HljsTreeChild[] {
  if (!isObjectRecord(node) || !Array.isArray(node.children)) return [];
  const result: HljsTreeChild[] = [];

  for (const child of node.children) {
    if (typeof child === "string") {
      result.push(child);
    } else if (isObjectRecord(child)) {
      const scope = typeof child.scope === "string" ? child.scope : undefined;
      const children = Array.isArray(child.children) ? extractHljsChildren(child) : undefined;
      result.push({ scope, children });
    }
  }
  return result;
}

function mapHljsScope(scope: string | undefined): SyntaxTokenKind | null {
  if (!scope) return null;
  const s = scope.toLowerCase();

  if (s.includes("keyword")) return "keyword";

  if (s.includes("comment") || s.includes("doctag")) return "comment";

  if (s.includes("string")) return "string";

  if (s.includes("number")) return "number";

  if (s.includes("type") || s.includes("class")) return "type";

  if (s.includes("function") || s.includes("title")) return "function";

  if (s.includes("operator") || s.includes("punctuation")) return "operator";

  if (s.includes("tag") || s.includes("name")) return "tag";

  if (s.includes("attr") || s.includes("property") || s.includes("variable")) return "attr";
  return "plain";
}

function flattenHljsTokens(
  nodes: readonly HljsTreeChild[],
  inheritedKind: SyntaxTokenKind = "plain"
): SyntaxToken[] {
  const result: SyntaxToken[] = [];

  for (const node of nodes) {
    if (typeof node === "string") {
      result.push({ kind: inheritedKind, value: node });
    } else {
      const mapped = mapHljsScope(node.scope);
      const kind = mapped !== null && mapped !== "plain" ? mapped : inheritedKind;

      if (node.children && node.children.length > 0) {
        result.push(...flattenHljsTokens(node.children, kind));
      }
    }
  }
  return result;
}

function mergeTokens(tokens: readonly SyntaxToken[]): SyntaxToken[] {
  const merged: SyntaxToken[] = [];

  for (const token of tokens) {
    const previous = merged.at(-1);

    if (previous && previous.kind === token.kind) {
      previous.value += token.value;
    } else {
      merged.push({ kind: token.kind, value: token.value });
    }
  }
  return merged;
}

// Implements: REQ-RICH-03
export function highlightCode(value: string, language: CodeLanguage): SyntaxToken[] {
  if (!value || language === "plain") {
    return [{ kind: "plain", value }];
  }
  const hljsLang = HLJS_LANGUAGES[language] ?? language;

  try {
    const result = hljs.highlight(value, { language: hljsLang, ignoreIllegals: true });
    const rootNode =
      isObjectRecord(result._emitter) && "rootNode" in result._emitter
        ? result._emitter.rootNode
        : undefined;
    const tree = extractHljsChildren(rootNode);

    if (tree.length === 0 && value.length > 0) {
      return [{ kind: "plain", value }];
    }
    const flat = flattenHljsTokens(tree, "plain");
    return flat.length > 0 ? mergeTokens(flat) : [{ kind: "plain", value }];
  } catch {
    return [{ kind: "plain", value }];
  }
}
