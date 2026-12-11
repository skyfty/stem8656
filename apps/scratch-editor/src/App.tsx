import type { EditorProject } from '@stem86/editor-sdk';

import ScratchGUIContainer, {
  AppStateHOC,
  defaultProjectId,
} from '@scratch/scratch-gui';
import {
  exchangeTicket,
  getAccountProject,
  getEditorToken,
  listAccountProjects,
  listLocalProjects,
  saveProject,
  ticketFromUrl,
} from '@stem86/editor-sdk';
import {
  EditorProjectsDialog,
  brandLogo,
  useTheme,
} from '@stem86/platform-shared';
import type { CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';

const ScratchGUI = AppStateHOC(ScratchGUIContainer);
const OPEN_PROJECTS_MENU_ATTRIBUTE = 'data-stem86-open-projects';
const MY_WORKS_BUTTON_ATTRIBUTE = 'data-stem86-my-works';
const THEME_MENU_ATTRIBUTE = 'data-stem86-theme';

type ScratchProject = EditorProject & {
  source: 'account' | 'local';
};

function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBuffer(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function normalizeScratchAssetSource(source: string) {
  if (!source) return source;
  const url = new URL(source, window.location.href);
  const marker = '/static/assets/';
  const markerIndex = url.pathname.indexOf(marker);
  if (markerIndex < 0) return source;
  const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const normalizedPath = `${basePath}${url.pathname.slice(markerIndex)}`;
  if (url.pathname === normalizedPath) return source;
  return `${url.origin}${normalizedPath}${url.search}${url.hash}`;
}

function replaceExactText(
  root: ParentNode,
  replacements: ReadonlyMap<string, string>,
) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const value = node.nodeValue?.trim();
    const replacement = value ? replacements.get(value) : undefined;
    if (replacement) node.nodeValue = replacement;
    node = walker.nextNode();
  }
}

function createScratchMenuItem(
  menu: HTMLUListElement,
  label: string,
  attribute: string,
) {
  const template = menu.querySelector<HTMLLIElement>('li[data-menu-item="true"]');
  if (!template) return undefined;
  const item = document.createElement('li');
  item.className = template.className;
  item.dataset.menuItem = 'true';
  item.dataset.menuItemWrapper = 'false';
  item.setAttribute('aria-disabled', 'false');
  item.setAttribute('aria-selected', 'false');
  item.setAttribute(attribute, 'true');
  item.tabIndex = -1;
  const labelElement = document.createElement('span');
  labelElement.textContent = label;
  item.append(labelElement);
  return item;
}

function ScratchIntegrationBridge({
  mode,
  onMyWorks,
  onNewProject,
  onOpenProjects,
  onSave,
  onToggleTheme,
  saveEnabled,
}: {
  mode: 'dark' | 'light';
  onMyWorks: () => void;
  onNewProject: () => void;
  onOpenProjects: () => void;
  onSave: () => void;
  onToggleTheme: () => void;
  saveEnabled: boolean;
}) {
  const callbacks = useRef({
    onNewProject,
    onMyWorks,
    onOpenProjects,
    onSave,
    onToggleTheme,
  });
  callbacks.current = {
    onNewProject,
    onMyWorks,
    onOpenProjects,
    onSave,
    onToggleTheme,
  };

  useEffect(() => {
    function fixImages(root: ParentNode = document) {
      root.querySelectorAll<HTMLImageElement>('img[src]').forEach((image) => {
        const current = image.getAttribute('src');
        if (!current) return;
        const normalized = normalizeScratchAssetSource(current);
        if (normalized !== current) image.setAttribute('src', normalized);
      });
    }

    function enhanceFileMenu() {
      const fileButton =
        document.querySelector<HTMLButtonElement>('button[aria-label="File menu"]');
      const menu = fileButton?.querySelector<HTMLUListElement>('ul');
      if (!fileButton || !menu) return;

      replaceExactText(
        menu,
        new Map([
          ['Load from your computer', '从电脑中加载项目'],
          ['Settings', '设置'],
          ['Debug', '调试'],
        ]),
      );

      if (!menu.querySelector(`[${OPEN_PROJECTS_MENU_ATTRIBUTE}]`)) {
        const openItem = createScratchMenuItem(
          menu,
          '打开我的项目',
          OPEN_PROJECTS_MENU_ATTRIBUTE,
        );
        const newItem = menu.querySelector('li[data-menu-item="true"]');
        if (openItem) {
          newItem?.insertAdjacentElement('afterend', openItem);
        }
      }
    }

    function enhanceSettingsMenu() {
      const settingsButton =
        document.querySelector<HTMLButtonElement>(
          'button[aria-label="Settings menu"], button[data-stem86-settings-menu]',
        );
      if (!settingsButton) return;
      if (settingsButton.dataset.stem86SettingsMenu !== 'true') {
        settingsButton.dataset.stem86SettingsMenu = 'true';
      }
      if (settingsButton.getAttribute('aria-label') !== '设置菜单') {
        settingsButton.setAttribute('aria-label', '设置菜单');
      }
      replaceExactText(settingsButton, new Map([['Settings', '设置']]));

      const menu =
        settingsButton.querySelector<HTMLUListElement>('ul');
      if (!menu) return;
      const existing = menu.querySelector<HTMLElement>(
        `[${THEME_MENU_ATTRIBUTE}]`,
      );
      if (existing) {
        const label = existing.querySelector('span');
        const nextLabel = mode === 'dark' ? '切换为浅色主题' : '切换为深色主题';
        if (label && label.textContent !== nextLabel) {
          label.textContent = nextLabel;
        }
        return;
      }
      const themeItem = createScratchMenuItem(
        menu,
        mode === 'dark' ? '切换为浅色主题' : '切换为深色主题',
        THEME_MENU_ATTRIBUTE,
      );
      if (themeItem) menu.prepend(themeItem);
    }

    function enhanceQuickSaveButton() {
      const header = document.querySelector<HTMLElement>('header[role="banner"]');
      if (!header) return;
      let button = header.querySelector<HTMLButtonElement>(
        '[data-stem86-quick-save]',
      );
      if (!button) {
        const tutorialLabel = header.querySelector<HTMLElement>(
          'span[class*="tutorials-label"]',
        );
        const tutorialButton =
          tutorialLabel?.closest<HTMLButtonElement>('button');
        const group = tutorialButton?.parentElement;
        if (!tutorialButton || !group) return;

        button = document.createElement('button');
        button.className = `${tutorialButton.className} stem86-quick-save`;
        button.type = 'button';
        button.dataset.stem86QuickSave = 'true';
        button.title = '保存到账号或浏览器本地';
        button.setAttribute('aria-label', '快速保存');

        const icon = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'svg',
        );
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('height', '18');
        icon.setAttribute('stroke', 'currentColor');
        icon.setAttribute('stroke-linecap', 'round');
        icon.setAttribute('stroke-linejoin', 'round');
        icon.setAttribute('stroke-width', '2');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('width', '18');
        const iconPath = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'path',
        );
        iconPath.setAttribute(
          'd',
          'M15.2 3H7a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4V8.8L15.2 3Z',
        );
        const iconLine = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'path',
        );
        iconLine.setAttribute('d', 'M7 3v5h8V3M8 21v-7h8v7');
        icon.append(iconPath, iconLine);
        const label = document.createElement('span');
        label.textContent = '保存';
        button.append(icon, label);
        group.insertBefore(button, tutorialButton);
      }
      if (button.disabled !== !saveEnabled) {
        button.disabled = !saveEnabled;
        button.setAttribute('aria-disabled', String(!saveEnabled));
      }
    }

    function enhanceMyWorksButton() {
      const header = document.querySelector<HTMLElement>('header[role="banner"]');
      if (!header) return;
      let button = header.querySelector<HTMLButtonElement>(
        `[${MY_WORKS_BUTTON_ATTRIBUTE}]`,
      );
      if (!button) {
        const template = header.querySelector<HTMLButtonElement>(
          '[data-stem86-quick-save]',
        ) ??
          header
            .querySelector<HTMLElement>('span[class*="tutorials-label"]')
            ?.closest<HTMLButtonElement>('button');
        const group = template?.parentElement;
        if (!template || !group) return;
        button = document.createElement('button');
        button.className = `${template.className} stem86-quick-save`;
        button.type = 'button';
        button.dataset.stem86MyWorks = 'true';
        button.title = '打开我的作品';
        button.setAttribute('aria-label', '我的作品');
        const icon = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'svg',
        );
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('height', '18');
        icon.setAttribute('stroke', 'currentColor');
        icon.setAttribute('stroke-linecap', 'round');
        icon.setAttribute('stroke-linejoin', 'round');
        icon.setAttribute('stroke-width', '2');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('width', '18');
        const path = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'path',
        );
        path.setAttribute('d', 'M3 7h6l2 2h10v10H3zM3 7V4h7l2 3');
        icon.append(path);
        const label = document.createElement('span');
        label.textContent = '我的作品';
        button.append(icon, label);
        group.insertBefore(button, template);
      }
    }

    function enhanceScratchUi() {
      enhanceFileMenu();
      enhanceSettingsMenu();
      enhanceQuickSaveButton();
      const header = document.querySelector('header[role="banner"]');
      if (header) replaceExactText(header, new Map([['Debug', '调试']]));
      fixImages();
    }

    function handleImageError(event: Event) {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      const current = image.getAttribute('src');
      if (!current) return;
      const normalized = normalizeScratchAssetSource(current);
      if (normalized !== current) image.setAttribute('src', normalized);
    }

    function handleMenuClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('[data-stem86-quick-save]')) {
        event.preventDefault();
        event.stopPropagation();
        callbacks.current.onSave();
        return;
      }
      if (target.closest(`[${MY_WORKS_BUTTON_ATTRIBUTE}]`)) {
        event.preventDefault();
        event.stopPropagation();
        callbacks.current.onMyWorks();
        return;
      }
      const item = target.closest<HTMLElement>('li[data-menu-item="true"]');
      if (!item) return;
      const menuButton = item.closest<HTMLButtonElement>('button');

      if (item.hasAttribute(OPEN_PROJECTS_MENU_ATTRIBUTE)) {
        callbacks.current.onOpenProjects();
        window.setTimeout(() => {
          if (menuButton?.getAttribute('aria-expanded') === 'true') {
            menuButton.dispatchEvent(
              new KeyboardEvent('keydown', {
                bubbles: true,
                code: 'Escape',
                key: 'Escape',
              }),
            );
          }
        }, 0);
        return;
      }
      if (item.hasAttribute(THEME_MENU_ATTRIBUTE)) {
        callbacks.current.onToggleTheme();
        window.setTimeout(() => {
          if (menuButton?.getAttribute('aria-expanded') === 'true') {
            menuButton.dispatchEvent(
              new KeyboardEvent('keydown', {
                bubbles: true,
                code: 'Escape',
                key: 'Escape',
              }),
            );
          }
        }, 0);
        return;
      }
      const text = item.textContent?.trim();
      if (text === '立即保存') {
        event.preventDefault();
        event.stopPropagation();
        callbacks.current.onSave();
        window.setTimeout(() => {
          if (menuButton?.getAttribute('aria-expanded') === 'true') {
            menuButton.dispatchEvent(
              new KeyboardEvent('keydown', {
                bubbles: true,
                code: 'Escape',
                key: 'Escape',
              }),
            );
          }
        }, 0);
        return;
      }
      if (text === '新作品') callbacks.current.onNewProject();
      if (text === '从电脑中加载项目' || text === 'Load from your computer') {
        callbacks.current.onNewProject();
      }
    }

    const observer = new MutationObserver(enhanceScratchUi);
    observer.observe(document.documentElement, {
      attributeFilter: ['aria-expanded', 'aria-label', 'src'],
      attributes: true,
      childList: true,
      subtree: true,
    });
    document.addEventListener('click', handleMenuClick, true);
    document.addEventListener('error', handleImageError, true);
    enhanceScratchUi();

    return () => {
      observer.disconnect();
      document.removeEventListener('click', handleMenuClick, true);
      document.removeEventListener('error', handleImageError, true);
    };
  }, [mode, saveEnabled]);

  return null;
}

export function App() {
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('未命名');
  const [projects, setProjects] = useState<ScratchProject[]>([]);
  const [projectId, setProjectId] = useState<string>();
  const [projectReady, setProjectReady] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [pendingLaunch, setPendingLaunch] = useState<
    (EditorProject & { run?: boolean }) | null
  >(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [revision, setRevision] = useState(0);
  const { mode, toggleTheme } = useTheme();
  const vmRef = useRef<any>();

  useEffect(() => {
    async function initialize() {
      let launchProject: EditorProject | null = null;
      let runAfter = false;
      if (ticketFromUrl()) {
        try {
          const session = await exchangeTicket();
          if (session?.projectId) {
            launchProject = await getAccountProject(session.projectId);
            runAfter = session.projectAction === 'run';
          }
        } catch (error) {
          setNotice(error instanceof Error ? error.message : '启动票据无效');
          return;
        }
      }
      await refreshProjects();
      if (launchProject) {
        setPendingLaunch({ ...launchProject, run: runAfter });
      }
    }
    void initialize();
  }, []);

  useEffect(() => {
    if (!projectReady || !pendingLaunch) return;
    const project = pendingLaunch;
    setPendingLaunch(null);
    void open(project, project.run);
  }, [pendingLaunch, projectReady]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function refreshProjects() {
    const [local, account] = await Promise.all([
      listLocalProjects('scratch'),
      listAccountProjects('scratch').catch(() => []),
    ]);
    setProjects([
      ...local.map((project) => ({ ...project, source: 'local' as const })),
      ...account.map((project) => ({ ...project, source: 'account' as const })),
    ]);
  }

  function getScratchProjectTitle() {
    const input = document.querySelector<HTMLInputElement>(
      'input[class*="project-title-input"]',
    );
    return input?.value.trim() || name || '未命名';
  }

  function setScratchProjectTitle(title: string) {
    const input = document.querySelector<HTMLInputElement>(
      'input[class*="project-title-input"]',
    );
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;
    setter?.call(input, title);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function resetProjectBinding() {
    setProjectId(undefined);
    setRevision(0);
    setName('未命名');
    setPreviewMode(false);
  }

  async function save() {
    if (!vmRef.current || !projectReady) {
      setNotice('项目尚未加载完成，请稍后再保存');
      return;
    }
    try {
      const projectName = getScratchProjectTitle();
      const blob = await vmRef.current.saveProjectSb3();
      const project = await saveProject({
        content: { sb3Base64: await blobToBase64(blob), schemaVersion: 1 },
        id: projectId,
        kind: 'scratch',
        name: projectName,
        revision,
      });
      setProjectId(project.id);
      setRevision(project.revision);
      setName(projectName);
      setNotice(getEditorToken() ? '已保存到账号' : '已保存到浏览器本地');
      await refreshProjects();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '保存失败');
    }
  }

  async function open(project: EditorProject, runAfter = false) {
    if (!vmRef.current) {
      setPendingLaunch({ ...project, run: runAfter });
      return;
    }
    try {
      const data = project.content.sb3Base64;
      if (typeof data !== 'string') throw new Error('项目内容不是有效 SB3');
      await vmRef.current.loadProject(base64ToBuffer(data));
      setProjectId(project.id);
      setProjectReady(true);
      setRevision(project.revision);
      setName(project.name);
      setPreviewMode(runAfter);
      setScratchProjectTitle(project.name);
      setProjectsOpen(false);
      setNotice('项目已载入');
      if (runAfter) {
        window.setTimeout(() => vmRef.current?.greenFlag?.(), 350);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '项目载入失败');
    }
  }

  return (
    <div
      className={`scratch-shell min-h-screen ${previewMode ? 'is-run-preview' : ''}`}
      style={{ '--brand-logo-url': `url("${brandLogo}")` } as CSSProperties}
    >
      <button
        aria-label="我的作品"
        className="scratch-my-works-fixed"
        onClick={() => setProjectsOpen(true)}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          viewBox="0 0 24 24"
          width="18"
        >
          <path d="M3 7h6l2 2h10v10H3zM3 7V4h7l2 3" />
        </svg>
        <span>我的作品</span>
      </button>
      <ScratchIntegrationBridge
        mode={mode}
        onMyWorks={() => setProjectsOpen(true)}
        onNewProject={resetProjectBinding}
        onOpenProjects={() => setProjectsOpen(true)}
        onSave={() => void save()}
        onToggleTheme={toggleTheme}
        saveEnabled={projectReady && !previewMode}
      />
      <div className="editor-body">
        <ScratchGUI
          canEditTitle={!previewMode}
          canSave={false}
          locale="zh-cn"
          onClickSave={save}
          onProjectLoaded={() => {
            setProjectReady(true);
            setNotice(
              getEditorToken()
                ? '账号已连接 · 项目已载入'
                : '游客模式 · 项目保存在当前浏览器',
            );
          }}
          onProjectSaved={() => setNotice('项目已保存')}
          onVmInit={(vm: unknown) => {
            vmRef.current = vm;
          }}
          projectId={defaultProjectId}
        />
      </div>
      {notice && (
        <div aria-live="polite" className="scratch-notice" role="status">
          {notice}
        </div>
      )}
      <EditorProjectsDialog
        activeProjectId={projectId}
        onClose={() => setProjectsOpen(false)}
        onOpen={(project) => void open(project as EditorProject)}
        onRun={(project) => void open(project as EditorProject, true)}
        open={projectsOpen}
        projects={projects.map((project) => ({
          ...project,
          local: project.source === 'local',
        }))}
        sourceMode={getEditorToken() ? 'account' : 'local'}
      />
    </div>
  );
}
