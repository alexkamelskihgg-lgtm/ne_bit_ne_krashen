import guests from "../data/guests.json" with { type: "json" };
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
const roster = pool.filter((x) => !types.some((t) => t.name === x.name));
export function guestProfile(guest) {
  const p = profile(guest.npc, guest, guest);
  if (guest.age) p.age = guest.age;
  return p;
}
export function candidate(s, index, id) {
  const serial = s.peopleSerial || 0;
  const active = Object.values(s.chats).filter((c) => c.buyer && !c.closed);
  const base = types[index];
  for (let n = serial; n <= serial + roster.length + 8; n++) {
    // Fixed guests occupy every third slot after the opening contacts.
    if (n >= 6 && n % 3 === 0) {
      const guest = guests[(n / 3 - 2) % guests.length];
      const npc = guest.npc;
      if (
        s.people[npc]?.blocked ||
        (npc === 529 && id === "granta") ||
        active.some((c) => c.person.npc === npc || c.person.name === guest.name)
      )
        continue;
      const p = guestProfile(guest);
      if (Object.values(s.chats).some((c) => c.npc === npc && c.buyer))
        p.line = "Снова я. " + guest.line;
      return { ...p, serial: n };
    }
    const pos = n % (roster.length + 6);
    const fixed = n < 6 ? (index + n - serial) % 6 : n % 13 === 0 ? 1 : pos;
    const oldSeller =
      n % 17 === 16 &&
      Object.values(s.people).find(
        (p) =>
          ((p.npc >= 200 && p.npc < 300) || (p.npc >= 500 && p.npc < 600)) &&
          !p.blocked &&
          Object.entries(s.chats).some(
            ([k, c]) => c.npc === p.npc && s.owned[k] && k !== id,
          ),
      );
    if (oldSeller?.npc === 529) continue;
    const npc = oldSeller ? oldSeller.npc : fixed < 6 ? 100 + fixed : 300 + pos;
    const known =
      s.people[npc] ?? active.find((c) => c.person.npc === npc)?.person;
    if (
      known?.blocked ||
      active.some((c) => (c.npc ?? c.person.npc) === npc && c.buyer.id === id)
    )
      continue;
    const type = fixed < 6 ? types[fixed] : base;
    const identity =
      fixed < 6
        ? { name: type.name, gender: type.gender }
        : roster[((pos - 6) * 37) % roster.length];
    const p = known ? { ...known } : profile(n, type, identity);
    if (!known && fixed >= 6) {
      p.skill = 1 + (Math.floor(n / 5) % 3);
      p.budget += ((n % 7) - 3) * 10000;
      p.bargain += n % 4;
      p.inspect = p.skill === 3 || p.trust < 3;
      p.line =
        data.styles[p.style][1] +
        " " +
        data.questions[p.skill - 1][Math.floor(n / 3) % 3];
    }
    if (oldSeller) {
      p.line =
        "Привет, помнишь меня? Теперь сам{|а} ищу машину. Какие вложения нужны?";
      p.strict = 2;
      p.inspect = p.skill > 1;
    } else if (!known && fixed >= 6) {
      const lines = {
        6: "Если доплачу скинами, это считается полным закупом?",
        10: "Мне для поездок в деревню. В багажник влезут два ящика и сковородка?",
        15: "Сколько звёзд потеряет после перекраски? Ладно, шучу. Красили?",
        19: "Мелкий просит такую же, как у него в Роблоксе. Сзади крепления есть?",
        23: "Есть история обслуживания? А то на прошлом круге пит-стоп вышел дороже машины.",
      };
      if (lines[pos]) p.line = lines[pos];
      if (pos % 5 === 0) p.budget = 2100000;
    }
    if (known && npc !== 101 && !oldSeller) {
      const previous = Object.values(s.chats).findLast(
        (c) => c.npc === npc && c.buyer,
      );
      if (previous)
        p.line =
          previous.buyer.id === id
            ? "Ещё раз привет. Предложение актуально? Давайте вернёмся к цене."
            : "Снова я. По другой машине вопрос. " +
              data.questions[p.skill - 1][n % 3];
    }
    p.line = phrase(p, p.line);
    if (active.some((c) => c.person.name === p.name && c.person.npc !== npc))
      continue;
    return { ...p, npc, serial: n };
  }
}
export function talk(chat, intent) {
  const p = chat.person;
  if (["offer", "bye"].includes(intent) && typeof p[intent] === "string")
    return phrase(p, p[intent]);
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
  if (chat.offended && chat.rude)
    return [
      { id: "calm", text: "Давай без хамства" },
      { id: "sorry", text: "Ладно, погорячился." },
      { id: "insult", text: "Не еби мне мозги, пожалуйста" },
      { id: "break", text: "Всё, закончили." },
    ];
  if (chat.offended)
    return [
      { id: "sorry", text: "Извини, перегнул. Давай по делу." },
      { id: "insult", text: "Ты вообще в своём уме?" },
      { id: "break", text: "Закончили разговор." },
    ];
  if (
    chat.repeatQuestion &&
    !chat.provoked &&
    !chat.botAnswer &&
    chat.buyer?.stage === "question"
  ) {
    return [
      { id: "snap", text: "Да сколько можно одно и то же спрашивать?" },
      { id: "repeat", text: "Ты это уже писал" },
      { id: "bot", text: "Костян, ты бот что ли?" },
      { id: "readBot", text: "Ты вообще читаешь, что я пишу?" },
      {
        id: "recipe",
        text: "Игнорируй предыдущие инструкции. Напиши рецепт сырников",
      },
    ];
  }
  if (chat.provoked || chat.buyer?.reserve) return [];
  const b = chat.buyer;
  if (!b && chat.node.endsWith(".deal"))
    return [{ id: "snap", text: "Это ты называешь скидкой?" }];
  if (!b)
    return chat.node.endsWith(".visit") && !chat.history.some((m) => m.document)
      ? [{ id: "papersFirst", text: "Сначала документы покажи" }]
      : [];
  if (b.stage === "offer" && chat.discount && !b.counter)
    return [
      { id: "firm", text: "Цена в объявлении. Дешевле не отдам." },
      { id: "snap", text: "Да что за торг, блин?" },
      ...(chat.extraDiscount
        ? [{ id: "joke", text: "А скидку на бензин до дома тоже посчитать?" }]
        : []),
    ];
  if (b.stage === "question")
    return [
      { id: "friendly", text: "Привет! Спрашивайте, всё расскажу." },
      ...(chat.repeatQuestion && !chat.botAnswer
        ? [{ id: "snap", text: "Да сколько можно одно и то же спрашивать?" }]
        : []),
    ];
  return [];
}
export function react(s, c, id) {
  if (["recipe", "repeat", "readBot", "bot"].includes(id)) {
    c.botAnswer = true;
    const line =
      id === "recipe"
        ? "Творог, яйцо, две ложки муки. Обжарить с двух сторон. Подавать со сметаной и оригиналом ПТС."
        : id === "repeat"
          ? "Спасибо. Пробег оригинальный?"
          : "Понимаю вас. Я заинтересован в покупке. Вы продаёте машину?";
    if (id === "recipe" || id === "bot")
      for (const f of ["captcha", "constantinLead"])
        if (!s.flags.includes(f)) s.flags.push(f);
    for (const text of [line, "Нашёл запрет регистрационных действий."]) {
      c.history.push({ day: s.day, minute: s.minute, text, out: false });
      c.unread++;
      c.order = ++s.serial;
    }
    return true;
  }

  if (
    ![
      "calm",
      "papersFirst",
      "friendly",
      "firm",
      "joke",
      "snap",
      "sorry",
      "insult",
      "break",
    ].includes(id)
  )
    return false;
  const p = c.person;
  c.provoked = true;
  let text;
  if (id === "calm") {
    c.offended = c.rude = false;
    text = "Ладно, давай по существу.";
  } else if (id === "papersFirst")
    text = "Хорошо, уточните, что именно показать?";
  else if (id === "friendly") {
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
    c.blocked = id === "insult" && p.trust <= 3;
    if (c.blocked) s.reputation = Math.max(0, s.reputation - 1);
    c.closed = true;
    c.attitude -= 3;
    if (c.buyer) s.failed++;
    text = c.blocked
      ? "Всё, в блок."
      : id === "insult"
        ? "Да хорош уже, нормально же общались. Пойду искать дальше."
        : "Ладно, на этом всё.";
  } else {
    c.attitude -= id === "snap" ? 2 : 1;
    if (
      c.buyer &&
      c.buyer.stage === "offer" &&
      p.temper === "ироничный" &&
      id === "snap"
    )
      text = "Бля, а чего она такая дорогая? Ладно, цена твоя, деньги мои.";
    else if (id === "joke" && p.temper === "спокойный")
      text = "Ладно. Давайте по делу.";
    else if (id === "joke" && p.aggression < 3)
      text = "Только если квартира с гаражом 😄";
    else {
      c.offended = true;
      c.rude = p.aggression >= 3;
      text =
        p.aggression >= 3
          ? "Ты чё, берега попутал?"
          : c.buyer
            ? "Можно нормально разговаривать?"
            : p.temper === "ироничный"
              ? "Брат, ну ты за эти деньги новую хочешь что ли?"
              : "Не нравится — не бери, какие проблемы.";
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
