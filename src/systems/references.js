import refs from "../data/references.json" with { type: "json" };
import { flag, send } from "./friends.js";
import { equity } from "./garage.js";

function discover(s, id) {
  if (!Object.hasOwn(refs, id)) return;
  flag(s, "seen:" + id);
  if (s.flags.filter((f) => f.startsWith("seen:")).length >= 12)
    flag(s, "ref:divine");
}

// Count a private reference only after its answer has actually arrived.
export function delivered(s, node) {
  const [id, part] = node.split(".");
  if (part !== "follow") return;
  discover(s, id);
  const key = { a8: "power", t4: "cook", third: "third" }[id];
  if (key) flag(s, "ref:" + key);
}
export function referenceEvents(s, type, id, value) {
  if (s.intro || s.ending || s.finished) return;
  const ref = refs[id];
  if (type === "open" && ref?.level === 1) discover(s, id);
  if (type === "share" && ref?.private && !s.flags.includes("personal:" + id)) {
    flag(s, "personal:" + id);
    send(s, "katya", ref.private, id);
  }
  if (type === "read" && id === "holdem") {
    for (const m of s.chats.holdem.history) {
      if (!m.chain?.startsWith("ref-")) continue;
      const key = m.chain.slice(4);
      if (refs[key]?.level !== 3 || key === "g35") discover(s, key);
      if (key === "g35") flag(s, "ref:king");
    }
  }
  if (
    type === "inspect" &&
    id === "gazelle" &&
    value.key === "scan" &&
    s.checks[id].scan
  )
    flag(s, "ref:sockets");
  if (type === "buy" && id === "shest") flag(s, "ref:surprise");
  if (
    (type === "buy" && id === "granta") ||
    (type === "sell" && s.chats[id].npc === 529)
  )
    flag(s, "ref:solo");
  if (["tick", "read", "share", "contact", "open", "toggle"].includes(type))
    return;
  if (
    s.garage.some(
      (k) => s.owned[k]?.repairs.length && !s.owned[k].issues.length,
    )
  )
    flag(s, "ref:factory");
  if (equity(s) >= 1000000) flag(s, "ref:dynasty");
}
