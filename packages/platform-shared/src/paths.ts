export function appBasePath() {
  return import.meta.env.BASE_URL.replace(/\/+$/, '');
}

export function appPath(path: string) {
  const base = appBasePath();
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}` || '/';
}

export function routerBasename() {
  return appBasePath() || '/';
}
