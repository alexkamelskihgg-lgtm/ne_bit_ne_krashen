import data from "../data/people.json" with { type: "json" };
import types from "../data/buyers.json" with { type: "json" };
const pool = Object.entries({ f: data.f, m: data.m }).flatMap(
  ([gender, names]) => names.map((name) => ({ name, gender })),
);
export function phrase(person, text) {
  return text.replace(/\{([^|{}]*)\|([^{}]*)\}/g, (_, m, f) =>
    person.gender === "f" ? f : m,
  );
}
export function profile(n, base = {}, fixed) {
  const identity = fixed || pool[(n * 37) % pool.length];
  const style = n % 10;
  return {
    ...base,
    ...identity,
    style,
    voice: data.styles[style][0],
    age: ["18–24", "25–39", "40–55", "56+"][n % 4],
    temper: ["спокойный", "ироничный", "вспыльчивый"][n % 3],
    aggression: (n * 7) % 5,
    trust: (n * 11) % 7,
    honesty: (n * 13) % 9,
    skill: base.skill ?? 1 + (n % 3),
    patience: base.patience ?? 1 + (n % 4),
    budget: base.budget ?? 450000 + (n % 7) * 80000,
    bargain: base.bargain ?? n % 11,
    body: base.body ?? "Седан",
  };
}
export function candidate(s, index) {
  const used = new Set(
    Object.values(s.chats)
      .filter((c) => c.buyer && !c.closed)
      .map((c) => c.person?.name),
  );
  const serial = s.peopleSerial || 0;
  const base = types[index];
  let n = serial;
  let fixed = serial < 6 ? { name: base.name, gender: base.gender } : null;
  while (used.has((fixed || pool[(n * 37) % pool.length]).name)) {
    fixed = null;
    n++;
    if (n > serial + pool.length) return null;
  }
  const p = profile(n, base, fixed);
  p.serial = n;
  if (!fixed && serial < 6)
    p.line = data.styles[p.style][1] + " " + data.questions[p.skill - 1][0];
  if (serial >= 6) {
    p.skill = 1 + (Math.floor(n / 5) % 3);
    p.budget += ((n % 7) - 3) * 10000;
    p.bargain += n % 4;
    p.inspect = p.skill === 3 || p.trust < 3;
    p.line =
      data.styles[p.style][1] +
      " " +
      data.questions[p.skill - 1][Math.floor(n / 3) % 3];
  }
  return p;
}
export function talk(chat, intent) {
  const p = chat.person;
  const lines = {
    refuse: [
      "Без проверки не готов{|а}. Спасибо.",
      "Тогда поищу другую машину.",
      "Без осмотра пас.",
    ],
    inspect: [
      "Перед сделкой хочу проверить историю и машину. Можно?",
      "Можно заехать на подъёмник?",
      "Посмотрим кузов и документы?",
    ],
    bye: ["Понял{|а}, удачи с продажей.", "Ладно. Хорошего дня!", "Ну, бывай."],
    expire: [
      "Не дождал{ся|ась} ответа. Смотрю другие варианты.",
      "Уже наш{ёл|ла} другую машину.",
      "Снимаю предложение.",
    ],
    agree: [
      "Договорились! Готов{|а} оформить сделку.",
      data.styles[p.style][3],
      "Решил{|а} брать. Когда оформляем?",
    ],
    offer: [data.styles[p.style][2]],
  };
  const options = lines[intent];
  return phrase(p, options[p.style % options.length]);
}
export function tones(chat) {
  if (chat.blocked) return [];
  if (chat.offended)
    return [
      { id: "sorry", text: "Извини, перегнул. Давай по делу." },
      { id: "insult", text: "Ты вообще в своём уме?" },
      { id: "break", text: "Закончили разговор." },
    ];
  if (chat.provoked) return [];
  if (chat.buyer?.reserve) return [];
  if (chat.buyer?.stage === "offer")
    return [
      { id: "firm", text: "Цена в объявлении. Дешевле не отдам." },
      { id: "snap", text: "Да что за торг, блин?" },
    ];
  if (chat.buyer && chat.person.trust > 3)
    return [
      { id: "friendly", text: "Привет! Спрашивайте, всё расскажу." },
      { id: "joke", text: "Скидку на бензин до дома тоже посчитать?" },
    ];
  return [
    { id: "joke", text: "А скидку на бензин до дома тоже посчитать?" },
    { id: "snap", text: "Да сколько можно одно и то же спрашивать?" },
  ];
}
export function react(s, c, id) {
  if (
    !["friendly", "firm", "joke", "snap", "sorry", "insult", "break"].includes(
      id,
    )
  )
    return false;
  const p = c.person;
  c.provoked = true;
  let text;
  if (id === "friendly") {
    c.attitude++;
    text =
      p.voice === "сленг"
        ? "спс, тогда по делу"
        : "Спасибо, приятно иметь дело.";
  } else if (id === "firm") {
    const b = c.buyer,
      price = s.owned[b.id].ad.price;
    b.counter = true;
    if (price <= b.limit && p.bargain <= 5) {
      b.offer = price;
      text = "Хорошо, договорились по объявлению.";
    } else if (p.patience === 1 || p.aggression >= 3) {
      c.closed = true;
      s.failed++;
      text = "Тогда удачи. У меня ещё два варианта.";
    } else text = "Дороже не возьму. Моё предложение пока в силе.";
  } else if (id === "sorry") {
    c.offended = false;
    c.attitude++;
    text =
      p.trust > 2 ? "Да ладно, проехали." : "Хорошо. Только давайте без этого.";
  } else if (id === "insult" || id === "break") {
    c.blocked = id === "insult";
    if (c.blocked) s.reputation = Math.max(0, s.reputation - 1);
    c.closed = true;
    c.attitude -= 3;
    if (c.buyer) s.failed++;
    text = c.blocked ? "Всё, в блок." : "Ладно, на этом всё.";
  } else {
    c.attitude -= id === "snap" ? 2 : 1;
    if (id === "joke" && p.temper === "спокойный")
      text = "Ладно. Давайте по делу.";
    else if (id === "joke" && p.aggression < 3)
      text = "Только если квартира с гаражом 😄";
    else {
      c.offended = true;
      text =
        p.aggression >= 3
          ? "Ты чё, берега попутал?"
          : "Можно нормально разговаривать?";
      if (c.buyer && c.buyer.stage === "offer")
        c.buyer.offer = Math.max(1, Math.floor(c.buyer.offer * 0.97));
    }
  }
  if (
    !s.flags.includes("rage") &&
    (c.offended || (id === "joke" && p.temper !== "спокойный"))
  )
    s.flags.push("rage");
  c.history.push({ text, day: s.day, minute: s.minute, out: false });
  c.order = ++s.serial;
  c.unread++;
  return true;
}
