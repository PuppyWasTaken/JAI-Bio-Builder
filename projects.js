function initProjects({ readProject, readStartupDraft, openProject, onRecentOpen, isValidBackground, defaultBackground, escapeHTML, downloadFile }) {
  // Keep the original identifiers so existing saves and backups still work.
  const storageKey = 'jai-bio-builder-workspace';
  const backupFormat = 'jai-bio-builder-workspace';
  const dialog = document.getElementById('projects-dialog');
  const form = document.getElementById('projects-save-form');
  const nameInput = document.getElementById('projects-name');
  const saveButton = form.querySelector('button[type="submit"]');
  const list = document.getElementById('projects-list');
  const recentSection = document.getElementById('recent-projects');
  const recentList = document.getElementById('recent-projects-list');
  const startupDialog = recentSection.closest('dialog');
  const draftToggle = document.getElementById('save-current-draft-btn');
  const draftForm = document.getElementById('draft-project-form');
  const draftName = document.getElementById('draft-project-name');
  const draftSubmit = draftForm.querySelector('button[type="submit"]');
  const draftMessage = document.getElementById('draft-project-message');
  const empty = document.getElementById('projects-empty');
  const message = document.getElementById('projects-message');
  const restoreButton = document.getElementById('projects-restore');
  const backupInput = document.getElementById('projects-backup-file');
  const importForm = document.getElementById('projects-import-form');
  const importFile = document.getElementById('projects-import-file');
  const importFormat = document.getElementById('projects-import-format');
  const importName = document.getElementById('projects-import-name');
  const importButton = importForm.querySelector('button[type="submit"]');
  const initialProject = readProject();
  let savedNameKeys = new Set();

  const nameKey = name => name.normalize('NFC').toLowerCase();
  const sameBio = (a, b) => a.html === b.html && a.background === b.background;
  const projectsData = projects => ({ format: backupFormat, version: 1, projects });
  const projectTime = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const projectDate = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: '2-digit', year: '2-digit'
  });

  function parseProjects(text) {
    const data = JSON.parse(text);
    if (data?.format !== backupFormat || data.version !== 1 || !Array.isArray(data.projects)) {
      throw new Error('Unsupported Projects backup format');
    }
    const names = new Set();
    return data.projects.map(project => {
      const name = typeof project?.name === 'string' ? project.name.trim() : '';
      if (!name || name.length > nameInput.maxLength || names.has(nameKey(name)) ||
          typeof project.html !== 'string' || !isValidBackground(project.background)) {
        throw new Error('Invalid saved bio');
      }
      names.add(nameKey(name));
      const savedAt = Number.isInteger(project.savedAt) && Number.isFinite(new Date(project.savedAt).getTime())
        ? project.savedAt : undefined;
      return { name, html: project.html, background: project.background, workedOn: project.workedOn !== false, savedAt };
    });
  }

  function readProjects() {
    const stored = localStorage.getItem(storageKey);
    return stored === null ? [] : parseProjects(stored);
  }

  function updateProjects(update, successMessage) {
    // Keep read/modify/write operations together across tabs where Web Locks are available.
    const commit = () => {
      const projects = update();
      if (!projects) return;
      localStorage.setItem(storageKey, JSON.stringify(projectsData(projects)));
      if (dialog.open) renderProjects(projects);
      if (successMessage) message.textContent = successMessage;
      return true;
    };
    return navigator.locks ? navigator.locks.request(storageKey, commit) : commit();
  }

  async function rememberOpened(project) {
    try {
      await updateProjects(() => {
        const projects = readProjects();
        const index = projects.findIndex(saved => nameKey(saved.name) === nameKey(project.name));
        if (index < 0 || (index === 0 && projects[0].workedOn)) return;
        const [saved] = projects.splice(index, 1);
        return [{ ...saved, workedOn: true }, ...projects];
      });
    } catch (error) {
      console.warn('Could not update Recent Projects:', error);
    }
  }

  async function saveProject(project, successMessage, { owner = dialog, status = message } = {}) {
    try {
      const saved = await updateProjects(() => {
        if (!owner.open) return;
        const projects = readProjects();
        const existing = projects.find(saved => nameKey(saved.name) === nameKey(project.name));
        if (existing && !confirm(`Replace the saved project “${existing.name}”?`)) return;
        const name = existing?.name ?? project.name;
        if (existing) successMessage = `Updated “${name}” in Projects.`;
        return [{ ...project, name, savedAt: Date.now() }, ...projects.filter(saved => saved !== existing)];
      });
      if (saved) status.textContent = successMessage;
      return saved;
    } catch (error) {
      status.textContent = error.name === 'QuotaExceededError'
        ? 'Projects is out of storage space. Download a backup and remove a saved bio to make room.'
        : 'Could not save the project. Check that browser storage is available and Projects can be read.';
    }
  }

  async function readTemplate(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let encoding = 'utf-8';
    if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
    if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  }

  function templateFormat(fileName) {
    if (/\.(html?|xhtml)$/i.test(fileName)) return 'html';
    if (/\.css$/i.test(fileName)) return 'css';
    if (/\.(txt|text|md|markdown)$/i.test(fileName)) return 'text';
    return null;
  }

  function templateHTML(text, format) {
    if (format === 'css') {
      // Escape literal closing tags inside CSS strings so they stay in the style element.
      return `<style>\n${text.replace(/<(?=\/style)/gi, '\\3C ')}\n</style>`;
    }
    if (format === 'text') return `<p style="white-space: pre-wrap">${escapeHTML(text)}</p>`;
    return text;
  }

  function projectRow(project, beforeOpen) {
    const row = document.createElement('li');
    const summary = document.createElement('div');
    summary.className = 'project-summary';
    const title = document.createElement('strong');
    title.textContent = project.name;
    summary.append(title);
    if (project.savedAt !== undefined) {
      const savedAt = new Date(project.savedAt);
      const time = document.createElement('time');
      time.dateTime = savedAt.toISOString();
      time.textContent = `${projectTime.format(savedAt)} ${projectDate.format(savedAt)}`;
      summary.append(time);
    }
    const actions = document.createElement('div');
    actions.className = 'project-actions';
    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'tb-btn';
    openButton.textContent = 'Open';
    openButton.setAttribute('aria-label', `Open ${project.name}`);
    openButton.addEventListener('click', () => {
      if (!beforeOpen()) return;
      openProject(project);
      nameInput.value = project.name;
      rememberOpened(project);
    });
    actions.append(openButton);
    row.append(summary, actions);
    return { row, actions };
  }

  function renderRecentProjects() {
    let projects = [];
    try {
      projects = readProjects().filter(project => project.workedOn).slice(0, 3);
    } catch (error) {
      console.warn('Could not read Recent Projects:', error);
    }
    recentList.replaceChildren(...projects.map(project => projectRow(project, onRecentOpen).row));
    recentSection.hidden = projects.length === 0;
    return projects.length > 0;
  }

  function renderProjects(projects) {
    savedNameKeys = new Set(projects.map(project => nameKey(project.name)));
    updateSaveButton();
    empty.hidden = projects.length > 0;
    list.replaceChildren();
    for (const project of projects) {
      const { row, actions } = projectRow(project, () => {
        const current = readProject();
        const hasUnsavedChanges = !sameBio(current, initialProject) && !projects.some(saved => sameBio(current, saved));
        if (hasUnsavedChanges && !confirm(`Open “${project.name}” and replace the current editor contents? Unsaved changes will be lost.`)) return false;
        dialog.close();
        return true;
      });

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'tb-btn';
      deleteButton.textContent = 'Delete';
      deleteButton.setAttribute('aria-label', `Delete ${project.name}`);
      deleteButton.addEventListener('click', async () => {
        try {
          await updateProjects(() => {
            const latest = readProjects();
            const target = latest.find(saved => nameKey(saved.name) === nameKey(project.name));
            if (!target || !sameBio(target, project) || target.name !== project.name || target.savedAt !== project.savedAt) {
              renderProjects(latest);
              message.textContent = 'That saved bio changed in another tab. Review the list and try again.';
              return;
            }
            if (confirm(`Delete “${project.name}” from Projects?`)) return latest.filter(saved => saved !== target);
          }, `Deleted “${project.name}”.`);
        } catch {
          message.textContent = 'Could not delete the saved bio. Check that browser storage is available.';
        }
      });

      actions.append(deleteButton);
      list.append(row);
    }
  }

  function updateSaveButton() {
    const nameIsSaved = savedNameKeys.has(nameKey(nameInput.value.trim()));
    saveButton.textContent = nameIsSaved ? 'Update saved project' : 'Save new project';
  }

  function refreshProjects() {
    try {
      renderProjects(readProjects());
      message.textContent = '';
    } catch {
      renderProjects([]);
      empty.hidden = true;
      message.textContent = 'Could not read your projects. Check browser storage or restore a valid backup.';
    }
  }

  document.getElementById('projects-btn').addEventListener('click', () => {
    refreshProjects();
    dialog.showModal();
  });
  document.getElementById('save-project-btn').addEventListener('click', () => {
    refreshProjects();
    dialog.showModal();
    nameInput.focus();
    nameInput.select();
  });
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return;
    if (dialog.open) refreshProjects();
    if (startupDialog.open) renderRecentProjects();
  });

  function setDraftFormOpen(open) {
    draftForm.hidden = !open;
    draftToggle.setAttribute('aria-expanded', String(open));
    if (open) draftName.focus();
  }

  draftToggle.addEventListener('click', () => {
    draftMessage.textContent = '';
    setDraftFormOpen(draftForm.hidden);
  });

  draftForm.addEventListener('submit', async event => {
    event.preventDefault();
    const draft = readStartupDraft();
    if (!draft) return;
    const name = draftName.value.trim();
    if (!name) {
      draftMessage.textContent = 'Enter a name for this draft.';
      draftName.focus();
      return;
    }
    const project = { name, ...draft, workedOn: true };
    draftMessage.textContent = '';
    draftSubmit.disabled = true;
    const saved = await saveProject(project, `Saved “${name}” to Projects.`, { owner: startupDialog, status: draftMessage });
    draftSubmit.disabled = false;
    if (saved) {
      draftForm.reset();
      setDraftFormOpen(false);
      renderRecentProjects();
      if (startupDialog.open) draftToggle.focus();
    }
  });

  nameInput.addEventListener('input', updateSaveButton);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      message.textContent = 'Enter a name for this bio.';
      nameInput.focus();
      return;
    }
    const project = { name, ...readProject(), workedOn: true };
    message.textContent = '';
    saveButton.disabled = true;
    try {
      await saveProject(project, `Saved “${name}” to Projects.`);
    } finally {
      saveButton.disabled = false;
    }
  });

  importForm.addEventListener('submit', async event => {
    event.preventDefault();
    const file = importFile.files[0];
    if (!file) return;

    const format = importFormat.value === 'auto' ? templateFormat(file.name) : importFormat.value;
    if (!format) {
      message.textContent = 'Choose HTML, CSS, or Plain text in Import as for this file.';
      importFormat.focus();
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      message.textContent = 'Choose a template file 5 MB or smaller.';
      return;
    }

    const fileName = file.name.replace(/\.[^.]+$/, '').trim() || file.name;
    const name = importName.value.trim() || fileName.slice(0, nameInput.maxLength).trim() || 'Imported template';
    importButton.disabled = true;
    message.textContent = '';
    try {
      const text = await readTemplate(file);
      if (!text.trim() || text.includes('\0')) {
        message.textContent = 'Choose a non-empty HTML, CSS, or plain-text file.';
        return;
      }
      const project = { name, html: templateHTML(text, format), background: defaultBackground, workedOn: false };
      if (await saveProject(project, `Imported “${name}” into Projects.`)) importForm.reset();
    } catch {
      message.textContent = 'Could not read this template. Choose a UTF-8 or UTF-16 text file.';
    } finally {
      importButton.disabled = false;
    }
  });

  document.getElementById('projects-download').addEventListener('click', () => {
    try {
      const backup = JSON.stringify(projectsData(readProjects()), null, 2);
      downloadFile(backup, 'application/json', 'jai-bio-builder-projects.json');
      message.textContent = 'Projects backup downloaded.';
    } catch {
      message.textContent = 'Could not download the backup. Your projects could not be read.';
    }
  });

  restoreButton.addEventListener('click', () => backupInput.click());
  backupInput.addEventListener('change', async () => {
    const file = backupInput.files[0];
    backupInput.value = '';
    if (!file) return;
    restoreButton.disabled = true;
    try {
      let projects;
      try {
        projects = parseProjects(await file.text());
      } catch {
        message.textContent = 'This file is not a valid JAI Bio Builder Projects backup. Your projects were kept.';
        return;
      }
      if (!dialog.open) return;
      await updateProjects(() => {
        const count = `${projects.length} saved ${projects.length === 1 ? 'bio' : 'bios'}`;
        if (dialog.open && confirm(`Restore ${count} from this backup? This replaces the saved Projects list. The current editor will stay as it is.`)) return projects;
      }, 'Projects restored from backup.');
    } catch {
      message.textContent = 'Could not restore the backup. Your projects were kept. Check available browser storage.';
    } finally {
      restoreButton.disabled = false;
    }
  });

  document.getElementById('help-btn').addEventListener('click', () => {
    document.getElementById('help-dialog').showModal();
  });

  return renderRecentProjects;
}
