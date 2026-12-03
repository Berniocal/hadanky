(async () => {
  const main = document.getElementById('hadanky');
  if (!main) return;

  const categories = [
    ['matematika', 'Matematika'], ['fyzika', 'Fyzika'], ['logika', 'Logika'],
    ['finance', 'Finance'], ['pravdepodobnost', 'Pravděpodobnost'], ['kombinatorika', 'Kombinatorika'],
    ['geometrie', 'Geometrie'], ['optika', 'Optika'], ['mechanika', 'Mechanika'],
  ];
  const normalize = s => (s || '').toLocaleLowerCase('cs').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cards = new Map();
  const controls = document.createElement('div');
  controls.className = 'riddle-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Zobrazení, řazení a filtrování hádanek');
  const viewButtons = document.createElement('div');
  viewButtons.className = 'riddle-view';
  viewButtons.setAttribute('role', 'group');
  viewButtons.setAttribute('aria-label', 'Zobrazení');
  let compact = true;
  const views = [
    {label:'Stručné', value:true}, {label:'Podrobné', value:false},
  ].map(({label, value}) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(compact === value));
    button.setAttribute('aria-controls', main.id);
    button.addEventListener('click', () => {
      if (compact === value) return;
      compact = value;
      for (const view of views) view.button.setAttribute('aria-pressed', String(view.value === compact));
      update();
    });
    viewButtons.appendChild(button);
    return {button, value};
  });
  controls.appendChild(viewButtons);
  const makeSelect = (title, items) => {
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;flex-direction:column;gap:5px;min-width:0;font-weight:650;font-size:.92rem';
    label.textContent = title;
    const select = document.createElement('select');
    select.setAttribute('aria-label', title);
    select.style.cssText = 'width:100%;min-height:44px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--text);font:inherit';
    select.replaceChildren(...items.map(([value, name]) => new Option(name, value)));
    label.appendChild(select);
    controls.appendChild(label);
    return select;
  };
  const sort = makeSelect('Seřadit podle', [
    ['new', 'Od nejnovější'], ['old', 'Od nejstarší'], ['topic', 'Podle tématu (A–Z)'],
  ]);
  const filter = makeSelect('Téma', [['all', 'Všechna témata']]);
  const status = document.createElement('p');
  status.className = 'note';
  status.setAttribute('role', 'status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Zkusit znovu';
  retry.hidden = true;
  main.before(controls, status, retry);

  function addCard(card, order) {
    if (!card || cards.has(card.dataset.slug)) return false;
    const label = card.querySelector('.tag')?.textContent || '';
    const tag = normalize(label);
    const primary = categories.find(([key]) => tag.includes(key))?.[1] || label || 'Ostatní';
    const wrapper = document.createElement('details');
    wrapper.className = 'riddle-entry';
    const summary = document.createElement('summary');
    const title = document.createElement('span');
    title.textContent = card.querySelector('h2')?.textContent.trim() || 'Hádanka';
    summary.appendChild(title);
    wrapper.appendChild(summary);
    cards.set(card.dataset.slug, {card, wrapper, order, tag, primary});
    return true;
  }
  [...main.querySelectorAll('article.card[data-slug]')].forEach((card, i) => addCard(card, i - 1000));

  let lastTopics = '';
  function render() {
    const entries = [...cards.values()];
    const available = categories.filter(([key]) => entries.some(({tag}) => tag.includes(key)));
    const topics = available.map(([key]) => key).join(',');
    if (topics !== lastTopics) {
      const current = filter.value;
      filter.replaceChildren(new Option('Všechna témata', 'all'), ...available.map(([key, name]) => new Option(name, key)));
      filter.value = available.some(([key]) => key === current) ? current : 'all';
      lastTopics = topics;
    }
    const selected = filter.value;
    const sorted = entries.sort((a, b) => {
      if (sort.value === 'old') return a.order - b.order;
      if (sort.value === 'topic') return a.primary.localeCompare(b.primary, 'cs') || b.order - a.order;
      return b.order - a.order;
    });
    let count = 0;
    main.classList.toggle('riddles-compact', compact);
    for (const [i, {card, wrapper, tag}] of sorted.entries()) {
      // Keep the actual card, so open solutions and typeset formulas survive view changes.
      if (compact && card.parentElement !== wrapper) {
        if (card.parentElement === main) card.replaceWith(wrapper);
        wrapper.appendChild(card);
        card.hidden = false;
      } else if (!compact && wrapper.parentElement === main) {
        wrapper.replaceWith(card);
      }
      const node = compact ? wrapper : card;
      node.hidden = selected !== 'all' && !tag.includes(selected);
      if (!node.hidden) count++;
      if (main.children[i] !== node) main.insertBefore(node, main.children[i] || null);
    }
    return count;
  }

  let manifest;
  let loaded = 0;
  let loading = false;
  let failed = [];
  let typeset = Promise.resolve();
  let mathReady = false;
  function queueMath(elements) {
    if (!elements.length) return;
    typeset = typeset.then(() => window.MathJax.typesetPromise(elements)).catch(e => {
      console.warn('Vzorce se nepodařilo vykreslit:', e);
    });
  }
  function connectMath() {
    const ready = window.MathJax?.startup?.promise;
    if (!ready) return;
    ready.then(() => {
      if (mathReady || !window.MathJax?.typesetPromise) return;
      mathReady = true;
      queueMath([main]);
    }).catch(e => console.warn('MathJax se nepodařilo připravit:', e));
  }
  document.getElementById('hadanky-mathjax')?.addEventListener('load', connectMath);
  connectMath();
  function update() {
    const visible = render();
    if (loading) status.textContent = cards.size ? 'Načítám další hádanky…' : 'Načítám nejnovější hádanky…';
    else if (!manifest) status.textContent = 'Seznam hádanek se nepodařilo načíst.';
    else if (failed.length) status.textContent = `Některé hádanky se nepodařilo načíst (${loaded} z ${manifest.length}).`;
    else if (!visible) status.textContent = 'Pro vybrané téma tu nejsou žádné hádanky.';
    else status.textContent = '';
    status.hidden = !status.textContent;
    retry.hidden = loading || (!!manifest && !failed.length);
  }
  sort.addEventListener('change', update);
  filter.addEventListener('change', update);

  async function get(path) {
    const timer = new AbortController();
    const timeout = setTimeout(() => timer.abort(), 12000);
    try {
      const response = await fetch(path, {cache:'no-store', signal:timer.signal});
      if (!response.ok) throw new Error(`${response.status} ${path}`);
      return await response.text();
    } finally { clearTimeout(timeout); }
  }
  async function loadCard({file, order}) {
    const html = await get('hadanky/' + encodeURIComponent(file));
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    const card = template.content.querySelector('article.card[data-slug]');
    if (!card) throw new Error('Neplatná karta: ' + file);
    return {card, order};
  }
  function show(results, batch) {
    const added = [];
    for (const [i, result] of results.entries()) {
      if (result.status === 'fulfilled') {
        loaded++;
        const {card, order} = result.value;
        if (addCard(card, order)) added.push(card);
      } else {
        failed.push(batch[i]);
        console.warn('Hádanku se nepodařilo načíst:', batch[i].file, result.reason);
      }
    }
    update();
    if (mathReady) queueMath(added);
  }

  async function load() {
    if (loading) return;
    loading = true;
    update();
    try {
      let queue;
      if (!manifest) {
        const {cards: list} = JSON.parse(await get('hadanky/manifest.json'));
        if (!Array.isArray(list) || list.some(file => typeof file !== 'string')) throw new Error('Neplatný seznam hádanek');
        manifest = list;
        queue = list.map((file, order) => ({file, order})).reverse();
      } else queue = failed.slice();
      failed = [];

      // The newest card is independent of the rest, so a slow older card cannot hide it.
      const first = queue.splice(0, 1);
      const newest = Promise.allSettled(first.map(loadCard)).then(results => show(results, first));
      for (let i = 0; i < queue.length; i += 8) {
        const batch = queue.slice(i, i + 8);
        show(await Promise.allSettled(batch.map(loadCard)), batch);
      }
      await newest;
    } catch (e) {
      console.warn('Seznam hádanek se nepodařilo načíst:', e);
    } finally {
      loading = false;
      update();
    }
  }
  retry.addEventListener('click', load);
  await load();
})();
