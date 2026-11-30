import type { ReactNode } from "react";
import { Children, cloneElement, isValidElement } from "react";

// Inline `@` mentions in chat text. Agents address the user with `@user`
// (see system-prompt.ts); members are `@the-xxx` / `@xxx`. Rendered as a
// distinct pill so a mention reads as actionable, not plain prose.
//
// Matches parseMentions + mentionsUser rules: `@` must NOT follow a word
// char, dot, or hyphen (kills foo@bar.com, obj.@user.route), and must NOT
// be followed by `.<word>` / `-<word>` (kills @user.route).
const PATTERN = String.raw`(?<![\w.-])@((?:the-[a-z0-9-]+|user|[a-z][a-z0-9-]*))\b(?!\.\w|-\w)`;

function isUserToken(token: string): boolean {
  return token.toLowerCase() === "user";
}

export function MentionPill({ token, label }: { token: string; label: string }) {
  const user = isUserToken(token);
  return (
    <span
      data-mention={token.toLowerCase()}
      title={user ? "Mentioned you" : `Mentioned @${token}`}
      className={
        user
          ? "whitespace-nowrap rounded bg-amber-500/15 px-1 py-px font-semibold text-amber-700 ring-1 ring-amber-500/40 dark:text-amber-200"
          : "whitespace-nowrap rounded bg-indigo-500/15 px-1 py-px font-semibold text-indigo-700 ring-1 ring-indigo-500/40 dark:text-indigo-200"
      }
    >
      {label}
    </span>
  );
}

// shortcut: single mention token, single pill — keeps plain-text bubbles cheap
export function renderTextWithMentions(text: string): ReactNode[] {
  const re = new RegExp(PATTERN, "gi");
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<MentionPill key={out.length} token={m[1]} label={m[0]} />);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function hasMention(text: string): boolean {
  return new RegExp(PATTERN, "i").test(text);
}

const SKIP_TYPES = new Set(["code", "pre", "a"]);

// Walk one level deep so `@user` inside <strong>/<em> still pills, while
// fenced/inline code and links are left untouched.
export function renderChildrenWithMentions(children: ReactNode): ReactNode {
  return Children.map(children, (child, ix) => {
    if (typeof child === "string") {
      if (!hasMention(child)) return child;
      return <>{renderTextWithMentions(child)}</>;
    }
    if (isValidElement(child)) {
      const type = typeof child.type === "string" ? child.type : "";
      if (SKIP_TYPES.has(type)) return child;
      const nested = (child.props as { children?: ReactNode })?.children;
      if (typeof nested === "string" && hasMention(nested)) {
        return cloneElement(
          child,
          { key: (child as { key?: string }).key ?? ix } as object,
          renderTextWithMentions(nested),
        );
      }
    }
    return child;
  });
}
