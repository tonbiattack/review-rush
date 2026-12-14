import { useEffect, useState } from 'react';

export type Route =
  | { name: 'list' }
  | { name: 'practice'; questionId: string }
  | { name: 'result'; attemptId: string }
  | { name: 'exam' }
  | { name: 'history' }
  | { name: 'scoring' }
  | { name: 'notFound'; path: string };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '' || path === '/') return { name: 'list' };
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 2 && parts[0] === 'q') return { name: 'practice', questionId: parts[1] };
  if (parts.length === 2 && parts[0] === 'result') return { name: 'result', attemptId: parts[1] };
  if (parts.length === 1 && parts[0] === 'exam') return { name: 'exam' };
  if (parts.length === 1 && parts[0] === 'history') return { name: 'history' };
  if (parts.length === 1 && parts[0] === 'scoring') return { name: 'scoring' };
  return { name: 'notFound', path };
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case 'list':
      return '#/';
    case 'practice':
      return `#/q/${encodeURIComponent(route.questionId)}`;
    case 'result':
      return `#/result/${encodeURIComponent(route.attemptId)}`;
    case 'exam':
      return '#/exam';
    case 'history':
      return '#/history';
    case 'scoring':
      return '#/scoring';
    case 'notFound':
      return `#/${route.path}`;
  }
}

export function navigate(route: Route): void {
  window.location.hash = routeHref(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
