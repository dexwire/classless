// The market: a window over the map where heroes buy and sell.
import { icon } from './icons.js';
import { derive, purse } from './rules.js';
import * as G from './goods.js';

export const PIC = { weapon: 'wpn.melee', ranged: 'wpn.ranged', armor: 'con.armor', shield: 'wpn.shields', charm: 'cra.runes', scroll: 'int.lore', potion: 'cra.alchemy', other: 'cra.tailoring' };
export const picOf = (i) => PIC[i.kind === 'weapon' ? (i.style === 'ranged' ? 'ranged' : 'weapon') : i.kind === 'other' ? (G.shelfOf(i) === 'potion' ? 'potion' : 'other') : i.kind];
export const coins = (n) => `${Math.floor(n).toLocaleString('en-US')} silver`;

export function market({ $, esc, dialog, btn, now, send }) {
  const m = { shelf: 'weapon', who: null, all: false, said: '', bad: false };
  const open = () => !!$('#dialog')?.open && !!$('#market');

  function body() {
    const { world, mine } = now();
    if (!world?.market || world.mode === 'fight') return '<p>The market is closed now. The party has moved on.</p>';
    const u = mine.find((x) => x.id === m.who) || mine[0], ch = u && world.sheets[u.charId];
    const people = mine.length > 1 ? `<div class="chips" role="group" aria-label="Who is shopping">${mine.map((x) => btn(`shopper:${x.id}`, esc(x.name), 'chip', ` aria-pressed="${x === u}"`)).join('')}</div>` : '';
    const shelves = world.market.sells, tabs = [...shelves.map((k) => [k, G.SHELVES[k][0]]), ['sell', 'Sell']];
    if (!tabs.some(([k]) => k === m.shelf)) m.shelf = shelves[0];
    if (!ch) return '<p>None of your characters are here.</p>';
    const d = derive(ch), rich = purse(ch);
    return `${people}<p class="purse"><span>${esc(u.name)} has</span> <b>${coins(rich)}</b></p>
      <div class="switch shelves" role="group" aria-label="What to look at">${tabs.map(([k, n]) => btn(`shelf:${k}`, n, '', ` aria-pressed="${m.shelf === k}"`)).join('')}</div>
      <p class="said${m.bad ? ' bad' : ''}" role="status">${esc(m.said)}</p>${m.shelf === 'sell' ? selling(ch) : buying(world, ch, d, rich)}`;
  }
  const row = (i, name, small, tag, button) => `<li>${icon(picOf(i))}<span class="item-name"><strong>${esc(name)}</strong><small>${esc(small)}</small>${tag}</span>${button}</li>`;
  function buying(world, ch, d, rich) {
    const list = G.onSale(world).filter((g) => G.shelfOf(g.item) === m.shelf).map((g) => ({ g, price: G.buyPrice(g.item, ch), stop: G.untrained(g.item, d), up: ['weapon', 'armor', 'shield'].includes(g.item.kind) && G.better(g.item, ch, d) }));
    const line = ({ g, price, stop, up }) => row(g.item, g.item.name, G.about(g.item), stop ? `<small class="warn">${esc(stop)}.</small>` : up ? '<small class="up">Better than yours</small>' : '',
      btn(`buy:${g.id}`, `Buy<small>${coins(price)}</small>`, 'primary buy', `${rich < price ? ' disabled' : ''} aria-label="Buy ${esc(g.item.name)} for ${coins(price)}"`));
    // What they can use comes first, better things before the rest.
    const fit = list.filter((x) => !x.stop).sort((p, q) => q.up - p.up || p.price - q.price), rest = list.filter((x) => x.stop).sort((p, q) => p.price - q.price);
    return `<ul class="goods">${fit.map(line).join('')}</ul>${fit.length ? '' : '<p>Nothing here you can use yet.</p>'}
      ${rest.length ? (m.all ? `<h3>For later</h3><ul class="goods">${rest.map(line).join('')}</ul>` : btn('shelfall', `Show ${rest.length} more you cannot use yet`, 'calm')) : ''}`;
  }
  function selling(ch) {
    const list = [...ch.items].sort((p, q) => p.equipped - q.equipped || G.worth(q) - G.worth(p));
    return list.length ? `<ul class="goods">${list.map((i) => row(i, i.name + (i.qty > 1 ? ` × ${i.qty}` : ''), G.about(i), i.equipped ? '<small class="warn">In use</small>' : '', btn(`sell:${i.id}`, `Sell<small>${coins(G.sellPrice(i))}</small>`, 'calm buy', ` aria-label="Sell ${esc(i.name)} for ${coins(G.sellPrice(i))}"`))).join('')}</ul>` : '<p>Nothing to sell.</p>';
  }
  let was = '';
  function refresh() {
    if (!open()) return;
    const html = body(), box = $('#market');
    if (html === was) return;
    const act = box.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    was = html; box.innerHTML = html;
    const again = act && [...box.querySelectorAll('[data-do]')].find((x) => x.dataset.do === act);
    if (again) again.focus({ preventScroll: true });
  }
  async function deal(intent, done) {
    const { mine } = now(), u = mine.find((x) => x.id === m.who) || mine[0];
    if (!u) return;
    const wrong = await send({ ...intent, unit: u.id });
    Object.assign(m, { said: wrong || done, bad: !!wrong });
    refresh();
  }
  const nameOf = (id) => { const { world } = now(); return G.onSale(world).find((g) => g.id === id)?.item.name || 'It'; };
  return {
    refresh,
    acts: {
      market(shelf) {
        const { world, mine, first } = now();
        if (!world?.market) return;
        Object.assign(m, { shelf: shelf || m.shelf, all: false, said: '', bad: false, who: mine.some((u) => u.id === m.who) ? m.who : first || null });
        dialog(`The market in ${esc(world.market.name)}`, `<div id="market"></div><div class="dialog-end"><button class="primary" data-do="close">Done</button></div>`);
        was = ''; refresh();
        $('#dialog').scrollTop = 0;
      },
      shopper(id) { Object.assign(m, { who: id, said: '' }); refresh(); },
      shelf(k) { Object.assign(m, { shelf: k, all: false, said: '' }); refresh(); $('#dialog').scrollTop = 0; },
      shelfall() { m.all = true; refresh(); },
      buy(id) { const name = nameOf(id); return deal({ do: 'buy', id }, `${name} is yours.`); },
      sell(id) { return deal({ do: 'sell', id }, 'Sold.'); },
    },
  };
}
