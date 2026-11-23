// EPISODE 1 — how Japan got its oldest drivers to hand in their licences.
//
// Every line is one scene. `scene` names a drawing in scenes.js. `events` pin a moment to the
// word that triggers it: the picture (scenes.js reads s.ev.<name>) and the sound effect (song.js)
// both use that one time, so they cannot drift apart.
//   fx: 'pop' | 'thud' | 'ding' | 'whoosh' | 'stamp' | 'tick'
// Line options: music: 'stop' (the music pauses under the line), music: 'hit' (it comes back with a crash).
//
// Facts (checked): life expectancy in Japan ≈ 84 years (2023); 65+ ≈ 29% of the population (2024);
// the elderly-driver mark (高齢運転者標識); cutting in on or crowding a car that shows it is fined;
// voluntary licence return (自主返納) gives a "driving history certificate" with discounts
// (taxis, buses, shops, restaurants); 2019: ≈ 601 000 licences returned, the record year.
(function () {
  const EPISODE = {
    slug: 'ep01-japan-drivers',
    title: 'Как Япония уговорила пенсионеров сдать права',
    lines: [
      { scene: 'hook', text: 'Японцы живут дольше почти всех на планете — в~среднем {84|восемьдесят четыре} года.',
        events: [{ name: 'age', word: '84', fx: 'pop' }] },
      { scene: 'third', text: 'Поэтому почти *каждый~третий* японец уже старше {65|шестидесяти пяти}.',
        events: [{ name: 'third', word: 'третий', fx: 'tick' }] },
      { scene: 'minus', text: 'Но у этого есть неожиданный *минус*.',
        events: [{ name: 'minus', word: 'минус', fx: 'thud' }] },
      { scene: 'driving', text: 'Миллионы пенсионеров продолжают водить машину — даже после {75|семидесяти пяти}.',
        events: [{ name: 'age', word: '75', fx: 'pop' }] },
      { scene: 'slower', text: 'А с возрастом реакция замедляется, зрение слабеет,',
        events: [{ name: 'reaction', word: 'реакция', fx: 'tick' }, { name: 'vision', word: 'зрение', fx: 'whoosh' }] },
      { scene: 'crash', text: 'и *аварий* с пожилыми за рулём становилось всё больше.',
        events: [{ name: 'crash', word: 'аварий', fx: 'thud' }] },
      { scene: 'question', text: 'Что придумали японские власти?',
        events: [{ name: 'q', word: 'власти', fx: 'pop' }] },
      { scene: 'sticker', text: 'Сначала — особый *знак* на машину пожилого водителя.',
        events: [{ name: 'sticker', word: 'знак', fx: 'stamp' }] },
      { scene: 'nocut', text: 'Подрезать такую машину или прижиматься к ней нельзя — за это *штраф*.',
        events: [{ name: 'approach', word: 'прижиматься', fx: 'whoosh' }, { name: 'fine', word: 'штраф', fx: 'stamp' }] },
      { scene: 'outcast', text: 'Но многим пенсионерам не понравилось, что их так выделяют.',
        events: [{ name: 'frown', word: 'выделяют', fx: 'thud' }] },
      { scene: 'handover', text: 'Тогда предложили другое: сдать права добровольно.',
        events: [{ name: 'hand', word: 'сдать', fx: 'whoosh' }] },
      { scene: 'perks', text: 'А взамен — скидки: на такси, автобусы, в~магазинах и~даже в~ресторанах.',
        events: [{ name: 'taxi', word: 'такси', fx: 'pop' }, { name: 'bus', word: 'автобусы', fx: 'pop' },
          { name: 'shop', word: 'магазинах', fx: 'pop' }, { name: 'food', word: 'ресторанах', fx: 'pop' }] },
      { scene: 'worked', text: 'И это *сработало*.', music: 'stop',
        events: [{ name: 'check', word: 'сработало', fx: 'ding' }] },
      { scene: 'record', text: 'Только в~{2019|две тысячи девятнадцатом} году права сдали больше *{600 000|шестисот тысяч}* человек.', music: 'hit',
        events: [{ name: 'count', word: '600', fx: 'thud' }] },
      { scene: 'down', text: 'А аварий с пожилыми водителями стало заметно меньше, чем десять лет назад.',
        events: [{ name: 'down', word: 'меньше', fx: 'whoosh' }] },
      { scene: 'cta', text: 'Как думаете, у нас бы такое *сработало*?',
        events: [{ name: 'q', word: 'сработало', fx: 'pop' }] },
    ],
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = EPISODE; else globalThis.EPISODE = EPISODE;
})();
