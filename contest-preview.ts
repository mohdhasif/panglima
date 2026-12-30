// Offline demo only. Hosted contests are scored in PostgreSQL.
export function offlineContest(db: any, me: any, p: any, today: string) {
  const contests = (db.contests ??= []);
  const eligible = db.members.filter(
    (m: any) => m.status === "active" && !m.mentor,
  );
  const board = (c: any) =>
    eligible
      .map((m: any) => {
        const t = db.entries.filter(
          (r: any) =>
            r.owner === m.id &&
            r.side !== "Rest" &&
            r.day >= c.starts &&
            r.day <= c.ends &&
            r.day <= today &&
            (c.category !== "Growth" || r.capital > 0),
        );
        const trades = t.length;
        if (trades < c.minimum) return null;
        const sum = (key: string) =>
          t.reduce((n: number, r: any) => n + Number(r[key]), 0);
        const score =
          c.category === "Growth"
            ? (100 * sum("pnl")) / sum("capital")
            : c.category === "Win rate"
              ? (100 * t.filter((r: any) => r.pnl > 0).length) / trades
              : c.category === "Consistency"
                ? new Set(t.map((r: any) => r.day)).size
                : c.category === "Total lots"
                  ? t.reduce((n: number, r: any) => n + r.lot * r.layers, 0)
                  : 1;
        return {
          handle: m.info.username,
          trades,
          score: +score.toFixed(c.category === "Total lots" ? 4 : 2),
        };
      })
      .filter(Boolean)
      .sort(
        (a: any, b: any) =>
          b.score - a.score ||
          b.trades - a.trades ||
          a.handle.localeCompare(b.handle),
      );
  const notify = (event: string, handle?: string) =>
    eligible
      .filter((m: any) => !handle || m.info.username === handle)
      .forEach((m: any) =>
        db.mail.unshift({
          event,
          id: crypto.randomUUID(),
          recipient: m.email,
          created: new Date().toISOString(),
        }),
      );
  if (p.action === "poster")
    return { picture: contests.find((c: any) => c.id === p.id)?.picture };
  if (p.action && p.action !== "list") {
    if (!me.mentor) throw Error();
    if (p.action === "upload") {
      if (!p.offset) db.posterUpload = { token: p.token, content: "" };
      const u = db.posterUpload;
      if (
        u.token !== p.token ||
        u.content.length !== p.offset ||
        p.offset + p.chunk.length > 128000
      )
        throw Error();
      u.content += p.chunk;
      return { uploaded: true };
    }
    const i = contests.findIndex((c: any) => c.id === p.id),
      c = contests[i];
    if (p.action !== "create" && (!c || c.winner)) throw Error();
    if (p.action === "finish") {
      const b = board(c);
      if (!b.length || c.ends >= today) throw Error();
      c.board = b;
      const pool = b.slice();
      c.winners = [];
      while (pool.length && c.winners.length < (c.prizes?.length ?? 1)) {
        const [winner] = pool.splice(
          c.category === "Lucky draw"
            ? Math.floor(Math.random() * pool.length)
            : 0,
          1,
        );
        c.winners.push(winner);
        notify("contest_won", winner.handle);
      }
      c.winner = c.winners[0];
    } else if (p.action === "delete") contests.splice(i, 1);
    else {
      if (
        p.ends < p.starts ||
        !p.title.trim() ||
        !p.prize.trim() ||
        p.minimum < 1
      )
        throw Error();
      const { title, category, starts, ends, prize, rules, picture, minimum } =
        p;
      if (
        p.upload &&
        (db.posterUpload?.token !== p.upload ||
          db.posterUpload.content.length !== p.bytes)
      )
        throw Error();
      const data = {
        title,
        category,
        starts,
        ends,
        prize,
        rules,
        prizes: p.prizes ?? [prize],
        picture: p.keepPoster
          ? c.picture
          : p.upload
            ? db.posterUpload.content
            : picture,
        minimum,
        id: c?.id ?? crypto.randomUUID(),
      };
      if (p.upload) delete db.posterUpload;
      if (c) contests[i] = data;
      else {
        if (contests.filter((x: any) => !x.winner).length >= 10) throw Error();
        contests.unshift(data);
        notify("contest_open");
      }
    }
  }
  return {
    today,
    items: contests.map((c: any) => ({ ...c, board: c.board ?? board(c) })),
  };
}
