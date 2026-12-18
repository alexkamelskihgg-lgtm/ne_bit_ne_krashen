// Local, schematic side views. Never substitute a different model's photo.
const paint = {
  Серый: "#879399",
  Синий: "#426692",
  Чёрный: "#30343a",
  Зелёный: "#486958",
  Белый: "#f6f5f0",
  Красный: "#ad3d36",
  Фиолетовый: "#704878",
  Жёлтый: "#eeba28",
  "Чёрно-белый": "#f5f5ee",
};
export function illustration(c) {
  const tall = c.body === "Внедорожник" || c.model === "N-Box";
  const wagon = tall || ["Хэтчбек", "Универсал"].includes(c.body);
  const coupe = ["Купе", "Родстер"].includes(c.body);
  const top = tall ? 67 : coupe ? 103 : 85;
  const rear = wagon ? 51 : coupe ? 115 : 88;
  const start = c.kei ? 175 : coupe ? 206 : 192;
  const tire = tall ? 27 : 23;
  const color = paint[c.color];
  const wheel = (x) =>
    `<circle cx="${x}" cy="169" r="${tire}" fill="#24292c"/><circle cx="${x}" cy="169" r="13" fill="#cad0d1" stroke="#424c52" stroke-width="4"/><circle cx="${x}" cy="169" r="5" fill="#646e73"/>`;
  return `<div class="photo sketch"><svg viewBox="0 0 360 224" role="img" aria-label="Иллюстрация · ${c.brand} ${c.model}">
 <rect width="360" height="224" fill="#e1e6e9"/><path d="M0 50h360v100H0" fill="#ced4d8"/>
 <path d="M0 52h360M72 52v96m72 0V52m72 0v96m72 0V52" stroke="#bbc5cb" fill="none"/>
 <rect y="148" width="360" height="76" fill="#abb5ba"/><path d="M0 150h360M0 203h360" stroke="#e5e9ec" stroke-width="3"/>
 <ellipse cx="176" cy="183" rx="151" ry="9" fill="#697277"/>
 <g transform="translate(${c.kei ? 39 : 0} 0) scale(${c.kei ? 0.78 : 1} 1)">
 <path d="M25 168L27 129L${wagon ? 37 : 56} 124 L${rear} ${top}H${start}L252 124L316 132Q336 136 331 169Z" fill="${color}" stroke="#485159" stroke-width="2"/>
 <path d="M${wagon ? 45 : 68} 123L${rear + 5} ${top + 6}H${start - 2}L240 123Z" fill="#344754"/>
 <path d="M151 ${top}V124" stroke="${color}" stroke-width="7"/>
 <path d="M30 133H312" stroke="#fff" opacity=".5"/><path d="M26 160H330" stroke="#1b242c" stroke-width="6" opacity=".7"/>
 <path d="M157 128v28m78-29v29" stroke="#475057"/><path d="M164 134h13" stroke="#bbb" stroke-width="3"/>
 <path d="M28 140h16" stroke="#bc3631" stroke-width="9"/><path d="M303 140h21" stroke="#fff7d9" stroke-width="8"/>
 ${wheel(83)}${wheel(270)}</g>
 <text x="14" y="24" font-size="12" fill="#53646e">Иллюстрация · ${c.generation}</text></svg></div>`;
}
