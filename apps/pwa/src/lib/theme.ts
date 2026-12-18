export type Theme = 'light' | 'dark';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Root = { classList: { toggle: (name: string, on: boolean) => unknown } };

/** Light unless the officer chose dark. */
export function getTheme(store: Store = localStorage): Theme {
  return store.getItem('theme') === 'dark' ? 'dark' : 'light';
}

export function applyTheme(theme: Theme, root: Root = document.documentElement): void {
  root.classList.toggle('dark', theme === 'dark');
}

export function setTheme(theme: Theme, store: Store = localStorage, root: Root = document.documentElement): void {
  store.setItem('theme', theme);
  applyTheme(theme, root);
}
