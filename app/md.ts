// できあがった書類（Markdown）を、記号を出さずに読みやすい形へ直す。
// 先に全部の < > & を無害にしてから、決まった形だけをタグに置きかえる。

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inline(raw: string): string {
  return esc(raw)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1$2")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
    .replace(/【要確認[:：]?\s*([^】]*)】/g, (_m, t: string) => `<mark class="todo">要確認${t ? "　" + t : ""}</mark>`)
    .replace(/【仮】/g, '<mark class="kari">仮</mark>');
}

export function mdToHtml(text: string): string {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: "ul" | "ol"; items: string[] } | null = null;
  let table: string[][] | null = null;
  let code: string[] | null = null;

  const flushPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join("")}</${list.tag}>`);
    list = null;
  };
  const flushTable = () => {
    if (table && table.length) {
      const [head, ...rows] = table;
      out.push(
        `<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td${[...c].length <= 12 ? ' class="nw"' : ""}>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`
      );
    }
    table = null;
  };
  const flushAll = () => {
    flushPara();
    flushList();
    flushTable();
  };

  for (const line of lines) {
    if (code) {
      if (/^\s*```/.test(line)) {
        out.push(`<pre>${esc(code.join("\n"))}</pre>`);
        code = null;
      } else code.push(line);
      continue;
    }
    if (/^\s*```/.test(line)) {
      flushAll();
      code = [];
      continue;
    }
    const t = line.trim();
    if (!t) {
      flushAll();
      continue;
    }
    if (/^\|.*\|$/.test(t)) {
      flushPara();
      flushList();
      if (/^\|[\s:|-]+\|$/.test(t)) continue; // 表の区切りの行
      const cells = t.slice(1, -1).split("|").map((c) => c.trim());
      (table ??= []).push(cells);
      continue;
    }
    flushTable();
    const h = t.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushAll();
      const lv = Math.min(4, h[1].length);
      out.push(`<h${lv}>${inline(h[2])}</h${lv}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      flushAll();
      out.push("<hr>");
      continue;
    }
    const li = t.match(/^(?:[-*・+]|(\d+)[.)])\s+(.*)$/);
    if (li) {
      flushPara();
      const tag = li[1] ? "ol" : "ul";
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      const box = li[2].match(/^\[( |x|X)\]\s*(.*)$/);
      list.items.push(box ? `<span class="box${box[1] === " " ? "" : " on"}"></span>${inline(box[2])}` : inline(li[2]));
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      // 箇条書きの続きの行
      list.items[list.items.length - 1] += "<br>" + inline(t);
      continue;
    }
    flushList();
    const q = t.match(/^>\s?(.*)$/);
    if (q) {
      flushPara();
      out.push(`<blockquote>${inline(q[1])}</blockquote>`);
      continue;
    }
    para.push(t);
  }
  if (code) out.push(`<pre>${esc(code.join("\n"))}</pre>`);
  flushAll();
  return out.join("\n");
}
