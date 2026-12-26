import { Fragment, type ReactNode } from "react";

import type { MessagePart } from "@/paraglide/runtime";

interface RichMessageProps {
  /** Parts of a message with markup, from its `.parts()`. */
  parts: MessagePart[];
  /** Renders the text inside each `{#name}…{/name}`. Tags do not nest. */
  tags: Record<string, (children: string) => ReactNode>;
}

/** Keeps a sentence with a link or emphasis in one message, so each language orders it freely. */
export function RichMessage({ parts, tags }: RichMessageProps) {
  const nodes: ReactNode[] = [];
  let tag: string | null = null;
  let content = "";

  for (const part of parts) {
    if (part.type === "text") {
      if (tag === null) nodes.push(part.value);
      else content += part.value;
    } else if (part.type === "markup-start") {
      tag = part.name;
      content = "";
    } else if (part.type === "markup-end") {
      nodes.push(<Fragment key={part.name}>{tags[part.name]?.(content) ?? content}</Fragment>);
      tag = null;
    }
  }

  return nodes;
}
