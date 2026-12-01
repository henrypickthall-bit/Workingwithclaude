const fs = require('fs');
const path = require('path');
const { loadApp, requireApp, APP_PATH } = require('./setup/loadApp');

const THEME_KEY = 'ops-dashboard-theme';
const CSS_PATH = path.join(path.dirname(APP_PATH), 'style.css');

function html() {
  return document.documentElement;
}

function toggle() {
  return document.getElementById('theme-toggle');
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ruleBody(css, selector) {
  const match = css.match(new RegExp('(^|\\n)\\s*' + escapeRegExp(selector) + '\\s*\\{([^}]*)\\}'));
  return match ? match[2] : null;
}

function declaredVars(body) {
  return (body.match(/--[\w-]+(?=\s*:)/g) || []);
}

beforeEach(() => {
  localStorage.clear();
  html().removeAttribute('data-theme');
});

describe('AC-1: theme toggle in the header', () => {
  test('the header contains a #theme-toggle button', async () => {
    await loadApp();
    const button = document.querySelector('#app-header #theme-toggle');
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
  });

  test('clicking switches between dark and light', async () => {
    await loadApp();
    expect(html().getAttribute('data-theme')).toBe('dark');
    toggle().click();
    expect(html().getAttribute('data-theme')).toBe('light');
    toggle().click();
    expect(html().getAttribute('data-theme')).toBe('dark');
  });

  test('the label names the theme you get when you click', async () => {
    await loadApp();
    expect(toggle().textContent).toBe('Light theme');
    expect(toggle().getAttribute('aria-label')).toBe('Switch to light theme');
    toggle().click();
    expect(toggle().textContent).toBe('Dark theme');
    expect(toggle().getAttribute('aria-label')).toBe('Switch to dark theme');
  });
});

describe('AC-2: data-theme attribute and CSS variables', () => {
  test('the theme is set as data-theme on <html>', async () => {
    await loadApp();
    expect(['light', 'dark']).toContain(html().getAttribute('data-theme'));
  });

  test('app.js contains no colour values', () => {
    const source = fs.readFileSync(APP_PATH, 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  test('the chart rules take their colours from CSS variables', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    ['.chart-svg .bar', '.chart-svg .bar.warn', '.chart-svg .bar-label', '.chart-svg .bar-value'].forEach((selector) => {
      const body = ruleBody(css, selector);
      expect(body).not.toBeNull();
      expect(body).toMatch(/fill:\s*var\(--[\w-]+\)/);
      expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    });
  });

  test('both themes define every variable', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    const dark = declaredVars(ruleBody(css, ':root'));
    const light = declaredVars(ruleBody(css, ':root[data-theme="light"]'));
    ['--bar', '--bar-warn', '--bar-label', '--bar-value'].forEach((v) => {
      expect(dark).toContain(v);
      expect(light).toContain(v);
    });
    expect([...light].sort()).toEqual([...dark].sort());
  });
});

describe('AC-3: the choice is persisted', () => {
  test('clicking stores the theme in localStorage', async () => {
    await loadApp();
    toggle().click();
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    toggle().click();
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    localStorage.setItem(THEME_KEY, 'light');
    await loadApp();
    expect(html().getAttribute('data-theme')).toBe('light');
    expect(toggle().textContent).toBe('Dark theme');
  });
});

describe('AC-4: dark by default, OS setting ignored', () => {
  test('loads dark when nothing is stored', async () => {
    await loadApp();
    expect(html().getAttribute('data-theme')).toBe('dark');
  });

  test('loads dark when the stored value is not a theme', async () => {
    localStorage.setItem(THEME_KEY, 'purple');
    await loadApp();
    expect(html().getAttribute('data-theme')).toBe('dark');
  });

  test('loads dark even when the OS prefers a light scheme', async () => {
    window.matchMedia = jest.fn((query) => ({
      matches: query.includes('light'),
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {}
    }));
    try {
      await loadApp();
      expect(html().getAttribute('data-theme')).toBe('dark');
    } finally {
      delete window.matchMedia;
    }
  });

  test('resolveTheme returns light only for "light"', () => {
    const { resolveTheme } = requireApp();
    expect(resolveTheme(null)).toBe('dark');
    expect(resolveTheme('x')).toBe('dark');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });
});
