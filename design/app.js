(() => {
  const views = ['courses', 'subscriptions', 'learning', 'analytics'];
  const tabs = [...document.querySelectorAll('.gt-tab')];
  const sections = [...document.querySelectorAll('.gt-view')];
  const stage = document.querySelector('.gt-stage');

  function showView() {
    const id = location.hash.replace('#', '');
    const view = views.includes(id) ? id : 'courses';
    sections.forEach((section) => section.classList.toggle('active', section.dataset.view === view));
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === view;
      tab.classList.toggle('active', active);
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    if (stage) stage.scrollTop = 0;
  }
  window.addEventListener('hashchange', showView);
  showView();

  const subInputs = [...document.querySelectorAll('[data-sub]')];
  const subCount = document.querySelector('#subCount');
  const subFiles = document.querySelector('#subFiles');
  const subAside = document.querySelector('#subAside');

  function updateSubscriptions() {
    const selected = subInputs.filter((input) => input.checked);
    const files = selected.reduce((sum, input) => sum + Number(input.dataset.files || 0), 0);
    if (subCount) subCount.textContent = String(selected.length);
    if (subFiles) subFiles.textContent = String(files);
    if (subAside) {
      subAside.replaceChildren();
      if (!selected.length) {
        subAside.textContent = '还没有订阅任何资料组。未勾选就不会下载。';
      } else {
        selected.forEach((input, index) => {
          if (index) subAside.append('、');
          const strong = document.createElement('strong');
          strong.textContent = input.dataset.label || '已选资料组';
          subAside.append(strong);
        });
        subAside.append(' 已选中。');
      }
    }
  }

  const learnInputs = [...document.querySelectorAll('[data-learn]')];
  const learnCount = document.querySelector('#learnCount');
  const learnGroups = document.querySelector('#learnGroups');
  const handoffList = document.querySelector('#handoffList');
  const handoffMB = document.querySelector('#handoffMB');
  const startStudy = document.querySelector('#startStudy');
  const studyToast = document.querySelector('#studyToast');

  function updateLearning() {
    const selected = learnInputs.filter((input) => input.checked);
    const groups = new Set(selected.map((input) => input.dataset.group));
    const size = selected.reduce((sum, input) => sum + Number(input.dataset.size || 0), 0);
    if (learnCount) learnCount.textContent = String(selected.length);
    if (learnGroups) learnGroups.textContent = String(groups.size);
    if (handoffMB) handoffMB.textContent = selected.length ? size.toFixed(1) : '0.0';
    if (startStudy) startStudy.disabled = selected.length === 0;
    if (studyToast) studyToast.classList.remove('show');
    if (handoffList) {
      handoffList.replaceChildren();
      if (!selected.length) {
        const empty = document.createElement('li');
        empty.textContent = '尚未勾选文件。先在上方选一份想学的资料。';
        handoffList.append(empty);
      }
      selected.forEach((input) => {
        const item = document.createElement('li');
        const mark = document.createElement('span');
        mark.className = 'gt-checkmark';
        mark.textContent = '✓';
        const name = document.createElement('span');
        name.textContent = input.dataset.name || '学习资料';
        item.append(mark, name);
        handoffList.append(item);
      });
    }
  }

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.matches('[data-sub]')) updateSubscriptions();
    if (target.matches('[data-learn]')) updateLearning();
  });

  if (startStudy) {
    startStudy.addEventListener('click', () => {
      const count = learnInputs.filter((input) => input.checked).length;
      if (!count) return;
      if (studyToast) {
        studyToast.textContent = '原型提示：已把 ' + count + ' 份已勾选资料交给 Vibe Study。真实插件会等待学习教练确认目标后再开始讲解。';
        studyToast.classList.add('show');
      }
    });
  }

  const syncSubs = document.querySelector('[data-action="sync-subs"]');
  if (syncSubs) {
    syncSubs.addEventListener('click', () => {
      const original = syncSubs.textContent;
      const count = subInputs.filter((input) => input.checked).length;
      if (!count) {
        syncSubs.textContent = '请先勾选至少一个资料组';
        window.setTimeout(() => { syncSubs.textContent = original; }, 1800);
        return;
      }
      syncSubs.textContent = '已加入下载队列 · ' + count + ' 组（原型）';
      window.setTimeout(() => { syncSubs.textContent = original; }, 1800);
    });
  }

  updateSubscriptions();
  updateLearning();
})();
