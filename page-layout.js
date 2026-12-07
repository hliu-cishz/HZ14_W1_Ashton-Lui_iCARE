(() => {
  const groups = [...document.querySelectorAll('[data-layout-group]')].map(parent => {
    const items = [...parent.children].filter(child => child.dataset.layoutItem).map(child => {
      const anchor = document.createComment('layout position');
      parent.insertBefore(anchor, child);
      return { child, anchor, key: child.dataset.layoutItem };
    });
    return { key: parent.dataset.layoutGroup, items };
  });
  window.applyPageLayout = (layout = {}) => {
    for (const {key,items} of groups) {
      const byKey = new Map(items.map(item => [item.key,item]));
      const requested = (layout[key] || []).filter(id => byKey.has(id));
      const order = [...new Set([...requested,...byKey.keys()])];
      items.forEach(({anchor}, index) => {
        const child = byKey.get(order[index]).child;
        if (anchor.nextSibling !== child) anchor.after(child);
      });
    }
  };
})();
