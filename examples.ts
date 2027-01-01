export const month = "2026-07";
const pad = (x: number) => String(x).padStart(2, "0");
const last = [
  [31, "16:45", "XAUUSD", "Buy", 3342.5, 3348.2, 5.7, "Great entry"],
  [30, "14:20", "EURUSD", "Sell", 1.168, 1.164, 4.0, ""],
  [28, "11:15", "GBPUSD", "Buy", 1.352, 1.354, 3.2, "Nice move"],
  [26, "10:30", "XAUUSD", "Sell", 3352, 3344.1, 7.9, ""],
  [24, "09:50", "EURUSD", "Buy", 1.17, 1.1642, -5.8, "News"],
];
export function examples(owner: string) {
  const rows: any[] = [];
  function push(
    day: string,
    time: any,
    symbol: any,
    side: any,
    entry: any,
    exit: any,
    pnl: any,
    note: any,
  ) {
    const i = rows.length;
    rows.push({
      id: "sample-" + i,
      owner,
      day,
      time,
      symbol,
      side,
      entry,
      exit,
      pnl,
      note,
      lot: 0.1,
      layers: (i % 3) + 1,
      rr: [1.46, 1.9, 2.25][i % 3],
    });
  }
  for (const [d, t, s, b, a, x, n, r] of last)
    push(month + "-" + d, t, s, b, a, x, n, r);
  // Allocate cents so the journal, summary and exports use the same totals.
  const pnlByTrade = [
    135, 78, -87, 101, 81.27, -62, 122, 46, -109, -87.52, 108, -85, 100, 91,
    -44, 59, 86, -108, 60, 86, -75, 48, 124, -320.75, 112, 95, 129.5, 117, -72,
    52, 98, -54, 108, 80, -97, 49, 110, -82, 56, 86, -68, 80, 87,
  ];
  for (let i = 0; i < 43; i++) {
    const pnl = pnlByTrade[42 - i];
    const day =
      month + "-" + pad(i < 2 ? 23 - i : Math.floor((42 - i) / 2) + 1);
    const symbol =
      i % 9 === 3 ? "GBPUSD" : (i * 17) % 43 < 17 ? "EURUSD" : "XAUUSD";
    const price = symbol === "XAUUSD" ? 3320 + i : 1.2 + i / 1000;

    push(
      day,
      i < 2 || i % 2 ? "15:40" : "09:35",
      symbol,
      i % 2 ? "Buy" : "Sell",
      price,
      price + ((i % 2 ? 1 : -1) * pnl) / (price > 2 ? 10 : 10000),
      pnl,
      "",
    );
  }
  for (let m = 6; m >= 1; m--)
    for (let j = 0; j < 8; j++) {
      const loss = j % 4 === 0,
        pnl = loss ? -55 : [0, 68, 136, 105, 171, 116, 151][m];
      push(
        "2026-" + pad(m) + "-" + pad(27 - j * 3),
        "10:15",
        "XAUUSD",
        "Buy",
        3201,
        3201 + pnl / 10,
        pnl,
        "",
      );
    }
  // The hosted demo marks the same two trades.
  rows[4].withdrawal = 150;
  rows[20].withdrawal = 200;
  return rows;
}
