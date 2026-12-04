// Final answer text from a DATA_AGENT_RUN response: only the text blocks after the last
// tool result (drops "Now I'll query…" narration) with stray <thinking> tags removed, and
// leading self-talk paragraphs ("I have all the data needed…", "I can see…") stripped.
const META = /^\s*(Now |Great[,!.]? |Perfect[,!.]? )?(I'll|I will|Let me|I have|I now have|I've got|I can see|I can now|I need|I found)\b/i;

export function agentAnswerText(content: any[] | undefined): string {
  const list = Array.isArray(content) ? content : [];
  let last = -1;
  list.forEach((c, i) => { if (c?.type === "tool_result" || c?.type === "tool_use") last = i; });
  const pick = list.slice(last + 1).filter(c => c?.type === "text");
  const text = (pick.length ? pick : list.filter(c => c?.type === "text")).map(c => String(c.text || "")).join("\n");
  const paras = text.replace(/<\/?thinking>/g, "").trim().split(/\n\s*\n/);
  while (paras.length > 1 && META.test(paras[0])) paras.shift();   // never strip the only paragraph
  return paras.join("\n\n").replace(/^\s*(Now )?(I'll|I will|Let me) [^\n]*\n/i, "").trim();
}
